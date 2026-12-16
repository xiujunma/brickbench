/**
 * A payload as it is held to plug it in by its connections (see
 * attachToConnector): its parts, each with its connections, numbered on
 * from those of the parts before it, and which of them are free, plugged
 * into none of the payload's other parts; where each part is among the
 * others; and the shape they make together, which tells whether the
 * payload is little more than a bar or a hole, or reaches past one's end.
 *
 * A part on its own is held in its own frame, however the payload has it
 * turned: R and T turn it from the way it fits best (ConnectTurn). Parts
 * held together keep to each other as the payload has them, and turn as
 * one about whichever of their free connections plugs them in.
 */
import { LDU_PER_UNIT, PLATE_HEIGHT, type Vec3 } from '../grid';
import { engaged, placeConnector } from '../model/connections';
import { brickCellBox, brickOrigin, brickTurn, placeLoose } from '../model/geometry';
import { multiplyTurns, rotateBy, transposeTurn, turnOf, type Turn } from '../orientation';
import type { Connector, PartDef, PartLookup } from '../parts/types';
import type { Payload, PayloadBrick } from './payload';
import { IDENTITY, minus, shapeOf, type Shape } from './seating';

/** A box in the world, or in a payload's frame: its least and greatest corners, in world units. */
export interface Span {
  readonly min: Vec3;
  readonly max: Vec3;
}

/** One of a payload's parts, as it is held. */
export interface HeldPart {
  readonly brick: PayloadBrick;
  readonly part: PartDef;
  /** Its connections as its part has them, in its own frame ... */
  readonly plugs: readonly Connector[];
  /** ... and in the frame the payload is held in. */
  readonly framed: readonly Connector[];
  /** The number its first connection has among the payload's: those of the parts before it come first. */
  readonly first: number;
  /** For each of its connections, whether it is free: plugged into none of the payload's other parts. */
  readonly free: readonly boolean[];
  /**
   * Where its origin is in the payload's frame (world units), how it is
   * turned there, and the box it takes there: its cells, and its shape
   * where that reaches past them, as a part's connection sticking out may.
   */
  readonly origin: Vec3;
  readonly turn: Turn;
  readonly span: Span;
}

export interface Holding {
  readonly parts: readonly HeldPart[];
  /** The corners of the shape its parts make together, in its frame, and the box they take. */
  readonly shape: Shape;
  readonly span: Span;
  /** Where it is held, in its frame (world units): the point that follows the cursor. */
  readonly grab: Vec3;
}

/**
 * How a payload goes where it plugs in: its `anchor`-th part, by whose
 * connection it plugs in, to `origin` (world units), turned by `turn`;
 * and the rest with it, its frame turned by `frame`.
 */
export interface Motion {
  readonly anchor: number;
  readonly origin: Vec3;
  readonly turn: Turn;
  readonly frame: Turn;
}

const ZERO: Vec3 = { x: 0, y: 0, z: 0 };
/** How near two parts' boxes must come for a connection of one to be in one of the other's, in world units: a connection at a face lies on it. */
const TOUCH = 0.05;

