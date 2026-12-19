/**
 * Where a connection of the part being built goes on the one under the
 * cursor (see connect.ts): which of the target's connections are in reach,
 * which ways round a part's connection can go into one, how far along an
 * axle or into a hole it goes, and what a part's shape says about how it
 * goes on, being little more than a bar or a hole, or reaching past one's
 * end.
 */
import { PLATE_HEIGHT, type Vec3 } from '../grid';
import { along, dot, FINGERED, hasRoom, isBallJoint, isRound, mates, playOf, type Stretch, type WorldConnector } from '../model/connections';
import { rotateBy, turnAbout, type Turn } from '../orientation';
import type { Connector, PartDef } from '../parts/types';
import type { Hit } from './ray';

/**
 * How near a hole's mouth the cursor must be to plug into it, how near a
 * pin, an axle or a hinge's fingers, and how near a joint that lies deeper
 * inside the box its part is picked by (a minifigure's, a hinge brick's, a
 * turntable's), in studs.
 */
const MOUTH_REACH = 0.45;
const REACH = 0.6;
const JOINT_REACH = 1;
/** Parts slide along an axle in half studs, and an axle further into a hole. */
const SLIDE_STEP = 0.5;
/** ... and as many of those from where the cursor asks, to stand clear of what is on the axle already. */
const SLIDE_REACH = 2;
/**
 * How much of a pin a hole must go onto, and of a hole an axle or a bar
 * into, to hold, in studs: this, or all of the shorter of the two. It is
 * as far as an axle goes into a hole by itself, which leaves the rest of
 * an axle joiner for another axle.
 */
const GRIP = 1;
/** Places an axle can go to in a hole that lie nearer each other than the play a connection has are one: a far face a whisker past a half stud. */
const SAME_PLACE = playOf(SLIDE_STEP);

export const IDENTITY: Turn = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function minus(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function length(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function unit(v: Vec3): Vec3 {
  const size = length(v);
  return { x: v.x / size, y: v.y / size, z: v.z / size };
}

function isHole(connector: WorldConnector): boolean {
  return connector.kind === 'pinhole' || connector.kind === 'axlehole' || connector.kind === 'barhole' || connector.kind === 'rodhole';
}

/** How near the cursor must be to a connection to plug into it (see MOUTH_REACH). */
export function reachOf(socket: WorldConnector): number {
  if (isHole(socket)) return MOUTH_REACH;
  // Aim at the wall of the magazine. Its hollow middle is more than a stud from either outer face.
  if (socket.kind === 'socket16') return socket.length / 2 + REACH;
  return isRound(socket.kind) || FINGERED.includes(socket.kind) || socket.kind === 'clip' ? REACH : JOINT_REACH;
}

/**
 * Which end of a hole a part goes in at, +1 the end its axis points to: an
 * open stud's top, the only end it is open at; for a hole through a part,
 * the one nearer the cursor.
 */
export function mouthOf(socket: WorldConnector, point: Vec3): 1 | -1 {
  if (socket.kind === 'barhole' || socket.kind === 'rodhole') return 1;
  return dot(minus(point, socket.at), socket.axis) < 0 ? -1 : 1;
}

/** How far the cursor is from a connection it could plug into: from a hole's mouth, or from anywhere along a pin, axle or hinge. */
export function reachTo(socket: WorldConnector, point: Vec3): number {
  const s = dot(minus(point, socket.at), socket.axis);
  const half = socket.length / 2;
  const nearest = along(socket.at, socket.axis, isHole(socket) ? mouthOf(socket, point) * half : Math.min(Math.max(s, -half), half));
  return length(minus(point, nearest));
}

/** A unit axis square to `v`: the upright one, or X's square part when `v` is upright itself. */
export function squareTo(v: Vec3): Vec3 {
  const upright = minus({ x: 0, y: 1, z: 0 }, { x: v.x * v.y, y: v.y * v.y, z: v.z * v.y });
  return length(upright) > 1e-6 ? unit(upright) : unit(minus({ x: 1, y: 0, z: 0 }, { x: v.x * v.x, y: v.y * v.x, z: v.z * v.x }));
}

/** The rotation that takes one unit vector to another the shortest way; end over end about an axis square to them (the upright one, if it can), when they are opposite. */
export function turnTaking(from: Vec3, to: Vec3): Turn {
  const c = dot(from, to);
  if (c > 1 - 1e-12) return IDENTITY;
  if (c < -1 + 1e-12) return turnAbout(squareTo(from), Math.PI);
  const axis = unit({ x: from.y * to.z - from.z * to.y, y: from.z * to.x - from.x * to.z, z: from.x * to.y - from.y * to.x });
  return turnAbout(axis, Math.acos(c));
}

/**
 * How far a part may reach from its bar's line and still be a bar to stand
 * in an open stud, in studs: a sword's crossguard or a claw's clip reaches
 * about half a stud; and from its hole's line and be little more than the
 * hole, as an axle joiner or a bush is, which may hang off an axle's end.
 */
const SLIM_REACH = 0.8;
/** A bar's end is free when the part reaches no further past it than this, in studs: an LDraw unit or so of rounding. */
const FREE_END = 0.06;

/**
 * The corners of the shape a part's reach is judged by, in the frame its
 * connections are in; or of the shape parts held together make, in theirs
 * (see holding.ts).
 */
export type Shape = readonly Vec3[];

/** A part's shape, in its own frame: what it really fills, when the index says; its whole cells otherwise. */
export function shapeOf(part: PartDef): Shape {
  const { min, max } = part.extent ?? { min: { x: -part.w / 2, y: 0, z: -part.d / 2 }, max: { x: part.w / 2, y: part.h * PLATE_HEIGHT, z: part.d / 2 } };
  return [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => ({ x, y, z }))));
}

