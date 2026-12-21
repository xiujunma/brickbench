/**
 * Plugging parts together by their Technic and click-hinge connections: a
 * pin into a pin hole, a beam onto a pin, an axle into a hole, a gear or
 * wheel along an axle, a hinge's finger into its fork, a ball into its
 * socket. The part being built turns so its connection lines up with the
 * one under the cursor and goes exactly where that puts it, loose: at any
 * angle, and plugged into its neighbour rather than colliding with it. Of
 * its connections that fit, it goes on by the one that leaves it best
 * placed, or the one C chooses; an axle goes a stud into a hole, or as much
 * further as D pushes it; a part on a ball joint leans as far as T leans it
 * toward one side of itself, and as far as Y leans it toward the other.
 * Parts pasted or dragged together plug in as one, by any of their
 * connections that is not plugged into another of them, or by a stretch
 * of one that the others leave free (holding.ts).
 */
import { PLATE_HEIGHT, type Vec3 } from '../grid';
import { along, brickConnectors, connectionsAround, dot, FINGERED, isBallJoint, isRound, onOneLine, SET_JOINTS, takenOn, type Stretch, type WorldConnector } from '../model/connections';
import { brickCellBox, brickTurn } from '../model/geometry';
import { isPair } from '../model/mates';
import type { Brick } from '../model/types';
import { multiplyTurns, rotateBy, transposeTurn, turnAbout, type Turn } from '../orientation';
import type { Connector, ConnectorKind, PartDef, PartLookup } from '../parts/types';
import type { Attachment } from './attach';
import { adjacentBases, feedsShooter, haveRoom, inTheWayOf, isOutside, nearParts, NOTHING_TAKEN, onOneHinge, ROOM_ASIDE, seatsOf, spanOfBrick, twoInOne, type Room, type TakenOf } from './fitting';
import { holdingOf, isGroup, motionOf, placedPart, wholeMiddle, type Holding, type Motion, type Span } from './holding';
import type { Payload, PayloadBrick } from './payload';
import type { Hit } from './ray';
import {
  barInClip,
  endsFor,
  furtherIn,
  IDENTITY,
  inByFreeEnd,
  length,
  minus,
  mouthOf,
  offEnds,
  placeOn,
  plugsInto,
  pushesIn,
  reachOf,
  reachTo,
  rodHoleWay,
  seatIn,
  shapeOf,
  squareTo,
  sticksOut,
  turnTaking,
  unit,
  type Shape,
} from './seating';

/**
 * How the part being built is held: which of its own connections it goes
 * on by (C), how R and T turn it from the way it fits best by that one,
 * quarter turns about the connection and end over end, how far D pushes an
 * axle into a hole, and how far T and Y lean a part on a ball joint, each
 * toward one side of itself or the other, instead of turning it over.
 */
export interface ConnectTurn {
  readonly spin: number;
  readonly flipped: boolean;
  /** The connection it goes on by, as its index among its own, where that one plugs in; unset, or where it does not, whichever fits best. */
  readonly via?: number;
  /** Which of the places an axle can go into a hole it goes to (see furtherIn), from 0, a stud in; past the last there is, the last. Unset, 0. */
  readonly deeper?: number;
  /** How many steps (LEAN_STEP) a part on a ball joint leans from straight out of its socket, toward one side of itself (see leanOf), negative the other way; past the last there is either way, the last. Unset, 0. */
  readonly lean?: number;
  /** How many steps it leans toward its other side (Y), either way, as `lean` does. Unset, 0. */
  readonly side?: number;
}

/** How far into a hole an axle goes, of how far it could (D): the `at`-th of `of` places, from 0, a stud in. */
export interface PlugDepths {
  readonly at: number;
  readonly of: number;
}

/**
 * How far a part on a ball joint leans, in steps (LEAN_STEP) from 0,
 * straight out of its socket: `at` toward one side of itself (T), and
 * `side` toward its other side (Y), negative the other way, each no
 * further than `of` less one either way.
 */
export interface PlugLeans {
  readonly at: number;
  readonly of: number;
  readonly side: number;
}

/**
 * The ways a part can plug in where it does, and which it takes: for each
 * way, the connection of its own it goes on by (its index among them), the
 * way it takes by itself first; and `at`, the way it takes.
 */
export interface PlugWays {
  readonly at: number;
  readonly plugs: readonly number[];
}

