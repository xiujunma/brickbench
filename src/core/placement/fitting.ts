/**
 * How a payload sits where it plugs in (see connect.ts): which of its
 * connections are plugged into the target's, whether those have room
 * there, whether it is in the build area, and how far it is in the
 * target's way. A group is judged by its parts near the target, which are
 * all that can be plugged into it or in its way, and by any that leave the
 * build area.
 */
import { GRID_LIMIT, MAX_LAYER, PLATE_HEIGHT } from '../grid';
import { along, brickConnectors, dot, engaged, FINGERED, hasRoom, mates, onOneLine, placeConnector, stretchOn, type Stretch, type WorldConnector } from '../model/connections';
import { brickCellBox, brickOrigin, brickTurn } from '../model/geometry';
import type { Brick } from '../model/types';
import { rotateBy } from '../orientation';
import { isOutOfBounds } from '../model/spatial';
import type { Connector, PartLookup } from '../parts/types';
import { endsOf, isGroup, movedSpan, placedPart, placeOf, spanInFrame, spanOf, touching, unionOf, type Holding, type Motion, type Span } from './holding';
import type { PayloadBrick } from './payload';
import { length, minus, shapeOf } from './seating';

/** The stretches of one of the target's connections that parts already plugged into it take. */
export type TakenOf = (socket: WorldConnector) => readonly Stretch[];

export const NOTHING_TAKEN: TakenOf = () => [];

/**
 * What takes room in the target's connections where the payload plugs in:
 * what is plugged into them already (`taken`), and whether the payload's
 * own parts take room there from each other (`own`).
 */
export interface Room {
  readonly taken: TakenOf;
  readonly own: boolean;
}

/** Room set aside, where the payload has nowhere else to go: it goes where it would, and has no room there (see attachToConnector). */
export const ROOM_ASIDE: Room = { taken: NOTHING_TAKEN, own: false };

/**
 * A connection of the payload, placed, with those of the target's it is
 * plugged into (more than one, where LDraw draws a long pin or an axle in
 * pieces, end to end, and a hole reaches over two of them), and which of
 * the payload's parts it is of.
 */
export type Seat = readonly [placed: WorldConnector, into: readonly [WorldConnector, ...WorldConnector[]], part: number];

type Box = ReturnType<typeof brickCellBox>;

/** A cell box (x and z in studs, y in plates) in world units. */
export function spanOfBox(box: Box): Span {
  return { min: { x: box.x0, y: box.y0 * PLATE_HEIGHT, z: box.z0 }, max: { x: box.x1, y: box.y1 * PLATE_HEIGHT, z: box.z1 } };
}

/**
 * The box a brick takes, in world units: its cells, its shape where that
 * reaches past them, and its connections (`connectors`, in the world, where
 * the caller has them already) where they stick out of both.
 */
export function spanOfBrick(brick: Brick, lookup: PartLookup, connectors: readonly WorldConnector[] = brickConnectors(brick, lookup)): Span {
  const cells = spanOfBox(brickCellBox(brick, lookup));
  const part = lookup(brick.partId);
  if (!part) return cells;
  const [origin, turn] = [brickOrigin(brick, lookup), brickTurn(brick)];
  const corners = shapeOf(part).map((corner) => along(origin, rotateBy(turn, corner), 1));
  return unionOf(cells, spanOf([...corners, ...endsOf(connectors)]));
}

/**
 * The payload's parts near the target, `target` the box it takes (see
 * spanOfBrick), once moved by `motion`: those alone can be plugged into it
 * or be in its way. The one it plugs in by, and those whose boxes come
 * near the target's, seen from the payload's frame: the target's box is
 * turned back once, not each part's turned to meet it. A part on its own
 * is the one.
 */
export function nearParts(holding: Holding, motion: Motion, target: Span): number[] {
  if (!isGroup(holding)) return [0];
  const reach = spanInFrame(holding, motion, target);
  return holding.parts.flatMap((held, index) => (index === motion.anchor || touching(held.span, reach) ? [index] : []));
}

/** The connections of the payload's parts in `near` that are plugged into the target's, `sockets`, the payload moved by `motion`. */
export function seatsOf(holding: Holding, motion: Motion, near: readonly number[], sockets: readonly WorldConnector[]): Seat[] {
  return near.flatMap((index) => {
    const { origin, turn } = placeOf(holding, motion, index);
    return (holding.parts[index]?.plugs ?? []).flatMap((plug): Seat[] => {
      const placed = placeConnector(plug, origin, turn);
      const [first, ...rest] = sockets.filter((other) => engaged(placed, other));
      return first ? [[placed, [first, ...rest], index]] : [];
    });
  });
}

/**
 * Whether each of those has room in every connection it is in, besides
 * what is plugged in there already and, unless `room` sets them aside,
 * what the payload's other parts put there.
 */
export function haveRoom(seated: readonly Seat[], room: Room): boolean {
  const othersIn = (socket: WorldConnector, part: number): Stretch[] =>
    room.own ? seated.flatMap(([placed, into, other]) => (other !== part && into.includes(socket) ? [stretchOn(socket, placed)] : [])) : [];
  return seated.every(([placed, into, part]) => into.every((socket) => hasRoom(socket, stretchOn(socket, placed), [...room.taken(socket), ...othersIn(socket, part)])));
}