/** Whether a part is little more than its bar, or its hole: its shape stays within SLIM_REACH of the connection's line. */
function isSlimAbout(bar: Connector, shape: Shape): boolean {
  return shape.every((corner) => {
    const off = minus(corner, bar.at);
    const s = dot(off, bar.axis);
    return length(minus(off, { x: bar.axis.x * s, y: bar.axis.y * s, z: bar.axis.z * s })) <= SLIM_REACH;
  });
}

/**
 * The ends of a part's bar that go into a rod hole, each as the way the
 * bar's own axis then points: +1 out of the hole (its near end went in), -1
 * into it (its far end did). An end goes in when it is free, the part
 * reaching no further that way, so the rest of the part stands out of the
 * hole. In an open stud a bar that stands upright goes in by its bottom
 * only, so an antenna stacks on its base rather than standing on its head.
 */
function barEnds(bar: Connector, shape: Shape, stud: boolean): (1 | -1)[] {
  if (stud && !isSlimAbout(bar, shape)) return [];
  const upright = stud && Math.abs(bar.axis.y) > 0.999;
  // the far end (where the axis points) is the top of an upright bar whose axis points up, the near end of one whose axis points down
  const isTop = (way: 1 | -1): boolean => upright && way * bar.axis.y > 0;
  const goesIn = (way: 1 | -1): boolean => isFreeEnd(bar, shape, way) && !isTop(way);
  return [...(goesIn(-1) ? [1 as const] : []), ...(goesIn(1) ? [-1 as const] : [])];
}

/** Which way a blind rod hole goes onto a bar. Its mouth faces back along the bar from the nearer free end. */
export function rodHoleWay(bar: Connector, shape: Shape, side: 1 | -1): 1 | -1 | undefined {
  const ends = barEnds(bar, shape, false);
  return ends.length === 2 ? (side === 1 ? -1 : 1) : ends[0];
}

/** Whether a bar's end is free: its far end (`way` 1, where its axis points) or its near one, the part reaching no further that way than the bar does. */
function isFreeEnd(bar: Connector, shape: Shape, way: 1 | -1): boolean {
  // corner by corner, not by spreading them into Math.max: parts held together may have thousands
  return shape.every((corner) => way * dot(minus(corner, bar.at), bar.axis) <= bar.length / 2 + FREE_END);
}

/**
 * How far past an end of a bar or an axle (`way` 1 the end its axis points
 * to) a part on it may hang off it, in studs: as far as the library found
 * its own part leaves room past it; or, where it says nothing of that, as
 * far as a part likes past an end the part (of `shape`) reaches no further
 * past, and not at all past another.
 */
function roomPast(rod: Connector, shape: Shape, way: 1 | -1): number {
  return rod.overhang?.[way > 0 ? 1 : 0] ?? (isFreeEnd(rod, shape, way) ? Infinity : 0);
}