/**
 * One way the payload can plug in: by which of its connections (the
 * `plug`-th of the payload's, of its `part`-th part: see Holding), how that
 * part is turned, where its origin and that connection's middle go (world
 * units), and how well it sits.
 */
interface Fit {
  readonly part: number;
  readonly plug: number;
  readonly turn: Turn;
  readonly origin: Vec3;
  readonly middle: Vec3;
  readonly score: readonly number[];
}

/** trace(aᵀ · b): the larger, the less one rotation turns from the other. */
function closeness(a: Turn, b: Turn): number {
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += (a[i] ?? 0) * (b[i] ?? 0);
  return sum;
}

/**
 * The joints of hinges and turntables, whose halves are bricks in their own
 * right: with its joint taken, a half is still a brick to build on or
 * beside. What goes into any other connection (a pin, a bar, a minifigure's
 * arm) is little without it.
 */
const BRICK_JOINTS: readonly string[] = [...FINGERED, ...SET_JOINTS];

/** How near the point LDraw draws a part about one of its clips must be to be the one the part goes on by, in studs. */
const DRAWN_ABOUT = 0.05;

/**
 * Whether a part is drawn about this connection of its own: LDraw draws a
 * part that turns on something about the point it turns on, a droid's or a
 * skeleton's arm about the clip at its shoulder. Such a part goes onto a
 * shoulder by that clip when it stands as upright either way and clears
 * the ground (see fitsOf).
 */
function drawnAbout(plug: Connector, part: PartDef): boolean {
  const origin = part.ldraw?.origin;
  return origin !== undefined && Math.hypot(plug.at.x - origin[0], plug.at.y - origin[1], plug.at.z - origin[2]) < DRAWN_ABOUT;
}

/** How far T leans a part on a ball joint for each press, in degrees: three presses take it to 45°. */
export const LEAN_DEGREES = 15;
const LEAN_STEP = (LEAN_DEGREES * Math.PI) / 180;
/** How many leans T gives a part each way, straight out of its socket among them: 0°, 15°, 30° and 45°, one way or the other. */
const LEANS = 4;
/** The balls of ball joints: the other halves are their sockets. */
const BALLS: readonly ConnectorKind[] = ['towball', 'technicball', 'ball16', 'ball18', 'ball19'];

/**
 * The turn that leans a part on a ball joint from straight, about the
 * ball's middle: `lean` steps (LEAN_STEP) toward one side of itself, up as
 * the part lies from the joint (out of the socket's mouth for a ball's
 * part, back from the ball for a socket's; towards X where it lies
 * upright), and `side` steps toward its other side, about the upright,
 * each the other way where it is negative. From there R turns it round the
 * socket, and with it both ways it leans.
 */
function leanOf(plug: Connector, joint: WorldConnector, lean: number, side: number): Turn {
  const out = BALLS.includes(plug.kind) ? joint.axis : { x: -joint.axis.x, y: -joint.axis.y, z: -joint.axis.z };
  const up = squareTo(out);
  const across = unit({ x: out.y * up.z - out.z * up.y, y: out.z * up.x - out.x * up.z, z: out.x * up.y - out.y * up.x });
  return multiplyTurns(turnAbout(across, lean * LEAN_STEP), turnAbout(up, side * LEAN_STEP));
}

/** Joints whose halves LDraw draws the same way round, pivots and all, though they face each other about that pivot (see restTurn). */
const FACING_ON_PIVOT: readonly ConnectorKind[] = ['jointmale', 'jointfemale'];
/** These parts also share an orientation at rest. Wide ears or hair can make a head's box overlap less sideways. */
const SAME_FACING: readonly ConnectorKind[] = ['neck', 'head', 'babyneck', 'babyhead', 'rotorhole', 'rotorpin'];

/**
 * How the half of a hinge or a turntable goes onto its other half, there
 * already, at rest (see SET_JOINTS): turned as that half is, and from there
 * the shortest way that lines its pivot up with the other's. LDraw draws
 * the two halves of most as they go together, so that is no turn at all:
 * a top goes onto its base as LDraw's assembled hinge has it, whether the
 * base stands, lies on its side or hangs upside down. Where their pivots
 * point opposite ways, one half goes on turned half round: the halves of a
 * 1 × 8 hinge brick, which LDraw draws the same way round though they face
 * each other. So do the halves of an articulated joint (FACING_ON_PIVOT),
 * whose pin stands upright: they lie in line, as sets have them.
 */