/** Whether those plugged into the target's hinges lie on one line: fingers hold a part to one side of them, so two hinges on different lines would lay it through the target. */
export function onOneHinge(seated: readonly Seat[]): boolean {
  const [hinge, ...hinges] = seated.map(([, [into]]) => into).filter((other) => FINGERED.includes(other.kind));
  return !hinge || hinges.every((other) => onOneLine(hinge, other));
}

/** Allow a tenth of an LDraw unit for rounding when two adjoining connections meet at their edges. */
const EDGE_SLACK = 0.005;

/**
 * A canopy can span two neighbouring hinge bricks. Count both seats when judging the fits at either base.
 * A base turned half round holds a top on the same line (see engaged), so it counts whichever way it faces.
 */
export function adjacentBases(base: WorldConnector, around: readonly WorldConnector[]): WorldConnector[] {
  return around.filter((c) =>
    c.kind === 'hingebase' && onOneLine(base, c) &&
    Math.abs(length(minus(c.at, base.at)) - (base.length + c.length) / 2) < EDGE_SLACK,
  );
}

/** The magazine can go four ways onto the shooter's axle hole. Prefer the one where the next two balls touch. */
export function feedsShooter(holding: Holding, motion: Motion, near: readonly number[], places: readonly WorldConnector[]): boolean {
  return near.some((index) => {
    const { origin, turn } = placeOf(holding, motion, index);
    return holding.parts[index]?.plugs.some((plug) => {
      if (plug.kind !== 'socket16') return false;
      const { at } = placeConnector(plug, origin, turn);
      return places.some((other) => Math.abs(length(minus(at, other.at)) - other.length) < EDGE_SLACK);
    });
  });
}

/** How far an axle must reach into a hole to be in it, telling whether a hole has two of a part's axles, in studs: a hair, clear of the lattice parts are drawn on and of rounding. */
const INTO = 0.005;

/**
 * Whether a hole of the target, `sockets`, has two axles of one of the
 * payload's parts in `near` in it, the payload moved by `motion`. Pieces of
 * one part's axle that lie on one line are what its part holds them by
 * apart, a stop or a ring, which goes into no hole (the library build
 * joins pieces a notch apart into one: scripts/ldraw).
 */
export function twoInOne(holding: Holding, motion: Motion, near: readonly number[], sockets: readonly WorldConnector[]): boolean {
  return near.some((index) => {
    const { origin, turn } = placeOf(holding, motion, index);
    const plugs: readonly Connector[] = holding.parts[index]?.plugs ?? [];
    const axles = plugs.filter((plug) => plug.kind === 'axle').map((plug) => placeConnector(plug, origin, turn));
    return axles.length > 1 && sockets.some((hole) => mates('axle', hole.kind) && axles.filter((axle) => onOneLine(hole, axle) && reachIn(hole, axle) > INTO).length > 1);
  });
}

/** How far an axle on a hole's line reaches into it. */
function reachIn(hole: WorldConnector, axle: WorldConnector): number {
  const s = dot(minus(axle.at, hole.at), hole.axis);
  return Math.min(hole.length / 2, s + axle.length / 2) - Math.max(-hole.length / 2, s - axle.length / 2);
}

/** Whether a box lies in the build area, above the ground: then so does whatever is in it. */
function inBounds(span: Span): boolean {
  return span.min.y >= 0 && span.max.y <= MAX_LAYER * PLATE_HEIGHT && span.min.x >= -GRID_LIMIT && span.min.z >= -GRID_LIMIT && span.max.x <= GRID_LIMIT && span.max.z <= GRID_LIMIT;
}

/**
 * Whether the payload, moved by `motion`, leaves the build area or goes
 * into the ground: one of `placed`, its parts in `near` placed, does, or
 * another part whose box once moved does not lie safely inside it.
 */
export function isOutside(holding: Holding, motion: Motion, near: readonly number[], placed: readonly PayloadBrick[], lookup: PartLookup): boolean {
  if (placed.some((brick) => isOutOfBounds(brick, lookup))) return true;
  // all of it well inside, as it mostly is: no part need be looked at
  if (inBounds(movedSpan(holding, motion, holding.span))) return false;
  const known = new Set(near);
  return holding.parts.some((held, index) => !known.has(index) && !inBounds(movedSpan(holding, motion, held.span)) && isOutOfBounds(placedPart(holding, motion, index, lookup), lookup));
}

function overlap(a: Box, b: Box): number {
  const span = (lo0: number, hi0: number, lo1: number, hi1: number): number => Math.max(0, Math.min(hi0, hi1) - Math.max(lo0, lo1));
  return span(a.x0, a.x1, b.x0, b.x1) * span(a.y0, a.y1, b.y0, b.y1) * span(a.z0, a.z1, b.z0, b.z1);
}

/** How far `placed` are in the target's way: how much of the target's box their boxes take. */
export function inTheWayOf(placed: readonly PayloadBrick[], target: Box, lookup: PartLookup): number {
  return placed.reduce((sum, brick) => sum + overlap(brickCellBox(brick, lookup), target), 0);
}