/** Whether a bar sticks out of its part, an end of it free: a droid's shoulder, where its neck and the bar of its hips lie between the rest of it. */
export function sticksOut(bar: Connector, shape: Shape): boolean {
  return isFreeEnd(bar, shape, 1) || isFreeEnd(bar, shape, -1);
}

/**
 * Whether building a part plugs this connection of it into a socket. An
 * open stud is somewhere to put a bar, not a way onto one, and studs are
 * where parts stack: so a part's own open stud never plugs it in, and only
 * a part that is little more than a bar, by a free end of it, stands in
 * one. Parts held together go in by such a bar of one of them, the rest
 * with it: a hand holding a sword, by the sword. A plate with a handle
 * stacks on the stud instead.
 */
export function plugsInto(plug: Connector, socket: WorldConnector, shape: Shape): boolean {
  if (!mates(plug.kind, socket.kind) || plug.kind === 'barhole') return false;
  if (socket.kind === 'barhole' || socket.kind === 'rodhole') return barEnds(plug, shape, socket.kind === 'barhole').length > 0;
  return true;
}

/** How much of a pin a hole must go onto, or of a hole an axle into, to hold (GRIP): a stud, or all of the shorter of the two. */
function gripOf(plug: Connector, socket: WorldConnector): number {
  return Math.min(GRIP, plug.length, socket.length);
}

/**
 * How far a part can go into a hole from its mouth at `side` (see mouthOf):
 * to its far face, or as far as what is already in it; as where that is,
 * from the hole's middle towards the mouth.
 */
function stopIn(socket: WorldConnector, side: 1 | -1, taken: readonly Stretch[]): number {
  const half = socket.length / 2;
  return Math.min(taken.reduce((far, stretch) => Math.max(far, side > 0 ? stretch.to : -stretch.from), -half), half);
}

/**
 * How far a part may hang off each end of an axle or a bar it goes onto, in
 * studs: off the end its axis points from, then off the end it points to.
 * Off an end only as far as the axle's or the bar's own part leaves room
 * past it (roomPast): not past a stop, a motor's housing or a handle's
 * post. On an axle, a part that is little more than its hole, an axle
 * joiner or a bush, as far as leaves a stud of the hole on the axle, so
 * another axle can go into the rest; on either, another part, a wheel or a
 * clip, only as far as it must, being longer than the stretch it goes on.
 * `shape` is the part's, in the frame `plug` is in; `own` is the axle or
 * the bar as its own part has it, of shape `owner`. Off nothing else.
 */
export function offEnds(plug: Connector, shape: Shape, socket: WorldConnector, own: Connector | undefined, owner: Shape | undefined): readonly [number, number] {
  if ((socket.kind !== 'axle' && socket.kind !== 'bar') || own === undefined || owner === undefined) return [0, 0];
  const over = socket.kind === 'axle' && isSlimAbout(plug, shape) ? plug.length - gripOf(plug, socket) : Math.max(plug.length - socket.length, 0);
  return [Math.min(over, roomPast(own, owner, -1)), Math.min(over, roomPast(own, owner, 1))];
}

/**
 * How far along a clip, from its middle, the middle of a bar shorter than
 * it goes, in studs along the clip's axis, the bar pointing `pointing`
 * along it: so the clip hangs off the bar's ends only as far as the bar's
 * part leaves room past them (roomPast), as evenly as that lets it, and
 * against what holds the bar where it must. 0 for a bar as long as the clip
 * or longer; null where its part leaves the clip too little room past its
 * ends, by more than the play a connection has. `shape` is the bar's
 * part's, in the frame `bar` is in.
 */
export function barInClip(bar: Connector, shape: Shape, pointing: 1 | -1, clip: WorldConnector): number | null {
  const over = clip.length - bar.length;
  if (over <= 0) return 0;
  const [near, far] = [roomPast(bar, shape, -1), roomPast(bar, shape, 1)];
  if (near + far < over - playOf(clip.length)) return null;
  // how far the clip hangs off the bar's near end, where its axis points from: half of all it does where it has room, the rest off its far end;
  // short of room by no more than the play, as far over the room past either end
  const before = near + far >= over ? Math.min(Math.max(over / 2, over - far), near) : (over - far + near) / 2;
  return (pointing * (2 * before - over)) / 2;
}

