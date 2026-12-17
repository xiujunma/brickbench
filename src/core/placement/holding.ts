/**
 * A payload as it is held to plug it in by its connections (see
 * attachToConnector): its parts, each with the connections it plugs in by,
 * numbered on from those of the parts before it, and which of them are
 * free, plugged into none of the payload's other parts; where each part is
 * among the others; each part's own shape, which tells whether that part
 * is little more than its bar, so a group goes down an open stud by a bar
 * of one part that is; and the shape they make together, which tells
 * whether the payload is little more than a hole, or reaches past an
 * axle's end. A pin, axle or bar that another of its parts holds a stretch of, or
 * a hole one goes part of the way through, plugs in by each stretch left
 * long enough, the longest first, as a connection of its own: an axle with
 * a gear on it goes into a hole by the axle beside the gear, or by the stub
 * beyond it as C chooses, never with the gear in the hole.
 *
 * A part on its own is held in its own frame, however the payload has it
 * turned: R and T turn it from the way it fits best (ConnectTurn). Parts
 * held together keep to each other as the payload has them, and turn as
 * one about whichever of their free connections plugs them in.
 */
import { LDU_PER_UNIT, PLATE_HEIGHT, type Vec3 } from '../grid';
import { along, engaged, placeConnector, stretchOn } from '../model/connections';
import { brickCellBox, brickOrigin, brickTurn, placeLoose } from '../model/geometry';
import { multiplyTurns, rotateBy, transposeTurn, turnOf, type Turn } from '../orientation';
import type { Connector, PartDef, PartLookup } from '../parts/types';
import type { Payload, PayloadBrick } from './payload';
import { IDENTITY, length, minus, shapeOf, type Shape } from './seating';

/** A box in the world, or in a payload's frame: its least and greatest corners, in world units. */
export interface Span {
  readonly min: Vec3;
  readonly max: Vec3;
}

/** One of a payload's parts, as it is held. */
export interface HeldPart {
  readonly brick: PayloadBrick;
  readonly part: PartDef;
  /**
   * The connections it plugs in by, in its own frame: its part's, but for
   * a pin, axle or bar, or a hole one goes through, that the payload's
   * other parts hold a stretch of, which plugs in by each stretch they
   * leave free, cut to it, the best first (see freeStretches) ...
   */
  readonly plugs: readonly Connector[];
  /** ... and in the frame the payload is held in. */
  readonly framed: readonly Connector[];
  /** For each, which of its part's connections it is, or is a stretch of. */
  readonly of: readonly number[];
  /** The number its first connection has among the payload's: those of the parts before it come first. */
  readonly first: number;
  /** For each, whether it is free: a stretch the others leave, or a connection none of them is plugged into. */
  readonly free: readonly boolean[];
  /**
   * Where its origin is in the payload's frame (world units), how it is
   * turned there, and the box it takes there: its cells, its shape where
   * that reaches past them, and its connections where they stick out of
   * both, as the open stud on a bracket's side does.
   */
  readonly origin: Vec3;
  readonly turn: Turn;
  readonly span: Span;
  /** Its own shape, in the payload's frame: whether it is little more than its bar (see seating.ts). */
  readonly shape: Shape;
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
/** The connections another part may hold a stretch of and leave the rest to plug in by: pins, axles and bars, and the holes they go through. */
const RODS: readonly string[] = ['pin', 'axle', 'bar', 'pinhole', 'axlehole'];
/** How long a stretch of one must be left to plug in by, in studs: less is the play parts have along each other, or too little to hold. */
const LEAST_FREE = 0.25;
/** How near in length two stretches are to count as as long as each other, in studs: what rounding leaves. */
const AS_LONG = 1e-6;

/** A stretch of a connection's line, from and to where along its axis from its middle, in world units. */
export interface Interval {
  readonly from: number;
  readonly to: number;
}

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
  const of = plugs.map((_, index) => index);
  return { parts: [{ brick, part, plugs, framed: plugs, of, first: 0, free: plugs.map(() => true), origin: ZERO, turn: IDENTITY, span, shape }], shape, span, grab: ZERO };
}

/** A part held among others, before the connections the others take are cut from its own. */
type Unfreed = Omit<HeldPart, 'of' | 'first' | 'free'>;

/** Parts held together, as the payload has them. */
function holdTogether(known: readonly { readonly brick: PayloadBrick; readonly part: PartDef }[], payload: Payload, lookup: PartLookup): Holding {
  const grab = { x: payload.grab.x, y: payload.grab.y * PLATE_HEIGHT, z: payload.grab.z };
  const placed = known.map(({ brick, part }) => {
    // where it is exactly: a brick on the grid stands on whole LDraw units in the world, but not where the payload's corner is a loose part's
    const exact = brick.m ? brick : { ...brick, m: turnOf(brick.r) };
    const origin = brickOrigin(exact, lookup);
    const turn = brickTurn(exact);
    const plugs = part.connectors ?? [];
    // as its part has it, in the payload's frame: how far past its ends a part may hang off it too
    const framed = plugs.map((plug): Connector => ({ ...plug, ...placeConnector(plug, origin, turn) }));
    const box = brickCellBox(exact, lookup);
    const corners = shapeOf(part).map((corner) => plus(origin, rotateBy(turn, corner)));
    const span = unionOf(spanOf([...corners, ...endsOf(framed)]), { min: { x: box.x0, y: box.y0 * PLATE_HEIGHT, z: box.z0 }, max: { x: box.x1, y: box.y1 * PLATE_HEIGHT, z: box.z1 } });
    return { brick, part, plugs, framed, origin, turn, span, shape: corners, corners };
  });
  const taken = takenOf(placed);
  const parts: HeldPart[] = [];
  let first = 0;
  placed.forEach(({ corners: _, ...held }, index) => {
    const part = freed(held, taken[index] ?? [], grab, first);
    parts.push(part);
    first += part.plugs.length;
  });
  return { parts, shape: placed.flatMap(({ corners }) => corners), span: placed.map(({ span }) => span).reduce(unionOf), grab };
}

