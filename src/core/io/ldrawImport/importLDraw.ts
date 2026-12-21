/**
 * Opens an LDraw model (.ldr, .mpd, or the model inside a Studio .io file)
 * as a BrickBench model, and reports what could not come in: parts
 * BrickBench lacks, and mirrored ones. Parts on their sides or upside down
 * come in turned, where they stand; parts at an angle, and parts that fit
 * into others (a pin in its beam, a tyre on its wheel), come in loose. Parts come in in the model's own order, so its
 * building steps become the order a time-lapse builds it in, and its steps
 * and submodels those of its instructions (see seedPlan).
 */
import { getColor } from '../../colors';
import { GRID_LIMIT, MAX_LAYER, PLATE_HEIGHT, STUD_STEP, cleanZero } from '../../grid';
import type { PartNumbers } from '../../inventory/match';
import { brickConnectors, engaged, JOINT_TOLERANCE, type WorldConnector } from '../../model/connections';
import { brickCellBox, brickFloor, groupCellBox, turnedSize, type PlacedPart } from '../../model/geometry';
import { isRotation, isUpright, orthonormalize, turnOf, type Orientation, type Turn } from '../../orientation';
import { fromLDrawTurn } from '../ldraw';
import type { IdFactory } from '../../model/ids';
import { modelFromBricks } from '../../model/model';
import type { Brick } from '../../model/types';
import type { CellBox, PartDef, PartLookup } from '../../parts/types';
import { BASEPLATE_SIZES, DEFAULT_SCENE, MAX_BRICKS, collectBricks, type BrickRecord, type ModelDocument, type Result, type SceneSettings } from '../modelFile';
import { toPalette, type PaletteMatch } from './colours';
import { flatten, type Placement } from './flatten';
import { createPartResolver, isModelFile, isPrimitive, numberOfFile, type PartResolver, type ResolvedPart } from './match';
import { readLDraw, type LDrawFile } from './read';
import { seedPlan, type SteppedBrick } from './seedPlan';
import { gridSpotOf, latticeOf, orientationOf, snapExactly, snapToLattice, type GridSpot, type Lattice } from './toGrid';

/**
 * Why a part stayed out: BrickBench has no such part · the model keeps it
 * in another file · it is one of LDraw's drawing shapes, not a part · it is
 * mirrored, as no real part is · it overlaps a part already in (no longer
 * for opened models, whose overlapping parts come in loose) · it is beyond
 * the building area.
 */
export type LeftOutReason = 'missing' | 'missing-file' | 'shapes' | 'mirrored' | 'overlapping' | 'outside';

export interface PartTally {
  readonly label: string;
  readonly count: number;
}

export interface LeftOutGroup {
  readonly reason: LeftOutReason;
  readonly count: number;
  readonly parts: readonly PartTally[];
}

export interface Recolouring {
  /** The model's colour: "Light Grey", "#336699". */
  readonly from: string;
  /** The BrickBench colour it came in as. */
  readonly to: string;
  readonly count: number;
}

export interface ImportReport {
  /** Parts the model places, a submodel's parts counted each time it is used. */
  readonly parts: number;
  /** Parts that came in. */
  readonly placed: number;
  /** In the order of LeftOutReason, only reasons that apply. */
  readonly leftOut: readonly LeftOutGroup[];
  /** Printed and stickered parts that came in plain. */
  readonly plain: readonly PartTally[];
  /**
   * Submodels moved up to a quarter stud or half a plate to line up with the rest,
   * labelled by name, counting the parts that came in with them.
   */
  readonly moved: readonly PartTally[];
  /** Submodels stood at an angle, turned square to come in; labelled and counted as `moved`. */
  readonly squared: readonly PartTally[];
  /** Colours BrickBench lacks, brought in as the nearest it has. */
  readonly recoloured: readonly Recolouring[];
  /** Part lines that could not be read. */
  readonly unreadable: number;
  /** Uses of submodels left out because they contain themselves (or nest absurdly deep). */
  readonly looping: number;
}

export interface ImportedModel {
  readonly doc: ModelDocument;
  readonly report: ImportReport;
}

export interface ImportContext {
  readonly lookup: PartLookup;
  readonly numbers: PartNumbers;
  readonly nextId: IdFactory;
}

const REASONS: readonly LeftOutReason[] = ['missing', 'missing-file', 'shapes', 'mirrored', 'overlapping', 'outside'];
/** Lines followed in all before giving up on a model that nests submodels endlessly. */
const MAX_REFERENCES = MAX_BRICKS * 20;
const MAX_NAME = 120;
const OPENABLE_EXTENSION = /\.(?:ldr|mpd|l3b|dat|io)$/i;
/** Titles editors and the LDraw model repository give a model's main file. */
const NO_TITLE = /^(?:untitled(?: model)?|new model|main(?: model)?|model)$/i;