/** Whether a plug goes into a socket as D can push it: an axle into an axle hole or a pin hole. */
export function pushesIn(plug: Connector, socket: WorldConnector): boolean {
  return plug.kind === 'axle' && (socket.kind === 'axlehole' || socket.kind === 'pinhole');
}

/**
 * Where the middle of an axle, or of a bar, goes in a hole from its mouth
 * at `side` (see mouthOf): a stud in, or all of itself where it is
 * shorter, so another axle can come in at the other end; or, `through`, as
 * far as it goes, as a bar does down an open stud and an axle that came
 * through the hole from its far side (see inByFreeEnd); and no further
 * than the hole's far face or what is already in it, the rest towards the
 * cursor. Null where too little of the hole is left for it to hold by.
 */
export function seatIn(plug: Connector, socket: WorldConnector, side: 1 | -1, taken: readonly Stretch[], through: boolean): Vec3 | null {
  const half = socket.length / 2;
  const grip = gripOf(plug, socket);
  const stop = stopIn(socket, side, taken);
  const room = half - stop;
  if (room < grip - playOf(grip)) return null;
  // A short bar can only go in until its support meets the mouth of a blind hole.
  const depth = through ? room : Math.min(grip, room);
  // where its end in the hole is, from the hole's middle: as far as it goes reckoned as ever, so that no part's place moves by a rounding
  const end = depth === room ? stop : half - depth;
  return along(along(socket.at, socket.axis, side * end), socket.axis, side * (plug.length / 2));
}

/**
 * Whether an axle, its part (of `shape`, in the frame `plug` is in) turned
 * from that frame by `turn`, goes into a hole from its mouth at `side` by a
 * free end of it, one its part reaches no further past (see isFreeEnd).
 * Turned the other way, the rest of its part would be in the hole: so it
 * has come through the hole from its far side, and goes as far as it goes,
 * its part beyond the far face.
 */
export function inByFreeEnd(plug: Connector, shape: Shape, turn: Turn, socket: WorldConnector, side: 1 | -1): boolean {
  // the end of the axle that points into the hole, away from its mouth: 1 the end its own axis points to
  const inwards = side * dot(rotateBy(turn, plug.axis), socket.axis) < 0 ? 1 : -1;
  return isFreeEnd(plug, shape, inwards);
}

/**
 * Where a plug's middle goes on a socket, clear of the stretches of it that
 * parts already plugged into it take (`taken`); null when what is left of
 * the socket has no room for the plug. `way` is the way the plug points
 * along the socket with its part standing as the socket's does: the side of
 * a minifigure's hips its leg belongs on (see endsFor). `off` is how far
 * the plug may hang off each end of an axle (see offEnds).
 */
