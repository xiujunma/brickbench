import { describe, expect, it } from 'bun:test';
import type { Vec3 } from '../grid';
import { brickConnectors, engaged, holdOf } from '../model/connections';
import { connectorLookup as lookup } from '../model/connectorTestParts';
import { makeBrick } from '../model/testUtils';
import type { Brick } from '../model/types';
import { attachToConnector, nextLean, type ConnectTurn } from './connect';
import { ask, box, hit, plug, UP } from './connectTesting';
import { payloadFromPart } from './payload';

/** Whether one brick is plugged into the other by some pair of their connections. */
function pluggedInto(a: Brick, b: Brick): boolean {
  return brickConnectors(a, lookup).some((mine) => brickConnectors(b, lookup).some((theirs) => engaged(mine, theirs)));
}

/** The way a brick's first connection points in the world, to 0.001: a ball's stem, from its middle. */
function pointing(brick: Brick | null): string {
  const [first] = brick ? brickConnectors(brick, lookup) : [];
  if (!first) return 'none';
  return [first.axis.x, first.axis.y, first.axis.z].map((v) => Math.round(v * 1000) / 1000 + 0).join(' ');
}

/** A brick's turn, to the nearest whole: its first row, then its middle (how upright it is). */
function turned(brick: Brick | null): string {
  const m = brick?.m;
  if (!m) return 'none';
  return [m[0], m[1], m[2], m[4]].map((v) => Math.round(v ?? 0) + 0).join(' ');
}

const LEAN = Math.PI / 12;
const leaned = (lean: number, spin = 0, side = 0): ConnectTurn => ({ spin, flipped: false, ...(lean ? { lean } : {}), ...(side ? { side } : {}) });
const round = (v: number): number => Math.round(v * 1000) / 1000 + 0;

// the socket plate's socket, at its +X end, opens to +X: its middle 0.4 studs past the plate's end, 0.2 studs up, along the plate's middle
const SOCKET: Vec3 = { x: 2.4, y: 0.4, z: 0.5 };
const sockets = makeBrick({ id: 'sockets', partId: 'socket-plate' });