function restTurn(plug: Connector, socket: WorldConnector, target: Brick): Turn {
  const facing = brickTurn(target);
  const lined = multiplyTurns(facing, turnTaking(plug.axis, rotateBy(transposeTurn(facing), socket.axis)));
  return FACING_ON_PIVOT.includes(socket.kind) ? multiplyTurns(turnAbout(socket.axis, Math.PI), lined) : lined;
}

/**
 * A hinge, turntable, head or propeller starts in its resting position.
 * For other connections try each way it can point along the socket at
 * every quarter turn about it. endsFor judges the plug as `framed`, in
 * the same frame as the payload's `shape`. Each turn applies to the
 * part carrying the plug.
 */
function turnsFor(plug: Connector, framed: Connector, socket: WorldConnector, hit: Hit, shape: Shape, target: Brick, asTarget: 1 | -1): Turn[] {
  if (SET_JOINTS.includes(socket.kind) || SAME_FACING.includes(socket.kind)) return [restTurn(plug, socket, target)];
  return endsFor(framed, socket, hit, shape, asTarget).flatMap((axis) => {
    const lined = turnTaking(plug.axis, axis);
    return [0, 1, 2, 3].map((spin) => multiplyTurns(turnAbout(axis, (spin * Math.PI) / 2), lined));
  });
}

/**
 * The most of their connections that parts held together try at a
 * connection, those nearest where they are held: enough for C to choose
 * from, and few enough to try every way of each as the cursor moves.
 */
const MOST_TRIED = 8;

/** One of the payload's connections that can plug it in: of its `part`-th part, the `index`-th of that part's, in its own frame and in the payload's. */
interface Candidate {
  readonly part: number;
  readonly index: number;
  readonly plug: Connector;
  readonly framed: Connector;
}

/**
 * The payload's connections that can plug it into the socket: a part's
 * own, in order; of parts held together, the free ones (see Holding), the
 * MOST_TRIED nearest where they are held, each stretch of a rod as near as
 * the whole of it, so that the longest is tried first.
 */
function candidates(holding: Holding, socket: WorldConnector): Candidate[] {
  const all = holding.parts.flatMap((held, part) =>
    held.plugs.flatMap((plug, index): Candidate[] => {
      const framed = held.framed[index];
      return framed && held.free[index] && plugsInto(framed, socket, held.shape) ? [{ part, index, plug, framed }] : [];
    }),
  );
  if (!isGroup(holding)) return all;
  // to a millionth of a stud, so connections as near as each other keep their order
  const away = ({ part, index }: Candidate): number => {
    const held = holding.parts[part];
    return held ? Math.round(length(minus(wholeMiddle(held, index), holding.grab)) * 1e6) : 0;
  };
  return all
    .map((candidate) => ({ candidate, away: away(candidate) }))
    .sort((a, b) => a.away - b.away)
    .slice(0, MOST_TRIED)
    .map(({ candidate }) => candidate);
}

/** Whether any of the payload's connections can plug it into the socket. */
function canPlugInto(holding: Holding, socket: WorldConnector): boolean {
  return holding.parts.some((held) => held.framed.some((framed, index) => held.free[index] && plugsInto(framed, socket, held.shape)));
}

/**
 * How well the payload sits at the socket moved by `motion` (see fitsOf),
 * or null where it cannot go so: where a connection of it would have no
 * room, two axles of a part would be in one hole, or it would go into two
 * of the target's hinges on different lines.
 */
type Judge = (motion: Motion, plug: Connector, shoulder: number, by: number) => number[] | null;

/**
 * The brick the payload plugs into, as fitting the payload to it asks
 * about it for every way tried: its connections in the world, the cells it
 * takes and the box it fills (spanOfBrick), worked out once a move.
 */
interface Target {
  readonly brick: Brick;
  readonly sockets: readonly WorldConnector[];
  readonly box: ReturnType<typeof brickCellBox>;
  readonly span: Span;
}

function targetOf(brick: Brick, sockets: readonly WorldConnector[], lookup: PartLookup): Target {
  return { brick, sockets, box: brickCellBox(brick, lookup), span: spanOfBrick(brick, lookup, sockets) };
}