export function placeOn(plug: Connector, socket: WorldConnector, hit: Hit, taken: readonly Stretch[], way: 1 | -1, off: readonly [number, number]): Vec3 | null {
  const half = socket.length / 2;
  const reach = plug.length / 2;
  /** The point `far` along the socket from where `from` along it is: from its middle, along its axis. */
  const at = (from: number, far: number): Vec3 => along(along(socket.at, socket.axis, from), socket.axis, far);
  const clear = (middle: number): boolean => hasRoom(socket, { from: middle - reach, to: middle + reach, way }, taken);
  const grip = gripOf(plug, socket);
  const enough = grip - playOf(grip);
  if (isHole(socket)) {
    // the end of the hole the part goes in at: +1 the end its axis points to
    const side = mouthOf(socket, hit.point);
    if (plug.kind === 'pin') {
      // in at the mouth under the cursor, as far as it goes: to its collar
      return clear(side * (half - reach)) ? at(side * half, -side * reach) : null;
    }
    // A bar goes as far as its support lets it. An axle starts a stud in, by a free end.
    return seatIn(plug, socket, side, taken, socket.kind === 'barhole');
  }
  if (socket.kind === 'pin') {
    // onto the pin from its base, or against what is already on it, where the hole has room
    let from = -half;
    for (const stretch of [...taken].sort((a, b) => a.from - b.from)) {
      if (stretch.from - from >= plug.length - playOf(plug.length)) break;
      from = Math.max(from, stretch.to);
    }
    return half - from >= enough ? at(from, reach) : null;
  }
  if (plug.kind === 'rodhole') {
    // The bar stops at the blind end, or its part meets the mouth first on a shorter bar.
    const middle = -way * Math.abs(half - reach);
    return clear(middle) ? along(socket.at, socket.axis, middle) : null;
  }
  if (socket.kind === 'axle' || socket.kind === 'bar') {
    // along the axle or bar to where the cursor is, in half studs from its end, and off its ends as far as `off` lets it; clear of what is on it, at the
    // nearest such place. A plug longer than the axle than it may hang off its ends goes on only by the play a connection has, as far off each.
    const [before, beyond] = off;
    const low = -half + reach - before;
    const high = half - reach + beyond;
    if (low > high) return low - high <= playOf(plug.length) && clear((low + high) / 2) ? along(socket.at, socket.axis, (low + high) / 2) : null;
    const asked = Math.min(Math.max(dot(minus(hit.point, socket.at), socket.axis), low), high);
    // the k-th place, k half studs on from the one with the plug's near end at the axle's (reckoned as ever, so that no place moves by a rounding)
    const middleAt = (k: number): number => Math.min(Math.max(k * SLIDE_STEP - half + reach, low), high);
    const first = before > 0 ? -Math.ceil(before / SLIDE_STEP) : 0;
    const last = Math.ceil((2 * (half - reach) + beyond) / SLIDE_STEP);
    const step = Math.min(Math.max(Math.round((asked - reach + half) / SLIDE_STEP), first), last);
    for (let away = 0; away <= SLIDE_REACH; away++) {
      for (const k of away === 0 ? [step] : [step + away, step - away]) {
        if (k >= first && k <= last && clear(middleAt(k))) return along(socket.at, socket.axis, middleAt(k));
      }
    }
    return null;
  }
  // a hinge's finger in its fork, a bar in a clip, a minifigure's joint, or a ball in its socket: middle to middle
  return clear(0) ? socket.at : null;
}

/**
 * The places an axle can go to in a hole (D), as how much further in than
 * placeOn puts it each lies, in studs: half a stud on from each other, as
 * far as the hole's far face or what is already in it, and no further than
 * the axle's own end, so its part stays out of the hole. Null for anything
 * else: a pin goes into a hole as far as its collar, a bar down an open
 * stud as far as it goes, a part onto a pin or an axle where it does.
 */
export function furtherIn(plug: Connector, socket: WorldConnector, hit: Hit, taken: readonly Stretch[]): number[] | null {
  if (plug.kind !== 'axle' || (socket.kind !== 'axlehole' && socket.kind !== 'pinhole')) return null;
  const room = socket.length / 2 - stopIn(socket, mouthOf(socket, hit.point), taken);
  const further = Math.min(room, plug.length) - Math.min(gripOf(plug, socket), room);
  const places = [0];
  for (let by = SLIDE_STEP; by < further - SAME_PLACE; by += SLIDE_STEP) places.push(by);
  return further > SAME_PLACE ? [...places, further] : places;
}

/**
 * The ways a plug can point along a socket: a pin's tip into the hole, away
 * from the cursor; a bar down an open stud, by an end that goes in
 * (barEnds); a leg along a minifigure's hips the way it does on a figure
 * standing as one (`asTarget`), on its own side of them, where T can still
 * turn it over to the other; a ball's stem out of its socket's mouth, and
 * a socket's mouth onto a ball from its stem's side; anything else, either
 * way.
 */
export function endsFor(plug: Connector, socket: WorldConnector, hit: Hit, shape: Shape, asTarget: 1 | -1): Vec3[] {
  const flip = (v: Vec3): Vec3 => ({ x: -v.x, y: -v.y, z: -v.z });
  if (isBallJoint(socket.kind)) return [socket.axis];
  if (plug.kind === 'pin' && isHole(socket)) return [mouthOf(socket, hit.point) < 0 ? socket.axis : flip(socket.axis)];
  // An open stud or rod hole points out of its mouth.
  if (socket.kind === 'barhole' || socket.kind === 'rodhole') return barEnds(plug, shape, socket.kind === 'barhole').map((way) => (way > 0 ? socket.axis : flip(socket.axis)));
  if (socket.kind === 'hip' || plug.kind === 'rodhole') return [asTarget > 0 ? socket.axis : flip(socket.axis)];
  return [socket.axis, flip(socket.axis)];
}