/** A placement matched to a part, turned one of the 24 ways a part can face, or at an angle, and ready to place. */
interface Candidate {
  readonly part: PartDef;
  readonly resolved: ResolvedPart;
  readonly label: string;
  readonly r: Orientation;
  /** Its exact rotation, for a part at an angle: it comes in loose. */
  readonly m?: Turn;
  readonly spot: GridSpot;
  readonly colour: PaletteMatch;
  /** The use of a submodel it came with, and the submodel turned square around it (see Placement). */
  readonly group: string;
  readonly groupName: string;
  readonly squared: string | null;
  /** The submodels and steps of the lines leading to it (see Placement). */
  readonly submodels: readonly string[];
  readonly steps: readonly number[];
}

/** A candidate on the grid or loose, and whether its submodel was moved. */
interface OnGrid {
  readonly candidate: Candidate;
  readonly cell: GridSpot;
  readonly moved: boolean;
}

interface Rejected {
  readonly reason: LeftOutReason;
  readonly label: string;
}

interface Settled {
  readonly record: BrickRecord;
  readonly on: OnGrid;
}

function count(counts: Map<string, number>, label: string): void {
  counts.set(label, (counts.get(label) ?? 0) + 1);
}

/** Most first, then by name, so a report reads the same each time. */
function tallies(counts: ReadonlyMap<string, number>): PartTally[] {
  return [...counts]
    .map(([label, n]) => ({ label, count: n }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** "71427c01.dat" → "71427c01"; model files keep their extension. */
function fileLabel(file: string): string {
  return file.trim().replace(/\.dat$/i, '');
}

/** A submodel as a person would name it: "10156 - TRUCK.LDR" → "10156 - TRUCK". */
function submodelLabel(file: string): string {
  return file.trim().replace(/\.(?:ldr|mpd|l3b|dat)$/i, '');
}

/** The model's title, unless it is an editor's placeholder; else the file's name. */
export function modelName(main: LDrawFile, fileName: string): string {
  const title = main.title.trim();
  const stem = fileName.replace(/^.*[\\/]/, '').replace(OPENABLE_EXTENSION, '').trim();
  const name = title && !NO_TITLE.test(title) ? title : stem;
  return (name || 'Imported model').slice(0, MAX_NAME);
}

function toCandidate(placement: Placement, resolver: PartResolver, lookup: PartLookup): Candidate | Rejected {
  const resolved = resolver.resolve(placement.file);
  const part = resolved ? lookup(resolved.partId) : undefined;
  if (!resolved || !part) {
    const reason = isModelFile(placement.file) ? 'missing-file' : isPrimitive(placement.file) ? 'shapes' : 'missing';
    return { reason, label: fileLabel(placement.file) };
  }
  const label = `${part.name} (${numberOfFile(placement.file)})`;
  const square = orientationOf(placement.matrix);
  // at an angle, a part comes in loose, turned exactly; mirrored, it cannot come in at all
  const ours = fromLDrawTurn(placement.matrix);
  if (square === null && !isRotation(ours, 1e-2)) return { reason: 'mirrored', label };
  const m = square === null ? orthonormalize(ours) : undefined;
  const r = square ?? 0;
  const spot = gridSpotOf(part, placement.position, m ?? r);
  if (!spot) return { reason: 'missing', label };
  const { group, groupName, squared, submodels, steps } = placement;
  return { part, resolved, label, r, ...(m ? { m } : {}), spot, colour: toPalette(placement.colour), group, groupName, squared, submodels, steps };
}

/**
 * `own` shifted by whole steps (half studs along x and z, plates up) to lie
 * as close to `model` as it can: at most a quarter stud, or half a plate, off.
 */
function nearestTo(own: Lattice, model: Lattice): Lattice {
  const near = (a: number, b: number, step: number): number => a - step * Math.round((a - b) / step);
  return { x: near(own.x, model.x, STUD_STEP), y: near(own.y, model.y, 1), z: near(own.z, model.z, STUD_STEP) };
}

/** How far rounding may move one half of a joint: half its play, so that the two halves, each moved so, stay plugged together (see engaged). */
const HALF_PLAY = JOINT_TOLERANCE / 2;

/** How far apart two spots are, in studs. */
function distance(a: GridSpot, b: GridSpot): number {
  return Math.hypot(a.x - b.x, (a.y - b.y) * PLATE_HEIGHT, a.z - b.z);
}

/** A candidate as a loose part at `cell`, with a lookup that knows its part: to ask where its connections are, and how low it reaches. */
function placedAt(candidate: Candidate, cell: GridSpot): { readonly brick: PlacedPart; readonly lookup: PartLookup } {
  return { brick: { partId: candidate.part.id, ...cell, r: candidate.r, m: candidate.m ?? turnOf(candidate.r) }, lookup: () => candidate.part };
}

/** A candidate's connections where the file puts it, and the cells around them. */
interface Plugs {
  readonly box: CellBox;
  readonly connectors: readonly WorldConnector[];
}

/** Whether two boxes of cells come within a cell of each other, as the boxes of parts plugged together do. */
function nearBoxes(a: CellBox, b: CellBox): boolean {
  return a.x0 - 1 <= b.x1 && b.x0 - 1 <= a.x1 && a.y0 - 1 <= b.y1 && b.y0 - 1 <= a.y1 && a.z0 - 1 <= b.z1 && b.z0 - 1 <= a.z1;
}

/** The candidates the `index`-th is plugged into where the file puts them all: by one of its connections engaged with one of theirs. */
function partnersOf(index: number, plugs: readonly (Plugs | null)[]): number[] {
  const own = plugs[index];
  if (!own) return [];
  return plugs.flatMap((other, i) =>
    i !== index && other && nearBoxes(own.box, other.box) && own.connectors.some((mine) => other.connectors.some((theirs) => engaged(mine, theirs))) ? [i] : [],
  );
}

/**
 * Places the candidates, in the model's order. Each use of a submodel goes
 * on as one piece, on the grid most of the model's upright parts share, or
 * moved up to half a cell onto a grid of its own when more of its upright
 * parts fit that way (a train body resting a little above its bogies,
 * say). Upright parts on that grid go on whole cells. Parts on their sides
 * or between studs go on the nearest LDraw unit, unless that could pull
 * apart a joint they are in (see joined). Those and parts at an angle come
 * in loose.
 */
function fitToGrid(candidates: readonly Candidate[]): OnGrid[] {
  const onCells = (c: Candidate): boolean => isUpright(c.r) && !c.m;
  const upright = (parts: readonly Candidate[]): GridSpot[] => parts.filter(onCells).map((c) => c.spot);
  const model = latticeOf(upright(candidates));
  const members = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const group = members.get(candidate.group);
    if (group) group.push(candidate);
    else members.set(candidate.group, [candidate]);
  }

  const lattices = new Map<string, { readonly lattice: Lattice; readonly moved: boolean }>();
  for (const [group, parts] of members) {
    const own = nearestTo(latticeOf(upright(parts)), model);
    const fitting = (lattice: Lattice): number => parts.filter((c) => onCells(c) && snapToLattice(c.spot, lattice) !== null).length;
    const moved = fitting(own) > fitting(model);
    lattices.set(group, { lattice: moved ? own : model, moved });
  }

  // Each candidate where its own place puts it, and `exact`, where the file has it, along the same grid. A part settled there
  // stays: on the cells, at an angle, with no connections, or rounded no further than half a joint's play.
  const fits = candidates.map((candidate) => {
    const { lattice, moved } = lattices.get(candidate.group) ?? { lattice: model, moved: false };
    const { spot } = candidate;
    const exact = { x: spot.x - lattice.x, y: spot.y - lattice.y, z: spot.z - lattice.z };
    const grid = onCells(candidate) ? snapToLattice(spot, lattice) : null;
    const cell = grid ?? (candidate.m ? exact : snapExactly(spot, lattice));
    const settled = grid !== null || candidate.m !== undefined || !candidate.part.connectors?.length || distance(cell, exact) <= HALF_PLAY;
    return { candidate, cell, exact, moved, settled };
  });
  if (fits.every((fit) => fit.settled)) return fits.map(({ candidate, cell, moved }) => ({ candidate, cell, moved }));

  // where the file puts the connections of the candidates that have any
  const plugs = candidates.map((candidate): Plugs | null => {
    if (!candidate.part.connectors?.length) return null;
    const { brick, lookup } = placedAt(candidate, candidate.spot);
    return { box: brickCellBox(brick, lookup), connectors: brickConnectors(brick, lookup) };
  });
  return fits.map(({ candidate, cell, exact, moved, settled }, index) => {
    if (settled) return { candidate, cell, moved };
    return joined(candidate, exact, moved, partnersOf(index, plugs).map((partner) => fits[partner]).filter((fit) => fit !== undefined)) ?? { candidate, cell, moved };
  });
}

/**
 * Where a part goes that rounding would move further than half a joint's
 * play, given the parts it is plugged into where the file puts them:
 * rounded in two directions, the two halves of a joint can come apart.
 * Plugged into nothing, it rounds as any part does (null). Otherwise it
 * comes in loose, as a part that fits into another does, moved as far as
 * the first of those whose place is settled, so that their joint holds as
 * the file has it: as the grid moves a part on the cells, or as rounding
 * moves one off them. With none settled, it stays where the file has it,
 * and those each move at most half the play from there.
 */
function joined(candidate: Candidate, exact: GridSpot, moved: boolean, partners: readonly { readonly cell: GridSpot; readonly exact: GridSpot; readonly settled: boolean }[]): OnGrid | null {
  if (partners.length === 0) return null;
  const anchor = partners.find((partner) => partner.settled);
  const cell = anchor ? { x: exact.x + anchor.cell.x - anchor.exact.x, y: exact.y + anchor.cell.y - anchor.exact.y, z: exact.z + anchor.cell.z - anchor.exact.z } : exact;
  return { candidate: { ...candidate, m: turnOf(candidate.r) }, cell, moved };
}

interface Span {
  readonly lo: number;
  readonly hi: number;
}

/**
 * Where the model is along one axis: from its lowest to its highest cell,
 * or, when that is more than `limit` (a stray part far off), the stretch
 * around the median part, so one stray part cannot take the rest out of
 * the building area with it.
 */
function modelSpan(spans: readonly Span[], limit: number): Span {
  let lo = Infinity, hi = -Infinity;
  for (const span of spans) {
    lo = Math.min(lo, span.lo);
    hi = Math.max(hi, span.hi);
  }
  if (hi - lo <= limit) return { lo, hi };
  const middles = spans.map((span) => (span.lo + span.hi) / 2).sort((a, b) => a - b);
  const median = middles[Math.floor(middles.length / 2)] ?? 0;
  let coreLo = Infinity, coreHi = -Infinity;
  for (const span of spans) {
    if (Math.abs((span.lo + span.hi) / 2 - median) > limit / 2) continue;
    coreLo = Math.min(coreLo, span.lo);
    coreHi = Math.max(coreHi, span.hi);
  }
  return { lo: coreLo, hi: coreHi };
}

/** Records for the parts on the grid, moved so the model stands on the ground in the middle of the scene. */
function settle(placed: readonly OnGrid[]): Settled[] {
  const sizes = placed.map(({ candidate }) => turnedSize(candidate.part, candidate.m ?? candidate.r));
  const x = modelSpan(placed.map(({ cell }, i) => ({ lo: cell.x, hi: cell.x + (sizes[i]?.w ?? 1) })), 2 * GRID_LIMIT);
  const z = modelSpan(placed.map(({ cell }, i) => ({ lo: cell.z, hi: cell.z + (sizes[i]?.d ?? 1) })), 2 * GRID_LIMIT);
  // a loose part by how low it really reaches, which may be below its box, as the building area judges it (see brickFloor)
  const floor = ({ candidate, cell }: OnGrid): number => {
    if (!candidate.m) return cell.y;
    const { brick, lookup } = placedAt(candidate, cell);
    return brickFloor(brick, lookup);
  };
  const y = modelSpan(placed.map((on, i) => ({ lo: floor(on), hi: on.cell.y + (sizes[i]?.h ?? 1) })), MAX_LAYER);
  const dx = -Math.floor((x.lo + x.hi) / 2);
  const dz = -Math.floor((z.lo + z.hi) / 2);
  // by whole plates, so the parts on whole cells stay on them, even under a turned part's half plate
  const dy = -Math.floor(y.lo);
  return placed.map((on) => ({
    on,
    record: {
      part: on.candidate.part.id,
      color: on.candidate.colour.colorId,
      x: cleanZero(on.cell.x + dx),
      y: cleanZero(on.cell.y + dy),
      z: cleanZero(on.cell.z + dz),
      r: on.candidate.r,
      ...(on.candidate.m ? { m: [...on.candidate.m] } : {}),
    },
  }));
}

/** No baseplate under a model that brings its own; else the smallest that holds it, if any does. */
function sceneFor(bricks: readonly Brick[], lookup: PartLookup): SceneSettings {
  const ownBaseplate = bricks.some((b) => b.y === 0 && lookup(b.partId)?.keywords.includes('baseplate'));
  if (bricks.length === 0 || ownBaseplate) return { ...DEFAULT_SCENE, baseplateSize: 0 };
  const box = groupCellBox(bricks, lookup);
  const reach = 2 * Math.max(-box.x0, box.x1, -box.z0, box.z1);
  return { ...DEFAULT_SCENE, baseplateSize: BASEPLATE_SIZES.find((size) => size > 0 && size >= reach) ?? 0 };
}

/** Gathers the report while a model comes in. */
class ReportBuilder {
  private readonly leftOut = new Map<LeftOutReason, Map<string, number>>();
  private readonly plain = new Map<string, number>();
  private readonly moved = new Map<string, number>();
  private readonly squared = new Map<string, number>();
  private readonly recoloured = new Map<string, Recolouring>();

  leave(reason: LeftOutReason, label: string): void {
    const counts = this.leftOut.get(reason) ?? new Map<string, number>();
    count(counts, label);
    this.leftOut.set(reason, counts);
  }

  /** Notes what changed about a part that came in: its print, its colour, its submodel moved or turned. */
  cameIn({ candidate, moved }: OnGrid): void {
    if (candidate.resolved.plain) count(this.plain, candidate.label);
    if (moved) count(this.moved, submodelLabel(candidate.groupName));
    if (candidate.squared !== null) count(this.squared, submodelLabel(candidate.squared));
    if (candidate.colour.exact) return;
    const to = getColor(candidate.colour.colorId)?.name ?? String(candidate.colour.colorId);
    const key = `${candidate.colour.name}\u0000${to}`;
    const held = this.recoloured.get(key);
    this.recoloured.set(key, { from: candidate.colour.name, to, count: (held?.count ?? 0) + 1 });
  }

  build(parts: number, placed: number, unreadable: number, looping: number): ImportReport {
    return {
      parts,
      placed,
      leftOut: REASONS.flatMap((reason) => {
        const counts = this.leftOut.get(reason);
        if (!counts) return [];
        const tallied = tallies(counts);
        return [{ reason, count: tallied.reduce((sum, p) => sum + p.count, 0), parts: tallied }];
      }),
      plain: tallies(this.plain),
      moved: tallies(this.moved),
      squared: tallies(this.squared),
      recoloured: [...this.recoloured.values()].sort((a, b) => b.count - a.count || a.from.localeCompare(b.from)),
      unreadable,
      looping,
    };
  }
}

/** Why a file gave no parts to place. */
function noPartsError(badLines: number, looping: number): string {
  if (badLines > 0) return 'BrickBench could not read the parts in this file.';
  if (looping > 0) return 'This model’s submodels contain themselves, so there are no parts to open.';
  return 'There are no parts in this file.';
}

/** Parses LDraw text into a model, leaving out (and reporting) what BrickBench cannot build. */
export function importLDraw(text: string, fileName: string, context: ImportContext): Result<ImportedModel> {
  const doc = readLDraw(text, fileName);
  const resolver = createPartResolver(context.numbers);
  const flat = flatten(doc, (file) => resolver.exact(file) !== null, { maxParts: MAX_BRICKS, maxReferences: MAX_REFERENCES });
  if (!flat.ok) return flat;
  const { placements, skipped } = flat.value;
  if (placements.length === 0) return { ok: false, error: noPartsError(doc.badLines, skipped) };

  const report = new ReportBuilder();
  const candidates = placements.flatMap((placement) => {
    const candidate = toCandidate(placement, resolver, context.lookup);
    if (!('reason' in candidate)) return [candidate];
    report.leave(candidate.reason, candidate.label);
    return [];
  });
  const settled = settle(fitToGrid(candidates));
  // parts that fit into others come in loose
  const collected = collectBricks(settled.map((s) => s.record), context.lookup, context.nextId, { overlapping: 'loose' });
  if (!collected.ok) return collected;
  const rejected = new Map(collected.value.rejected.map(({ record, reason }) => [record, reason]));
  for (const { record, on } of settled) {
    const reason = rejected.get(record);
    if (reason) report.leave(reason === 'unknown' ? 'missing' : reason, on.candidate.label);
    else report.cameIn(on);
  }

  const { bricks, ids } = collected.value;
  const model = modelFromBricks(bricks);
  // the steps of the bricks that came in, in the model's order
  const stepped = settled.flatMap(({ on }, i): SteppedBrick[] => {
    const id = ids[i];
    const { group, submodels, steps } = on.candidate;
    return id ? [{ id, group, submodels, steps }] : [];
  });
  const plan = seedPlan(stepped, { bricks: model.bricks, lookup: context.lookup });
  return {
    ok: true,
    value: {
      doc: { name: modelName(doc.main, fileName), model: plan ? { ...model, plan } : model, settings: sceneFor(bricks, context.lookup) },
      report: report.build(placements.length, bricks.length, doc.badLines, skipped),
    },
  };
}