function judgeAt(holding: Holding, socket: WorldConnector, target: Target, lookup: PartLookup, room: Room): Judge {
  const { sockets, box: targetBox, span: targetSpan } = target;
  const facing = isRound(socket.kind) ? null : brickTurn(target.brick);
  const ballSeats = socket.kind === 'axle' || socket.kind === 'axlehole' ? sockets.filter((c) => c.kind === 'socket16') : [];
  return (motion, plug, shoulder, by) => {
    const near = nearParts(holding, motion, targetSpan);
    const seated = seatsOf(holding, motion, near, sockets);
    if (!haveRoom(seated, room) || twoInOne(holding, motion, near, sockets) || !onOneHinge(seated)) return null;
    const placed = near.map((index) => placedPart(holding, motion, index, lookup));
    const outside = isOutside(holding, motion, near, placed, lookup) ? 1 : 0;
    const [a, , , , e, , , , i] = motion.turn;
    // upright as the payload is held: a part on its own as it is drawn, parts held together as they are
    const upright = motion.frame[4] ?? 0;
    const aligned = ballSeats.length > 0 && feedsShooter(holding, motion, near, ballSeats);
    // Where the two ends of an axle pin take the same space, prefer the pin in a round hole and the axle in a cross hole.
    // On longer runs keep judging by how much room each leaves for other parts.
    const axleInPinHole = socket.length <= 1 && isPair(plug.kind, socket.kind, 'axle', 'pinhole');
    return [
      outside, -seated.length, aligned ? 0 : 1, -upright, -shoulder, axleInPinHole ? 1 : 0,
      inTheWayOf(placed, targetBox, lookup), facing ? -closeness(facing, motion.turn) : 0, by, -(a + e + i),
    ];
  };
}

/**
 * Every way the payload plugs into the socket, scored: first a way it can
 * be built, inside the build area and not into the ground, then the most
 * of its connections plugged into the target's (a torso on both studs of
 * the hips), with a magazine aligned on its shooter, then most upright.
 * Prefer an arm's shoulder clip (drawnAbout), with its hand inwards on a
 * pair of shoulders, and a pin in a short round hole over an axle.
 * Then least in the target's way as their boxes tell
 * it, then (but for round connections, whose turn means nothing) facing
 * most as the target does, then an axle into a hole from the side the
 * cursor is on before one through it from the other (see inByFreeEnd),
 * then turned least. Which of its own connections a part goes on by is
 * settled here, unless C chooses another: R and T turn it about that one.
 * A hinge's or a turntable's half goes on one way, as the two are drawn
 * together (restTurn), from which R and T still turn it; a ball into its
 * socket with its stem straight out of the mouth, as a socket onto a ball
 * (endsFor), from which R turns it round the socket and T leans it
 * (leanOf). A part goes into
 * one of the target's hinges, not into two on different lines at once:
 * fingers hold a part to one side of them, so that would lay it through
 * the target, as a hinge plate with fingers on both ends lies turned round
 * onto its twin. And it goes into none of the target's connections where
 * another part already is: a pin into no hole a pin fills, a second top
 * onto no hinge. Parts held together go on as one, by any of their free
 * connections (see candidates), upright as they are held.
 */