/** The box two boxes take together. */
export function unionOf(a: Span, b: Span): Span {
  return {
    min: { x: Math.min(a.min.x, b.min.x), y: Math.min(a.min.y, b.min.y), z: Math.min(a.min.z, b.min.z) },
    max: { x: Math.max(a.max.x, b.max.x), y: Math.max(a.max.y, b.max.y), z: Math.max(a.max.z, b.max.z) },
  };
}

/** The ends of connections, which may stick out of their part's shape and cells. */
export function endsOf(connectors: readonly Pick<Connector, 'at' | 'axis' | 'length'>[]): Vec3[] {
  return connectors.flatMap(({ at, axis, length }) => [along(at, axis, length / 2), along(at, axis, -length / 2)]);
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
 * For each part, for each of its connections, the stretches of it the
 * other parts' connections plugged into it take. Only parts whose boxes
 * meet are matched, found by where their boxes start along x, so a big
 * group is quick.
 */
function takenOf(parts: readonly { readonly framed: readonly Connector[]; readonly span: Span }[]): Interval[][][] {
  const taken = parts.map(({ framed }) => framed.map((): Interval[] => []));
  const order = parts.flatMap((part, index) => (part.framed.length > 0 ? [{ part, index }] : [])).sort((a, b) => a.part.span.min.x - b.part.span.min.x);
  order.forEach(({ part: a, index: i }, n) => {
    for (let m = n + 1; m < order.length; m++) {
      const next = order[m];
      if (!next || next.part.span.min.x > a.span.max.x + TOUCH) break;
      if (!touching(a.span, next.part.span)) continue;
      a.framed.forEach((mine, p) =>
        next.part.framed.forEach((theirs, q) => {
          if (!engaged(mine, theirs)) return;
          taken[i]?.[p]?.push(stretchOn(mine, theirs));
          taken[next.index]?.[q]?.push(stretchOn(theirs, mine));
        }),
      );
    }
  });
  return taken;
}

/**
 * A part as it is held, its connections numbered on from `first`: each
 * free where the others leave it so, one for each stretch they leave free
 * where they take some of it, cut to it (see freeStretches); the rest as
 * its part has them, not free.
 */
function freed(held: Unfreed, taken: readonly (readonly Interval[])[], grab: Vec3, first: number): HeldPart {
  const cuts = held.framed.flatMap((framed, p) => {
    const plug = held.plugs[p];
    if (!plug) return [];
    const stretches = freeStretches(framed, taken[p] ?? [], grab);
    if (stretches.length === 0) return [{ of: p, plug, framed, free: false }];
    return stretches.map((stretch) => ({ of: p, plug: cutTo(plug, stretch), framed: cutTo(framed, stretch), free: true }));
  });
  return { ...held, plugs: cuts.map(({ plug }) => plug), framed: cuts.map(({ framed }) => framed), of: cuts.map(({ of }) => of), first, free: cuts.map(({ free }) => free) };
}

/**
 * The stretches of a connection free to plug in by, best first: all of it,
 * where none of the other parts' connections is in it; where some are, each
 * they leave of a pin, axle or bar, or of a hole one goes through, long
 * enough to plug in by, the longest first and, of two as long, the one
 * nearer where the payload is held (`grab`, in the connection's frame);
 * none otherwise.
 */
export function freeStretches(connector: Connector, taken: readonly Interval[], grab: Vec3): Interval[] {
  const half = connector.length / 2;
  if (taken.length === 0) return [{ from: -half, to: half }];
  if (!RODS.includes(connector.kind)) return [];
  const gaps: Interval[] = [];
  let start = -half;
  for (const stretch of [...taken].sort((a, b) => a.from - b.from)) {
    gaps.push({ from: start, to: Math.min(stretch.from, half) });
    start = Math.max(start, stretch.to);
  }
  gaps.push({ from: start, to: half });
  const away = (gap: Interval): number => length(minus(along(connector.at, connector.axis, (gap.from + gap.to) / 2), grab));
  return gaps
    .filter((gap) => gap.to - gap.from >= LEAST_FREE)
    .sort((a, b) => {
      const longer = b.to - b.from - (a.to - a.from);
      return Math.abs(longer) > AS_LONG ? longer : away(a) - away(b);
    });
}

/** Where the middle of the whole connection a part's `index`-th plug is, or is cut from, lies in the payload's frame. */
export function wholeMiddle(held: HeldPart, index: number): Vec3 {
  const whole = held.part.connectors?.[held.of[index] ?? -1];
  return whole ? placeConnector(whole, held.origin, held.turn).at : (held.framed[index]?.at ?? held.origin);
}

/**
 * A connection cut to a stretch of it: itself, where that is all of it. No
 * part hangs off an end it is cut at, where another of the payload's parts
 * takes the rest (see Connector.overhang).
 */
export function cutTo(connector: Connector, stretch: Interval): Connector {
  const half = connector.length / 2;
  if (stretch.from <= -half && stretch.to >= half) return connector;
  const middle = (stretch.from + stretch.to) / 2;
  const { at, axis, overhang } = connector;
  const cut = { ...connector, at: { x: at.x + axis.x * middle, y: at.y + axis.y * middle, z: at.z + axis.z * middle }, length: stretch.to - stretch.from };
  return overhang ? { ...cut, overhang: [stretch.from <= -half ? overhang[0] : 0, stretch.to >= half ? overhang[1] : 0] } : cut;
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