function plus(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

/** Whether parts held together, not a part on its own. */
export function isGroup(holding: Holding): boolean {
  return holding.parts.length > 1;
}

const holdings = new WeakMap<Payload, { readonly lookup: PartLookup; readonly holding: Holding | null }>();

/**
 * The payload as it is held, or null where none of its parts has a
 * connection, or a part is not known. Worked out once for each payload:
 * the cursor asks for it on every move.
 */
export function holdingOf(payload: Payload, lookup: PartLookup): Holding | null {
  const known = holdings.get(payload);
  if (known?.lookup === lookup) return known.holding;
  const holding = hold(payload, lookup);
  holdings.set(payload, { lookup, holding });
  return holding;
}

function hold(payload: Payload, lookup: PartLookup): Holding | null {
  const parts = payload.bricks.map((brick) => ({ brick, part: lookup(brick.partId) }));
  const known = parts.flatMap(({ brick, part }) => (part ? [{ brick, part }] : []));
  if (known.length !== parts.length || !known.some(({ part }) => (part.connectors?.length ?? 0) > 0)) return null;
  const [only] = known;
  return only && known.length === 1 ? holdAlone(only.brick, only.part) : holdTogether(known, payload, lookup);
}

/** A part on its own, held in its own frame. */
function holdAlone(brick: PayloadBrick, part: PartDef): Holding {
  const plugs = part.connectors ?? [];
  const shape = shapeOf(part);
  const span = spanOf(shape);
  return { parts: [{ brick, part, plugs, framed: plugs, first: 0, free: plugs.map(() => true), origin: ZERO, turn: IDENTITY, span }], shape, span, grab: ZERO };
}

/** Parts held together, as the payload has them. */
function holdTogether(known: readonly { readonly brick: PayloadBrick; readonly part: PartDef }[], payload: Payload, lookup: PartLookup): Holding {
  const firsts: number[] = [];
  let count = 0;
  for (const { part } of known) {
    firsts.push(count);
    count += part.connectors?.length ?? 0;
  }
  const placed = known.map(({ brick, part }, index) => {
    // where it is exactly: a brick on the grid stands on whole LDraw units in the world, but not where the payload's corner is a loose part's
    const exact = brick.m ? brick : { ...brick, m: turnOf(brick.r) };
    const origin = brickOrigin(exact, lookup);
    const turn = brickTurn(exact);
    const plugs = part.connectors ?? [];
    const box = brickCellBox(exact, lookup);
    const corners = shapeOf(part).map((corner) => plus(origin, rotateBy(turn, corner)));
    const span = unionOf(spanOf(corners), { min: { x: box.x0, y: box.y0 * PLATE_HEIGHT, z: box.z0 }, max: { x: box.x1, y: box.y1 * PLATE_HEIGHT, z: box.z1 } });
    return { brick, part, plugs, framed: plugs.map((plug) => placeConnector(plug, origin, turn)), first: firsts[index] ?? 0, origin, turn, span, corners };
  });
  const free = freeOf(placed);
  return {
    parts: placed.map(({ corners: _, ...held }, index) => ({ ...held, free: free[index] ?? [] })),
    shape: placed.flatMap(({ corners }) => corners),
    span: placed.map(({ span }) => span).reduce(unionOf),
    grab: { x: payload.grab.x, y: payload.grab.y * PLATE_HEIGHT, z: payload.grab.z },
  };
}

/** The box two boxes take together. */
export function unionOf(a: Span, b: Span): Span {
  return {
    min: { x: Math.min(a.min.x, b.min.x), y: Math.min(a.min.y, b.min.y), z: Math.min(a.min.z, b.min.z) },
    max: { x: Math.max(a.max.x, b.max.x), y: Math.max(a.max.y, b.max.y), z: Math.max(a.max.z, b.max.z) },
  };
}

export function spanOf(corners: Shape): Span {
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const zs = corners.map((c) => c.z);
  return { min: { x: Math.min(...xs), y: Math.min(...ys), z: Math.min(...zs) }, max: { x: Math.max(...xs), y: Math.max(...ys), z: Math.max(...zs) } };
}

/** Whether two boxes meet, or come within TOUCH of each other. */
export function touching(a: Span, b: Span): boolean {
  return (
    a.min.x <= b.max.x + TOUCH &&
    b.min.x <= a.max.x + TOUCH &&
    a.min.y <= b.max.y + TOUCH &&
    b.min.y <= a.max.y + TOUCH &&
    a.min.z <= b.max.z + TOUCH &&
    b.min.z <= a.max.z + TOUCH
  );
}

/**
 * For each part, for each of its connections, whether it is free: plugged
 * into none of the other parts'. Only parts whose boxes meet are matched,
 * found by where their boxes start along x, so a big group is quick.
 */
function freeOf(parts: readonly { readonly framed: readonly Connector[]; readonly span: Span }[]): boolean[][] {
  const used = parts.map(({ framed }) => framed.map(() => false));
  const order = parts.flatMap((part, index) => (part.framed.length > 0 ? [{ part, index }] : [])).sort((a, b) => a.part.span.min.x - b.part.span.min.x);
  order.forEach(({ part: a, index: i }, n) => {
    for (let m = n + 1; m < order.length; m++) {
      const next = order[m];
      if (!next || next.part.span.min.x > a.span.max.x + TOUCH) break;
      if (!touching(a.span, next.part.span)) continue;
      a.framed.forEach((mine, p) =>
        next.part.framed.forEach((theirs, q) => {
          if (!engaged(mine, theirs)) return;
          used[i]![p] = true;
          used[next.index]![q] = true;
        }),
      );
    }
  });
  return used.map((flags) => flags.map((flag) => !flag));
}

/** How the payload goes with its `anchor`-th part at `origin`, turned by `turn`. */
export function motionOf(holding: Holding, anchor: number, origin: Vec3, turn: Turn): Motion {
  const held = holding.parts[anchor];
  // a part on its own is held in its own frame: its turn is the payload's, exactly
  return { anchor, origin, turn, frame: held && held.turn !== IDENTITY ? multiplyTurns(turn, transposeTurn(held.turn)) : turn };
}

/** Where a point of the payload's frame goes. */
export function movedPoint(holding: Holding, motion: Motion, point: Vec3): Vec3 {
  const from = holding.parts[motion.anchor]?.origin ?? ZERO;
  return plus(motion.origin, rotateBy(motion.frame, minus(point, from)));
}

/** Where one of the payload's parts goes: its origin (world units) and its turn. */
export function placeOf(holding: Holding, motion: Motion, index: number): { readonly origin: Vec3; readonly turn: Turn } {
  const held = holding.parts[index];
  if (index === motion.anchor || !held) return { origin: motion.origin, turn: motion.turn };
  return { origin: movedPoint(holding, motion, held.origin), turn: multiplyTurns(motion.frame, held.turn) };
}

/** One of the payload's parts, placed where it goes, loose. */
export function placedPart(holding: Holding, motion: Motion, index: number, lookup: PartLookup): PayloadBrick {
  const held = holding.parts[index];
  if (!held) throw new Error(`No part ${index} in the payload`);
  const { origin, turn } = placeOf(holding, motion, index);
  return placeLoose(held.brick, lookup, { x: origin.x * LDU_PER_UNIT, y: origin.y * LDU_PER_UNIT, z: origin.z * LDU_PER_UNIT }, turn);
}

/**
 * The box a box of the payload's frame takes once moved: the box itself
 * where the turn keeps to the grid, the box round it turned otherwise.
 */
export function movedSpan(holding: Holding, motion: Motion, span: Span): Span {
  const [a, b, c, d, e, f, g, h, i] = motion.frame;
  const half = { x: (span.max.x - span.min.x) / 2, y: (span.max.y - span.min.y) / 2, z: (span.max.z - span.min.z) / 2 };
  const centre = movedPoint(holding, motion, { x: span.min.x + half.x, y: span.min.y + half.y, z: span.min.z + half.z });
  const reach = {
    x: Math.abs(a) * half.x + Math.abs(b) * half.y + Math.abs(c) * half.z,
    y: Math.abs(d) * half.x + Math.abs(e) * half.y + Math.abs(f) * half.z,
    z: Math.abs(g) * half.x + Math.abs(h) * half.y + Math.abs(i) * half.z,
  };
  return { min: minus(centre, reach), max: plus(centre, reach) };
}

/**
 * The box a box of the world takes in the payload's frame, the payload
 * moved by `motion`, widened by TOUCH first: a part of the payload whose
 * box meets it may come within TOUCH of the box in the world, and no
 * other part can. The box round it turned back where the turn leaves the
 * grid.
 */
export function spanInFrame(holding: Holding, motion: Motion, span: Span): Span {
  const [a, b, c, d, e, f, g, h, i] = motion.frame;
  const half = { x: (span.max.x - span.min.x) / 2 + TOUCH, y: (span.max.y - span.min.y) / 2 + TOUCH, z: (span.max.z - span.min.z) / 2 + TOUCH };
  const middle = { x: span.min.x + half.x - TOUCH, y: span.min.y + half.y - TOUCH, z: span.min.z + half.z - TOUCH };
  const from = holding.parts[motion.anchor]?.origin ?? ZERO;
  const centre = plus(from, rotateBy(transposeTurn(motion.frame), minus(middle, motion.origin)));
  // turned back by the frame's transpose: its columns are the rows here
  const reach = {
    x: Math.abs(a) * half.x + Math.abs(d) * half.y + Math.abs(g) * half.z,
    y: Math.abs(b) * half.x + Math.abs(e) * half.y + Math.abs(h) * half.z,
    z: Math.abs(c) * half.x + Math.abs(f) * half.y + Math.abs(i) * half.z,
  };
  return { min: minus(centre, reach), max: plus(centre, reach) };
}