function fitsOf(holding: Holding, socket: WorldConnector, hit: Hit, aimed: Target, lookup: PartLookup, room: Room): Fit[] {
  const { brick: target, sockets } = aimed;
  // the socket as its own part has it, to tell a bar that sticks out of that part, or the ends of an axle a part may hang off
  const targetPart = lookup(target.partId);
  const own =
    socket.kind === 'bar' || socket.kind === 'axle'
      ? targetPart?.connectors?.[sockets.findIndex((other) => other.kind === socket.kind && length(minus(other.at, socket.at)) < 1e-9 && Math.abs(dot(other.axis, socket.axis)) > 1 - 1e-9)]
      : undefined;
  const owner = targetPart ? shapeOf(targetPart) : undefined;
  // A super battle droid's shoulders are two bars pointing outwards, each held at both ends.
  // A neck between shoulders makes a row of three, so the neck cannot count as a shoulder.
  const row = socket.kind === 'bar' ? sockets.filter((c) => c.kind === 'bar' && c !== socket && onOneLine(c, socket)) : [];
  const opposite = row.length === 1 && row[0] && dot(row[0].axis, socket.axis) < 0 ? row[0] : undefined;
  const shoulder = socket.kind === 'bar' && (opposite !== undefined || (own !== undefined && owner !== undefined && sticksOut(own, owner)));
  const judge = judgeAt(holding, socket, aimed, lookup, room);
  const side = mouthOf(socket, hit.point);
  const fits: Fit[] = [];
  for (const { part, index, plug, framed } of candidates(holding, socket)) {
    const held = holding.parts[part];
    if (!held) continue;
    // which way the part points along the socket, turned as the target is: by its own connection, however the payload has the part turned
    const asTarget = plug.kind === 'rodhole' && own && owner
      ? rodHoleWay(own, owner, side)
      : dot(rotateBy(brickTurn(target), plug.axis), socket.axis) < 0 ? -1 : 1;
    if (asTarget === undefined) continue;
    const middle = placeOn(plug, socket, hit, room.taken(socket), asTarget, offEnds(framed, holding.shape, socket, own, owner));
    if (middle === null) continue;
    // an axle turned to have come through a hole, the rest of its part beyond the far face, goes as far as it goes
    const through = pushesIn(plug, socket) ? seatIn(plug, socket, side, room.taken(socket), true) : null;
    // An arm on a shoulder goes on by the clip it is drawn about.
    const about = shoulder && plug.kind === 'clip' && drawnAbout(plug, held.part);
    const hand = about && opposite ? held.plugs.find((p) => p !== plug && p.kind === 'clip') : undefined;
    for (const turn of turnsFor(plug, framed, socket, hit, held.shape, target, asTarget)) {
      const by = through && !inByFreeEnd(framed, holding.shape, motionOf(holding, part, middle, turn).frame, socket, side) ? 1 : 0;
      // a bar shorter than the clip it goes into lies against what holds it, the clip off its free end
      const shift = plug.kind === 'bar' && socket.kind === 'clip' ? barInClip(framed, holding.shape, dot(rotateBy(turn, plug.axis), socket.axis) < 0 ? -1 : 1, socket) : 0;
      if (shift === null) continue;
      const seat = by ? (through ?? middle) : along(middle, socket.axis, shift);
      const origin = minus(seat, rotateBy(turn, plug.at));
      // On a pair of shoulders the hand hangs towards the middle, as on the assembled droid.
      const inward = hand && opposite && dot(rotateBy(turn, minus(hand.at, plug.at)), minus(opposite.at, socket.at)) > 0;
      const score = judge(motionOf(holding, part, origin, turn), plug, inward ? 2 : about ? 1 : 0, by);
      if (score) fits.push({ part, plug: held.first + index, turn, origin, middle: seat, score });
    }
  }
  return fits;
}

/**
 * The line a part turns end over end about, through its connection's
 * middle and square to the connection: the one of its own axes that points
 * most from there towards its middle, so it turns over where it stands.
 */
function overAxis(fit: Fit, connection: Vec3, middle: Vec3): Vec3 {
  const [a, b, c, d, e, f, g, h, i] = fit.turn;
  const own = [
    { x: a, y: d, z: g },
    { x: b, y: e, z: h },
    { x: c, y: f, z: i },
  ].filter((v) => Math.abs(dot(v, connection)) < 1e-6);
  const towards = minus(middle, fit.middle);
  const square = minus(towards, { x: connection.x * dot(towards, connection), y: connection.y * dot(towards, connection), z: connection.z * dot(towards, connection) });
  const best = own.reduce<Vec3 | null>((top, v) => (top === null || Math.abs(dot(v, square)) > Math.abs(dot(top, square)) ? v : top), null);
  return best ?? (length(square) > 1e-6 ? unit(square) : squareTo(connection));
}

function better(a: Fit, b: Fit): boolean {
  for (let k = 0; k < a.score.length; k++) {
    const d = (a.score[k] ?? 0) - (b.score[k] ?? 0);
    if (Math.abs(d) > 1e-9) return d < 0;
  }
  return false;
}

function bestOf(fits: readonly Fit[]): Fit | null {
  return fits.reduce<Fit | null>((top, fit) => (top === null || better(fit, top) ? fit : top), null);
}

/** Every way the payload plugs into the nearest of `sockets` that has room for it, with that socket. */
function fitsAt(holding: Holding, sockets: readonly WorldConnector[], hit: Hit, target: Target, lookup: PartLookup, room: Room): { readonly socket: WorldConnector; readonly fits: readonly Fit[] } | null {
  for (const socket of sockets) {
    const fits = fitsOf(holding, socket, hit, target, lookup, room);
    if (fits.length > 0) return { socket, fits };
  }
  return null;
}

/** One way the payload plugs in: the connections of its own it goes on by that way, and its best fit. */
interface Way {
  readonly plugs: readonly number[];
  readonly best: Fit;
}