describe('ball joints', () => {
  it('lines up the magazine with the shooter whichever way it faces and loads one sphere in each place', () => {
    for (const r of [0, 1, 2, 3] as const) {
      const base = makeBrick({ id: 'shooter', partId: 'shooter', r });
      const [hole, seat] = brickConnectors(base, lookup);
      if (!hole || !seat) throw new Error('missing hole or seat');
      const magazine = plug(base, 'magazine', { ...hole.at, y: 3 }, UP);
      if (!magazine) throw new Error('missing magazine');
      const [, next] = brickConnectors(magazine, lookup);
      if (!next) throw new Error('missing seat');
      expect(next.at.x).toBeCloseTo(seat.at.x);
      expect(next.at.z).toBeCloseTo(seat.at.z);
      expect(next.at.y).toBeCloseTo(seat.at.y + seat.length);
      // The wall of the magazine is more than a stud from the ball's centre.
      const wall = { ...next.at, x: next.at.x + 1.2 };
      const loaded = plug(magazine, 'sphere', wall, UP, leaned(0), 'loaded');
      if (!loaded) throw new Error('missing sphere');
      expect(pluggedInto(loaded, magazine)).toBe(true);
      expect(plug(magazine, 'sphere', wall, UP, leaned(0), 'extra', [loaded])).toBeNull();
      expect(plug(base, 'sphere', seat.at, UP, leaned(0), 'bottom', [magazine, loaded])).not.toBeNull();
    }
  });

  it('snaps a towball into its socket middle to middle, its stem straight out of the mouth, the plates flat and in line', () => {
    const ball = plug(sockets, 'ball-plate', SOCKET, UP);
    expect(ball && box(ball)).toEqual({ x: [2.8, 4.8], y: [0, 0.4], z: [0, 1] });
    expect(turned(ball)).toBe('-1 0 0 1');
    expect(pointing(ball)).toBe('1 0 0');
    expect(ball && pluggedInto(ball, sockets)).toBe(true);
    // it says how far it leans, of how far T can lean it
    const attached = attachToConnector(hit(SOCKET, UP, sockets.id), sockets, payloadFromPart(lookup('ball-plate')!, 4, 0), { spin: 0, flipped: false }, lookup, [sockets]);
    expect(attached?.leans).toEqual({ at: 0, of: 4, side: 0 });
  });

  it('puts a socket onto a towball the same way, and says nothing of leaning where no ball joint is', () => {
    const balls = makeBrick({ id: 'balls', partId: 'ball-plate' });
    const socket = plug(balls, 'socket-plate', SOCKET, UP);
    expect(socket && box(socket)).toEqual({ x: [2.8, 4.8], y: [0, 0.4], z: [0, 1] });
    expect(turned(socket)).toBe('-1 0 0 1');
    expect(socket && pluggedInto(socket, balls)).toBe(true);
    const beam = makeBrick({ id: 'beam', partId: 'beam' });
    const pinned = attachToConnector(hit({ x: 0.5, y: 1, z: 1.5 }, UP, beam.id), beam, payloadFromPart(lookup('pin')!, 4, 0), { spin: 0, flipped: false, lean: 2 }, lookup, [beam]);
    expect(pinned).not.toBeNull();
    expect(pinned?.leans).toBeUndefined();
  });

  it('leans what goes on up from straight, 15° for each step of T, as far as 45°, about the ball, still in its socket', () => {
    for (const step of [1, 2, 3]) {
      const ball = plug(sockets, 'ball-plate', SOCKET, UP, leaned(step));
      expect(pointing(ball)).toBe(`${round(Math.cos(step * LEAN))} ${round(Math.sin(step * LEAN))} 0`);
      expect(ball?.m?.[4]).toBeCloseTo(Math.cos(step * LEAN), 9);
      expect(ball && pluggedInto(ball, sockets)).toBe(true);
    }
    // no further than the last
    expect(pointing(plug(sockets, 'ball-plate', SOCKET, UP, leaned(7)))).toBe(pointing(plug(sockets, 'ball-plate', SOCKET, UP, leaned(3))));
    // a socket put onto a ball leans up from it too: its far end rises
    const balls = makeBrick({ id: 'balls', partId: 'ball-plate' });
    const socket = plug(balls, 'socket-plate', SOCKET, UP, leaned(1));
    expect(socket && box(socket).y[1]).toBeGreaterThan(0.9);
    expect(socket && pluggedInto(socket, balls)).toBe(true);
  });

  it('leans it toward its other side with Y, about the upright, and R turns that lean round the socket too', () => {
    // straight out, Y tips the far end to the side: the stem stays level and swings about the upright
    const aside = plug(sockets, 'ball-plate', SOCKET, UP, leaned(0, 0, 1));
    expect(pointing(aside)).toBe(`${round(Math.cos(LEAN))} 0 ${round(-Math.sin(LEAN))}`);
    expect(aside && pluggedInto(aside, sockets)).toBe(true);
    // as far as T leans, and no further than the last
    expect(pointing(plug(sockets, 'ball-plate', SOCKET, UP, leaned(0, 0, 3)))).toBe(`${round(Math.cos(3 * LEAN))} 0 ${round(-Math.sin(3 * LEAN))}`);
    expect(pointing(plug(sockets, 'ball-plate', SOCKET, UP, leaned(0, 0, 7)))).toBe(pointing(plug(sockets, 'ball-plate', SOCKET, UP, leaned(0, 0, 3))));
    // both at once: to the side about the upright, then up from there, still in the socket
    const both = plug(sockets, 'ball-plate', SOCKET, UP, leaned(1, 0, 1));
    expect(pointing(both)).toBe(`${round(Math.cos(LEAN) ** 2)} ${round(Math.cos(LEAN) * Math.sin(LEAN))} ${round(-Math.sin(LEAN))}`);
    expect(both && pluggedInto(both, sockets)).toBe(true);
    // a quarter turn takes the sideways lean round, up from the socket
    const turned = plug(sockets, 'ball-plate', SOCKET, UP, leaned(0, 1, 1));
    expect(pointing(turned)).toBe(`${round(Math.cos(LEAN))} ${round(Math.sin(LEAN))} 0`);
    const attached = attachToConnector(hit(SOCKET, UP, sockets.id), sockets, payloadFromPart(lookup('ball-plate')!, 4, 0), leaned(1, 0, 2), lookup, [sockets]);
    expect(attached?.leans).toEqual({ at: 1, of: 4, side: 2 });
  });

  it('leans it the other way, down and to its other side, as far, with no more than the last', () => {
    for (const step of [1, 2, 3]) {
      const down = plug(sockets, 'ball-plate', SOCKET, UP, leaned(-step));
      expect(pointing(down)).toBe(`${round(Math.cos(step * LEAN))} ${round(-Math.sin(step * LEAN))} 0`);
      expect(down && pluggedInto(down, sockets)).toBe(true);
      expect(pointing(plug(sockets, 'ball-plate', SOCKET, UP, leaned(0, 0, -step)))).toBe(`${round(Math.cos(step * LEAN))} 0 ${round(Math.sin(step * LEAN))}`);
    }
    expect(pointing(plug(sockets, 'ball-plate', SOCKET, UP, leaned(-7, 0, -7)))).toBe(pointing(plug(sockets, 'ball-plate', SOCKET, UP, leaned(-3, 0, -3))));
    const attached = attachToConnector(hit(SOCKET, UP, sockets.id), sockets, payloadFromPart(lookup('ball-plate')!, 4, 0), leaned(-2, 0, -1), lookup, [sockets]);
    expect(attached?.leans).toEqual({ at: -2, of: 4, side: -1 });
  });

  it('leans a socket put onto a ball to the side with Y, either way, about the ball', () => {
    const balls = makeBrick({ id: 'balls', partId: 'ball-plate' });
    // straight on, the socket's mouth looks back along the ball's stem
    expect(pointing(plug(balls, 'socket-plate', SOCKET, UP))).toBe('-1 0 0');
    for (const side of [1, -1]) {
      const socket = plug(balls, 'socket-plate', SOCKET, UP, leaned(0, 0, side));
      expect(pointing(socket)).toBe(`${round(-Math.cos(LEAN))} 0 ${round(side * Math.sin(LEAN))}`);
      expect(socket && pluggedInto(socket, balls)).toBe(true);
    }
  });

  it('leans a part in a socket open straight up toward X with T, and toward Z with Y', () => {
    // the socket plate stood on its end, a quarter turn about Z, its socket open upwards
    const standing = makeBrick({ id: 'standing', partId: 'socket-plate', r: 0, m: [0, -1, 0, 1, 0, 0, 0, 0, 1] });
    const [socket] = brickConnectors(standing, lookup);
    if (!socket) throw new Error('no socket');
    expect([socket.axis.x, socket.axis.y, socket.axis.z].map(round)).toEqual([0, 1, 0]);
    const [c, s] = [round(Math.cos(LEAN)), round(Math.sin(LEAN))];
    expect(pointing(plug(standing, 'ball-plate', socket.at, UP))).toBe('0 1 0');
    expect(pointing(plug(standing, 'ball-plate', socket.at, UP, leaned(1)))).toBe(`${s} ${c} 0`);
    expect(pointing(plug(standing, 'ball-plate', socket.at, UP, leaned(-1)))).toBe(`${-s} ${c} 0`);
    expect(pointing(plug(standing, 'ball-plate', socket.at, UP, leaned(0, 0, 1)))).toBe(`0 ${c} ${s}`);
  });

  it('turns it about the socket with R, leaning or not', () => {
    // a quarter turn rolls it onto its side about its stem
    const rolled = plug(sockets, 'ball-plate', SOCKET, UP, { spin: 1, flipped: false });
    expect(turned(rolled)).toBe('-1 0 0 0');
    expect(pointing(rolled)).toBe('1 0 0');
    // leaning, a quarter turn takes the lean round to the side
    const aside = plug(sockets, 'ball-plate', SOCKET, UP, leaned(1, 1));
    expect(pointing(aside)).toBe(`${round(Math.cos(LEAN))} 0 ${round(Math.sin(LEAN))}`);
    expect(aside && pluggedInto(aside, sockets)).toBe(true);
  });

  it('goes into no socket of another size, nor one that holds a ball already, and T does not turn a ball over', () => {
    const technic = makeBrick({ id: 'technic', partId: 'technic-socket' });
    expect(plug(technic, 'ball-plate', { x: 0.5, y: 1.2, z: 0.5 }, UP)).toBeNull();
    const first = plug(sockets, 'ball-plate', SOCKET, UP, undefined, 'first');
    expect(first).not.toBeNull();
    const second = first && ask(sockets, 'ball-plate', SOCKET, UP, { spin: 0, flipped: false }, 'second', [first]);
    expect(second?.free).toBe(false);
    // turned over, its stem would point into the socket: it goes on as it would without
    expect(pointing(plug(sockets, 'ball-plate', SOCKET, UP, { spin: 0, flipped: true }))).toBe('1 0 0');
  });

  it('holds a leaning ball by its middle, and R swings what hangs on it about the socket', () => {
    const ball = plug(sockets, 'ball-plate', SOCKET, UP, leaned(2));
    if (!ball) throw new Error('no ball');
    expect(holdOf([ball], [sockets, ball], lookup)).toEqual({ kind: 'joint', axis: { x: 1, y: 0, z: 0 }, pivot: { x: 2.4, y: 0.2, z: 0.5 } });
    // a ball whose middle is off the socket's is in no socket
    const [own] = brickConnectors(ball, lookup);
    const [socket] = brickConnectors(sockets, lookup);
    if (!own || !socket) throw new Error('no connections');
    expect(engaged(own, socket)).toBe(true);
    expect(engaged({ ...own, at: { ...own.at, y: own.at.y + 0.05 } }, socket)).toBe(false);
  });

  it('steps T a step one way, round from as far as it leans to straight, and Shift+T a step the other way', () => {
    expect(nextLean(0, 4, false)).toBe(1);
    expect(nextLean(3, 4, false)).toBe(0);
    expect(nextLean(-1, 4, false)).toBe(0);
    expect(nextLean(-3, 4, false)).toBe(-2);
    expect(nextLean(2, 4, true)).toBe(1);
    expect(nextLean(0, 4, true)).toBe(-1);
    expect(nextLean(-3, 4, true)).toBe(0);
  });
});
