/** Assemble converted parts by picking them as in the editor, then save and reopen the build. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'bun:test';
import type { Vec3 } from '../../src/core/grid.ts';
import { partNumbersOf, type PartNumbers } from '../../src/core/inventory/match.ts';
import { toLDraw } from '../../src/core/io/ldraw.ts';
import { importLDraw } from '../../src/core/io/ldrawImport/importLDraw.ts';
import { DEFAULT_SCENE, parseDocument, serializeDocument } from '../../src/core/io/modelFile.ts';
import { toPartDef } from '../../src/core/ldraw/catalogIndex.ts';
import { along, brickConnectors, holdOf, pluggedTogether } from '../../src/core/model/connections.ts';
import { brickTurn, requirePart, turnBricksAbout } from '../../src/core/model/geometry.ts';
import { createIdFactory } from '../../src/core/model/ids.ts';
import { allBricks, modelFromBricks } from '../../src/core/model/model.ts';
import { makeBrick } from '../../src/core/model/testUtils.ts';
import type { Brick } from '../../src/core/model/types.ts';
import { getPart } from '../../src/core/parts/catalog.ts';
import type { ConnectorKind, PartDef } from '../../src/core/parts/types.ts';
import { attachToConnector } from '../../src/core/placement/connect.ts';
import { materialize, payloadFromPart } from '../../src/core/placement/payload.ts';
import { pickBricks } from '../../src/core/placement/ray.ts';
import { solvePlacement } from '../../src/core/placement/solver.ts';
import { convertLibrary } from './convertLibrary.ts';

const LDRAW_DIR = process.env['LDRAW_DIR'];
const parts = new Map<string, PartDef>();
let numbers: PartNumbers;
const lookup = (id: string) => parts.get(id) ?? getPart(id);
const nextId = createIdFactory();
const start = (id: string) => makeBrick({ id: nextId(), partId: `ldraw:${id}` });
const payload = (id: string) => payloadFromPart(requirePart(lookup, `ldraw:${id}`), 4, 0);
const up = { x: 0, y: 1, z: 0 };
const front = { x: 0, y: 0, z: 1 };
const right = { x: 1, y: 0, z: 0 };
const pairs = [
  ['98577', 'technicball', '90652', up],
  ['90641', 'technicsocket', '98577', up],
  ['90652', 'technicsocket', '98577', { x: 0, y: 0, z: -1 }],
  ['90649', 'technicsocket', '98577', { x: -1, y: 0, z: 0 }],
  ['2578a', 'towsocket', '14417', { x: 0, y: 0, z: -1 }],
  ['53984', 'clip', '87994', up],
  ['53989', 'rodhole', '87994', right],
  ['87994', 'bar', '22392', up],
  ['41889c01', 'clip', '87994', { x: -1, y: 0, z: 0 }],
  ['41889c02', 'clip', '87994', { x: -1, y: 0, z: 0 }],
  ['15526', 'neck', '15525p01', up],
  ['973', 'neck', '13195p01', up],
  ['19859', 'hips', '973', up],
  ['98376', 'hips', '973', up],
] as const;

function point(brick: Brick, kind: ConnectorKind, index = 0): Vec3 {
  const joint = brickConnectors(brick, lookup).filter((c) => c.kind === kind)[index];
  if (!joint) throw new Error(`No ${kind} ${index} on ${brick.partId}`);
  return joint.at;
}

function aim(target: Brick, at: Vec3, from: Vec3) {
  const ray = { origin: along(at, from, 25), dir: { x: -from.x, y: -from.y, z: -from.z } };
  const hit = pickBricks(ray, [target], lookup, { groundY: null });
  if (!hit) throw new Error(`Missed ${target.partId}`);
  return hit;
}

function stack(target: Brick, id: string, x: number): Brick {
  const held = payload(id);
  const { offset } = solvePlacement(aim(target, { x, y: 0, z: 0.5 }, up), held, () => true);
  const [brick] = materialize(held, offset, nextId);
  if (!brick) throw new Error(`Missing ${id}`);
  return brick;
}

function snap(built: Brick[], target: Brick, id: string, at: Vec3, from: Vec3): Brick {
  const fit = attachToConnector(aim(target, at, from), target, payload(id), { spin: 0, flipped: false }, lookup, built);
  if (!fit?.free) throw new Error(`Cannot attach ${id} to ${target.partId}`);
  const [brick] = materialize(fit.payload, fit.offset, nextId);
  if (!brick) throw new Error(`Missing ${id}`);
  expect(pluggedTogether(target, brick, lookup)).toBe(true);
  built.push(brick);
  return brick;
}

/** Parts stay in file order even when the importer centres the whole build. */
function joints(bricks: Brick[]): string[] {
  return bricks.flatMap((part, i) => bricks.flatMap((other, j) =>
    i < j && pluggedTogether(part, other, lookup) ? [`${i} ${part.partId} to ${j} ${other.partId}`] : [],
  ));
}