/** Whether a unit axis runs along one of the grid's, either way. */
function onGridAxis(axis: Vec3): boolean {
  return Math.max(Math.abs(axis.x), Math.abs(axis.y), Math.abs(axis.z)) > 1 - 1e-6;
}

/**
 * The ways a part can plug in at a connection, best first: one for each of
 * its own connections that goes on there, but one for all of those its
 * shape makes alike (PartDef.alike): a pin goes into a hole by either of its
 * two ends, and a beam onto a pin by the hole at one end lies as it would by
 * the hole at the other, turned half round. That holds while the quarter
 * turns R gives keep to the grid, the connection's axis and the part's own
 * running along the grid's; at a tilted one, a minifigure hand's clip, R's
 * quarters by one alike connection are not those by the other, so each is
 * a way of its own. Of two that fit as well, the one whose best fit came
 * first goes first, as that fit is the one the part takes by itself. Parts
 * held together have a way for each connection they go on by: what the
 * index makes alike in one of them may not be in all of them.
 */
function waysOf(holding: Holding, fits: readonly Fit[], socket: WorldConnector): Way[] {
  const [only] = holding.parts;
  const ways = new Map<number, Way>();
  for (const fit of fits) {
    const own = only?.plugs[fit.plug];
    const like = !isGroup(holding) && own && onGridAxis(own.axis) && onGridAxis(socket.axis) ? (only.part.alike?.[fit.plug] ?? fit.plug) : fit.plug;
    const way = ways.get(like);
    ways.set(like, way ? { plugs: way.plugs.includes(fit.plug) ? way.plugs : [...way.plugs, fit.plug], best: better(fit, way.best) ? fit : way.best } : { plugs: [fit.plug], best: fit });
  }
  const order = new Map(fits.map((fit, index) => [fit, index]));
  return [...ways.values()].sort((a, b) => (better(a.best, b.best) ? -1 : better(b.best, a.best) ? 1 : (order.get(a.best) ?? 0) - (order.get(b.best) ?? 0)));
}

/** The connection to plug in by for the way after the one taken (C), or before it (`back`); null where there is no other way. */
export function nextWay(ways: PlugWays, back: boolean): number | null {
  const count = ways.plugs.length;
  if (count < 2) return null;
  return ways.plugs[(ways.at + (back ? count - 1 : 1)) % count] ?? null;
}

/** The lean after the one a part on a ball joint has, a step one way (T or Y), or the other (`back`); from as far as it leans either way, straight again. */
export function nextLean(at: number, of: number, back: boolean): number {
  const next = at + (back ? -1 : 1);
  return Math.abs(next) < of ? next : 0;
}

/** A lean of so many steps, no further than LEANS less one either way. */
function leanWithin(steps: number | undefined): number {
  return Math.min(Math.max(steps ?? 0, 1 - LEANS), LEANS - 1);
}

/** The place an axle goes to in a hole after the one it is at, half a stud further in (D), or before it (`back`), round from the last to the first; null where it has no other. */
export function nextDepth(depths: PlugDepths, back: boolean): number | null {
  if (depths.of < 2) return null;
  return (depths.at + (back ? depths.of - 1 : 1)) % depths.of;
}

/**
 * Where a payload plugs in, whether it has room there (false where another
 * part already is, and it has nowhere else to go), the ways it could plug
 * in there, C's to choose from; where it goes in by an axle into a hole,
 * how far in it goes of how far it could, D's; and on a ball joint, how far
 * it leans of how far it could, T's.
 */
export interface Plugging extends Attachment {
  readonly free: boolean;
  readonly ways: PlugWays;
  readonly depths?: PlugDepths;
  readonly leans?: PlugLeans;
}

/** The middle of the box the payload's parts take, placed: about which T turns it over. */
function middleOf(bricks: readonly PayloadBrick[], lookup: PartLookup): Vec3 {
  const boxes = bricks.map((brick) => brickCellBox(brick, lookup));
  const low = (pick: (box: Box) => number): number => boxes.reduce((least, box) => Math.min(least, pick(box)), Infinity);
  const high = (pick: (box: Box) => number): number => boxes.reduce((most, box) => Math.max(most, pick(box)), -Infinity);
  return {
    x: (low((box) => box.x0) + high((box) => box.x1)) / 2,
    y: ((low((box) => box.y0) + high((box) => box.y1)) / 2) * PLATE_HEIGHT,
    z: (low((box) => box.z0) + high((box) => box.z1)) / 2,
  };
}

