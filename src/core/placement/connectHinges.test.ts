import { describe, expect, it } from 'bun:test';
import { brickConnectors, engaged } from '../model/connections';
import { connectorLookup as lookup } from '../model/connectorTestParts';
import { makeBrick } from '../model/testUtils';
import type { Brick } from '../model/types';
import { ask, box, plug, STILL, UP } from './connectTesting';

/** Whether one brick is plugged into the other by some pair of their connections. */
function pluggedInto(a: Brick, b: Brick): boolean {
  return brickConnectors(a, lookup).some((mine) => brickConnectors(b, lookup).some((theirs) => engaged(mine, theirs)));
}

/** A brick's turn, to the nearest whole: its first row, then its middle (how upright it is). */
function turned(brick: Brick | null): string {
  const m = brick?.m;
  if (!m) return 'none';
  return [m[0], m[1], m[2], m[4]].map((v) => Math.round(v ?? 0) + 0).join(' ');
}

describe('hinges that fit only their own other half', () => {
  it('fits the canopy to two adjacent bases, leaving an occupied neighbour clear', () => {
    const left = makeBrick({ id: 'left', partId: 'hinge-base' });
    const right = makeBrick({ id: 'right', partId: 'hinge-base', x: 2 });
    const here = { x: 3, y: 1.2, z: 0.5 };
    const across = plug(right, 'canopy', here, UP, STILL, 'across', [left]);
    expect(across?.x).toBe(-3);
    expect(across && pluggedInto(across, left)).toBe(true);
    const top = plug(left, 'hinge-top', { ...here, x: 1 }, UP, STILL, 'top');
    if (!top) throw new Error('missing top');
    const clear = plug(right, 'canopy', here, UP, STILL, 'clear', [left, top]);
    expect(clear?.x).toBe(-1);
    expect(clear && pluggedInto(clear, left)).toBe(false);
  });

  it('has no room for a canopy that T turns over into a neighbouring base that already holds a top', () => {
    // Three bases in a row, raised so the canopy can hang below them, and a top in the left one.
    const [left, middle, right] = [0, 2, 4].map((x, i) => makeBrick({ id: `base${i}`, partId: 'hinge-base', x, y: 12 }));
    if (!left || !middle || !right) throw new Error('missing bases');
    const here = { x: 3, y: 6, z: 0.5 };
    const top = plug(left, 'hinge-top', { ...here, x: 1 }, UP, STILL, 'top');
    if (!top) throw new Error('missing top');
    const over = { spin: 0, flipped: true };
    // Turned over about the middle base, the canopy's other hinge top comes round from the right base into the left.
    const flipped = ask(middle, 'canopy', here, UP, over, 'canopy', [left, right, top]);
    expect(flipped && pluggedInto(flipped.brick, left)).toBe(true);
    expect(flipped?.free).toBe(false);
    // With the left base empty, the same turn is free.
    expect(ask(middle, 'canopy', here, UP, over, 'canopy', [left, right])?.free).toBe(true);
  });

  it('counts a neighbouring base turned half round as a seat for the canopy', () => {
    const base = makeBrick({ id: 'base', partId: 'hinge-base' });
    const here = { x: 1, y: 1.2, z: 0.5 };
    // An occupied base on the right, turned half round: the canopy keeps clear of it.
    const taken = makeBrick({ id: 'taken', partId: 'hinge-base', x: 2, r: 2 });
    const top = plug(taken, 'hinge-top', { ...here, x: 3 }, UP, STILL, 'top');
    if (!top) throw new Error('missing top');
    const clear = plug(base, 'canopy', here, UP, STILL, 'clear', [taken, top]);
    expect(clear?.x).toBe(-5);
    expect(clear && pluggedInto(clear, taken)).toBe(false);
    // An empty one on the left, turned half round: the canopy spans both bases.
    const empty = makeBrick({ id: 'empty', partId: 'hinge-base', x: -2, r: 2 });
    const across = plug(base, 'canopy', here, UP, STILL, 'across', [empty]);
    expect(across?.x).toBe(-5);
    expect(across && pluggedInto(across, empty)).toBe(true);
  });

  it('fits a hinge plate’s wide finger between the two at the edges of another, the plates end to end, and into no other plate’s fingers', () => {
    // the two fingers on its +X end, about a pivot half a stud beyond the plate, at x 2.5
    const edges = makeBrick({ id: 'edges', partId: 'edge-fingers' });
    const wide = plug(edges, 'wide-finger', { x: 2.5, y: 0.4, z: 0.5 }, UP);
    // turned half a turn to face it, flat, its finger between the other's: the boxes share the stud the fingers fill
    expect(wide && box(wide)).toEqual({ x: [2, 5], y: [0, 0.4], z: [0, 1] });
    expect(turned(wide)).toBe('-1 0 0 1');
    expect(wide && pluggedInto(wide, edges)).toBe(true);
    // a wide finger fills the gaps three fingers leave; two fingers do not hold the edges' one gap
    expect(plug(makeBrick({ id: 'three', partId: 'fingers-3' }), 'wide-finger', { x: 2.5, y: 0.4, z: 0.5 }, UP)).toBeNull();
    expect(plug(edges, 'fingers-2', { x: 2.5, y: 0.4, z: 0.5 }, UP)).toBeNull();
  });

  it('seats a 2 × 4 hinge plate on the rod of a bucket holder, upright and reaching on from it, and R swings it up about the rod', () => {
    // the rod runs across the holder at the plate's end, at z 4.8, a fifth of a stud up
    const holder = makeBrick({ id: 'holder', partId: 'rod-plate' });
    const seated = plug(holder, 'seat-plate', { x: 1, y: 0.4, z: 4.8 }, UP);
    expect(seated && pluggedInto(seated, holder)).toBe(true);
    // upright, turned half round, so that it reaches on from the rod, not back over the holder
    expect(turned(seated)).toBe('-1 0 0 1');
    expect(seated && box(seated).z[1]).toBeGreaterThan(7.5);
    // R stands it on end about the rod, still on it
    const raised = plug(holder, 'seat-plate', { x: 1, y: 0.4, z: 4.8 }, UP, { spin: 1, flipped: false });
    expect(raised?.m?.[4]).toBeCloseTo(0, 9);
    expect(raised && pluggedInto(raised, holder)).toBe(true);
  });

  it('puts an articulated joint’s female half on the male’s pin, turned half round as sets have it, and R swings it about the pin', () => {
    // the pin stands half a stud beyond the male plate's end, at z 5
    const male = makeBrick({ id: 'male', partId: 'joint-male' });
    const female = plug(male, 'joint-female', { x: 1, y: 1, z: 5 }, UP);
    expect(female && pluggedInto(female, male)).toBe(true);
    expect(turned(female)).toBe('-1 0 0 1');
    expect(female && box(female).z).toEqual([4, 10]);
    // a quarter turn about the pin, still upright
    const swung = plug(male, 'joint-female', { x: 1, y: 1, z: 5 }, UP, { spin: 1, flipped: false });
    expect(swung?.m?.[4]).toBeCloseTo(1, 9);
    expect(Math.abs(swung?.m?.[0] ?? 1)).toBeCloseTo(0, 9);
    expect(swung && pluggedInto(swung, male)).toBe(true);
  });

  it('links a 2 × 2 plate with hinges to another, its hooks round the other’s rod, flat and in line', () => {
    // the rod across the +Z end, at z 2; the hooks across the -Z end
    const first = makeBrick({ id: 'first', partId: 'link-plate' });
    const next = plug(first, 'link-plate', { x: 1, y: 0.4, z: 2 }, UP);
    expect(next && pluggedInto(next, first)).toBe(true);
    expect(next && box(next)).toEqual({ x: [0, 2], y: [0, 0.4], z: [2, 4] });
    expect(turned(next)).toBe('1 0 0 1');
    // and the other way, by the first one's hooks onto the next one's rod
    const before = plug(first, 'link-plate', { x: 1, y: 0.4, z: 0 }, UP);
    expect(before && box(before)).toEqual({ x: [0, 2], y: [0, 0.4], z: [-2, 0] });
  });
});