function reopen(bricks: Brick[]): string {
  const model = modelFromBricks(bricks);
  const file = serializeDocument({ name: 'Assembly', model, settings: DEFAULT_SCENE });
  const read = parseDocument(file, lookup, nextId);
  if (!read.ok) throw new Error(read.error);
  expect(read.value.warnings).toEqual([]);
  const saved = toLDraw('Assembly', read.value.doc.model, lookup);
  expect(saved.skipped).toBe(0);
  expect(saved).toEqual(toLDraw('Assembly', model, lookup));
  for (const order of [bricks, bricks.toReversed()]) {
    const text = order === bricks ? saved.text : toLDraw('Assembly', modelFromBricks(order), lookup).text;
    const imported = importLDraw(text, 'Assembly.ldr', { lookup, numbers, nextId });
    if (!imported.ok) throw new Error(imported.error);
    expect(imported.value.report.placed).toBe(order.length);
    expect(joints(allBricks(imported.value.doc.model))).toEqual(joints(order));
  }
  return saved.text;
}

describe.skipIf(!LDRAW_DIR)('building with real LDraw parts', () => {
  beforeAll(() => {
    const only = new Set([
      ...pairs.flatMap(([base, , addition]) => [base, addition]),
      '2618', '3010', '3937', '2598',
      '54271', '53550', '54821',
      '10128p01', '43093', '10124', '10154', '10126', '10127',
      '42687', '41889', '41890', '66967', '54568',
    ]);
    const out = mkdtempSync(join(tmpdir(), 'brickbench-assembly-'));
    try {
      const { entries } = convertLibrary(LDRAW_DIR ?? '', out, { only, limit: Infinity });
      numbers = partNumbersOf([], entries, new Map());
      for (const entry of entries) {
        const part = toPartDef(entry);
        parts.set(part.id, part);
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it.each(pairs)('picks the %s %s to attach %s', (id, kind, addition, from) => {
    const base = start(id);
    const built = [base];
    const brick = snap(built, base, addition, point(base, kind), from);
    if (kind === 'neck' || kind === 'hips') expect(brickTurn(brick)).toEqual(brickTurn(base));
    reopen(built);
  });

  it('seats a propeller on each of the drone’s four arms', () => {
    const drone = start('66967');
    const built = [drone];
    for (let i = 0; i < 4; i++) {
      const pin = point(drone, 'rotorhole', i);
      const rotor = snap(built, drone, '54568', pin, up);
      expect(brickTurn(rotor)).toEqual(brickTurn(drone));
    }
    reopen(built);
  });

  it.each([0, 1])('closes the canopy on both hinges when aiming at hinge %i', (i) => {
    const cockpit = start('2618');
    const support = stack(cockpit, '3010', 5);
    expect(support.y).toBe(9);
    const left = stack(support, '3937', 4);
    const right = stack(support, '3937', 6);
    const built = [cockpit, support, left, right];
    const target = i === 0 ? left : right;
    const canopy = snap(built, target, '2598', point(target, 'hingebase'), up);
    for (const hinge of [left, right]) expect(pluggedTogether(canopy, hinge, lookup)).toBe(true);
    const hold = holdOf([canopy], built, lookup);
    if (hold.kind !== 'joint') throw new Error('canopy cannot swing');
    const [open] = turnBricksAbout([canopy], lookup, hold.axis, Math.PI / 12, hold.pivot);
    if (!open) throw new Error('missing canopy');
    for (const hinge of [left, right]) expect(pluggedTogether(open, hinge, lookup)).toBe(true);
    expect(point(open, 'bar').y).toBeGreaterThan(point(canopy, 'bar').y);
    expect(reopen(built)).toContain('1 4 100 -192 -100 1 0 0 0 1 0 0 0 1 2598.dat');
  });

  it('aligns the magazine on the shooter and loads four spheres', () => {
    const shooter = start('54271');
    const built = [shooter];
    const magazine = snap(built, shooter, '53550', { x: 3, y: 3.45, z: 1.4 }, up);
    expect(brickTurn(magazine)).toEqual(brickTurn(shooter));
    for (const [holder, i] of [[shooter, 0], [magazine, 2], [magazine, 1], [magazine, 0]] as const) {
      const at = point(holder, 'socket16', i);
      const ball = snap(built, holder, '54821', at, holder === shooter ? front : right);
      const centre = point(ball, 'ball16');
      for (const axis of ['x', 'y', 'z'] as const) expect(centre[axis]).toBeCloseTo(at[axis], 6);
    }
    reopen(built);
  });

  it('fits both big figure arms to axle pins, leaving the wrist holes for the hands', () => {
    const body = start('10128p01');
    const built = [body];
    for (const i of [0, 1]) {
      const side = { ...right, x: i ? 1 : -1 };
      const pin = snap(built, body, '43093', point(body, 'pinhole', i), side);
      const arm = snap(built, pin, i ? '10154' : '10124', point(pin, 'axle'), side);
      const hand = snap(built, arm, i ? '10127' : '10126', point(arm, 'pinhole'), front);
      expect(brickTurn(arm)).toEqual(brickTurn(body));
      expect(brickTurn(hand)).toEqual(brickTurn(body));
    }
    reopen(built);
  });

  it('hangs each super battle droid arm by its shoulder with its hand pointing inwards', () => {
    const legs = start('42687');
    const built = [legs];
    const body = snap(built, legs, '41889', point(legs, 'clip'), up);
    for (const i of [0, 2]) {
      const shoulder = point(body, 'bar', i);
      const arm = snap(built, body, '41890', shoulder, up);
      const hand = point(arm, 'clip', 1);
      expect(hand.y).toBeCloseTo(shoulder.y - 2.8);
      expect((hand.x - shoulder.x) * (i === 0 ? 1 : -1)).toBeGreaterThan(0);
    }
    reopen(built);
  });
});