type Box = ReturnType<typeof brickCellBox>;

/**
 * How T turns the payload from its best fit, by its connection `plug` at
 * `socket` (see attachToConnector): end over end where it stands, where it
 * is `flipped`, except in a stud or a blind rod hole. On a ball joint,
 * leant `lean` steps toward one side of itself and `side` toward the other
 * (leanOf).
 */
function tipOf(flipped: boolean, lean: number, side: number, holding: Holding, best: Fit, plug: Connector, socket: WorldConnector, lookup: PartLookup): Turn {
  if (isBallJoint(socket.kind)) return leanOf(plug, socket, lean, side);
  if (!flipped || socket.kind === 'barhole' || socket.kind === 'rodhole' || plug.kind === 'rodhole') return IDENTITY;
  const motion = motionOf(holding, best.part, best.origin, best.turn);
  const placed = holding.parts.map((_, index) => placedPart(holding, motion, index, lookup));
  return turnAbout(overAxis(best, socket.axis, middleOf(placed, lookup)), Math.PI);
}

/** The payload's parts as they plug in: from the corner of the box they take (their least x, y and z), and where that corner goes. */
function attachmentOf(bricks: readonly PayloadBrick[], lookup: PartLookup): Attachment {
  const offset = bricks.reduce((least, brick) => ({ x: Math.min(least.x, brick.x), y: Math.min(least.y, brick.y), z: Math.min(least.z, brick.z) }), { x: Infinity, y: Infinity, z: Infinity });
  const boxes = bricks.map((brick) => brickCellBox(brick, lookup));
  const w = boxes.reduce((most, box) => Math.max(most, box.x1), -Infinity) - boxes.reduce((least, box) => Math.min(least, box.x0), Infinity);
  const h = boxes.reduce((most, box) => Math.max(most, box.y1), -Infinity) - boxes.reduce((least, box) => Math.min(least, box.y0), Infinity);
  const d = boxes.reduce((most, box) => Math.max(most, box.z1), -Infinity) - boxes.reduce((least, box) => Math.min(least, box.z0), Infinity);
  const size = { w, h, d };
  return {
    payload: { bricks: bricks.map((brick) => ({ ...brick, x: brick.x - offset.x, y: brick.y - offset.y, z: brick.z - offset.z })), size, grab: { x: w / 2, y: h / 2, z: d / 2 } },
    offset,
  };
}

/**
 * The target's connections in reach of the cursor that one of the payload's
 * can plug into, nearest first. Those out of reach go first, as the cursor
 * reaches few: asking which of a large group's connections plug into each
 * of a part's would cost more than the rest of a move.
 */
function socketsNear(holding: Holding, sockets: readonly WorldConnector[], hit: Hit): WorldConnector[] {
  return sockets
    .map((socket) => ({ socket, reach: reachTo(socket, hit.point) }))
    .filter(({ socket, reach }) => reach <= reachOf(socket) && canPlugInto(holding, socket))
    .sort((a, b) => a.reach - b.reach)
    .map(({ socket }) => socket);
}

/** What the parts already plugged into the target's connections take of each, among `others`: worked out once for each connection asked about. */
function takenAround(around: readonly WorldConnector[]): TakenOf {
  const taken = new Map<WorldConnector, readonly Stretch[]>();
  return (socket) => {
    const known = taken.get(socket) ?? takenOn(socket, around);
    taken.set(socket, known);
    return known;
  };
}

/**
 * Where the payload plugs into the connection of `target` under the cursor:
 * the best fit by the connection of its own C chose (`via`), where that one
 * plugs in there, by whichever fits best otherwise, an axle pushed further
 * into a hole by D (`deeper`), turned by R (`spin`) about the connection
 * and end over end by T (`flipped`), or on a ball joint leant by T and Y
 * (`lean`, `side`) instead; null when no connection of the payload mates one of
 * the target's, or the cursor is not at one. Parts held together plug in
 * as one, by any of their free connections, and keep to each other as they
 * are (see Holding).
 *
 * A connection that a part among `others` (the bricks already there; the
 * target among them is skipped) is plugged into is taken: the payload goes
 * into the nearest in reach that has room for it, onto a pin against what
 * is on it, along an axle clear of what is on it, into a hole as far as
 * what is in it. With none, it depends on what the connection is. At a
 * hinge or a turntable the payload does not plug in (null), and builds on
 * the target as on any brick, as it does on one that comes ready put
 * together. At a hole, a pin, a clip, a minifigure's joint or a ball joint
 * it has nowhere else to go: it comes back where it would have gone, with
 * no room there (`free` false).
 */
export function attachToConnector(hit: Hit, target: Brick, payload: Payload, turned: ConnectTurn, lookup: PartLookup, others: Iterable<Brick>): Plugging | null {
  const holding = holdingOf(payload, lookup);
  if (!holding) return null;
  const all = brickConnectors(target, lookup);
  const near = socketsNear(holding, all, hit);
  if (near.length === 0) return null;
  const around = connectionsAround(target, others, lookup);
  const base = near.find((socket) => socket.kind === 'hingebase');
  const aimed = targetOf(target, base ? [...all, ...adjacentBases(base, around)] : all, lookup);
  const takenOf = takenAround(around);
  const room: Room = { taken: takenOf, own: true };
  const roomy = fitsAt(holding, near, hit, aimed, lookup, room);
  const found = roomy ?? fitsAt(holding, near.filter((socket) => !BRICK_JOINTS.includes(socket.kind)), hit, aimed, lookup, ROOM_ASIDE);
  if (!found) return null;
  const { socket, fits } = found;
  const ways = waysOf(holding, fits, socket);
  // by the connection chosen, where it goes on here; the best fit otherwise
  const best = bestOf(fits.filter((fit) => fit.plug === turned.via)) ?? bestOf(fits);
  const held = best ? holding.parts[best.part] : undefined;
  const plug = best && held ? held.plugs[best.plug - held.first] : undefined;
  const framed = best && held ? held.framed[best.plug - held.first] : undefined;
  if (!best || !plug || !framed) return null;
  const placedBy = (motion: Motion): PayloadBrick[] => holding.parts.map((_, index) => placedPart(holding, motion, index, lookup));
  // from the best fit, T turns the payload over or leans it (tipOf), Y leans it toward its other side, and R a quarter turn about the connection for each press
  const ball = isBallJoint(socket.kind);
  const lean = ball ? leanWithin(turned.lean) : 0;
  const aside = ball ? leanWithin(turned.side) : 0;
  const turn = multiplyTurns(turnAbout(socket.axis, (turned.spin * Math.PI) / 2), tipOf(turned.flipped, lean, aside, holding, best, plug, socket, lookup));
  const facing = multiplyTurns(turn, best.turn);
  // an axle goes into a hole the way it ends up pointing: by a free end, a stud in or as much further as D pushes it (furtherIn), away from the
  // mouth; turned to have come through the hole, as far as it goes (see seatIn)
  const side = mouthOf(socket, hit.point);
  const pushes = pushesIn(plug, socket);
  const byFreeEnd = pushes && inByFreeEnd(framed, holding.shape, motionOf(holding, best.part, best.middle, facing).frame, socket, side);
  const places = (byFreeEnd ? furtherIn(plug, socket, hit, takenOf(socket)) : null) ?? [0];
  const deeper = Math.min(Math.max(turned.deeper ?? 0, 0), places.length - 1);
  const seat = pushes ? (seatIn(plug, socket, side, (roomy ? takenOf : NOTHING_TAKEN)(socket), !byFreeEnd) ?? best.middle) : best.middle;
  const further = places[deeper] ?? 0;
  const middle = further === 0 ? seat : along(seat, socket.axis, -side * further);
  const motion = motionOf(holding, best.part, along(middle, rotateBy(turn, minus(best.origin, best.middle)), 1), facing);
  const by = nearParts(holding, motion, aimed.span);
  return {
    ...attachmentOf(placedBy(motion), lookup),
    // as it ends up, turned by R and T: another of its connections may have come to one that is taken, or clear of one;
    // T can turn a canopy's other hinge top into the base on the far side of the one aimed at
    free: haveRoom(seatsOf(holding, motion, by, aimed.sockets), room) && !twoInOne(holding, motion, by, aimed.sockets),
    ways: { at: ways.findIndex((way) => way.plugs.includes(best.plug)), plugs: ways.map((way) => way.best.plug) },
    ...(pushes ? { depths: { at: deeper, of: places.length } } : {}),
    ...(ball ? { leans: { at: lean, of: LEANS, side: aside } } : {}),
  };
}
