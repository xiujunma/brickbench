import { describe, expect, it } from 'bun:test';
import type { Vec3 } from '../grid';
import type { Connector } from '../parts/types';
import { freeStretches } from './holding';

/** An axle four studs long along X, its middle at the origin: from -2 to 2. */
const AXLE: Connector = { kind: 'axle', at: { x: 0, y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0 }, length: 4 };
const AT_MIDDLE: Vec3 = { x: 0, y: 0, z: 0 };
const LEFT: Vec3 = { x: -5, y: 0, z: 0 };
const RIGHT: Vec3 = { x: 5, y: 0, z: 0 };

describe('the stretches of a connection free to plug in by', () => {
  it('is all of it where nothing of the payload’s is in it', () => {
    expect(freeStretches(AXLE, [], AT_MIDDLE)).toEqual([{ from: -2, to: 2 }]);
  });

  it('is each stretch a holder in its middle leaves, the longer first', () => {
    // a bush from 1 to 2 studs along: a stud free before it, two after
    expect(freeStretches(AXLE, [{ from: -1, to: 0 }], AT_MIDDLE)).toEqual([
      { from: 0, to: 2 },
      { from: -2, to: -1 },
    ]);
  });

  it('is the middle where holders take both ends', () => {
    expect(freeStretches(AXLE, [{ from: 1, to: 2 }, { from: -2, to: -1 }], AT_MIDDLE)).toEqual([{ from: -1, to: 1 }]);
  });

  it('stops at its own end where a holder reaches past it', () => {
    expect(freeStretches(AXLE, [{ from: 1.5, to: 2.5 }], AT_MIDDLE)).toEqual([{ from: -2, to: 1.5 }]);
    expect(freeStretches(AXLE, [{ from: -2.5, to: -1.5 }], AT_MIDDLE)).toEqual([{ from: -1.5, to: 2 }]);
  });

  it('puts the one nearer where the payload is held first, of two as long, whichever way the connection points', () => {
    const halves = [{ from: -0.5, to: 0.5 }];
    const left = { from: -2, to: -0.5 };
    const right = { from: 0.5, to: 2 };
    expect(freeStretches(AXLE, halves, LEFT)).toEqual([left, right]);
    expect(freeStretches(AXLE, halves, RIGHT)).toEqual([right, left]);
    // the same axle pointing the other way: its stretches are measured the other way along it, and the one on the left is still first held there
    const reversed = { ...AXLE, axis: { x: -1, y: 0, z: 0 } };
    expect(freeStretches(reversed, halves, LEFT)).toEqual([right, left]);
    expect(freeStretches(reversed, halves, RIGHT)).toEqual([left, right]);
    // as long but for what rounding leaves
    const hair = [{ from: -0.5 + 1e-12, to: 0.5 }];
    expect(freeStretches(AXLE, hair, RIGHT)[0]).toEqual(right);
  });

  it('leaves out a stretch too short to plug in by, the play parts have along each other', () => {
    expect(freeStretches(AXLE, [{ from: -1.9, to: 2 }], AT_MIDDLE)).toEqual([]);
    expect(freeStretches(AXLE, [{ from: -1.7, to: 1.9 }], AT_MIDDLE)).toEqual([{ from: -2, to: -1.7 }]);
  });

  it('frees the bar either side of a clip in its middle, and the half of a hole a pin leaves', () => {
    const bar: Connector = { kind: 'bar', at: { x: 0, y: 0, z: 0 }, axis: { x: 0, y: 0, z: 1 }, length: 2 };
    expect(freeStretches(bar, [{ from: -0.2, to: 0.2 }], AT_MIDDLE)).toHaveLength(2);
    const hole: Connector = { kind: 'pinhole', at: { x: 0, y: 0, z: 0 }, axis: { x: -1, y: 0, z: 0 }, length: 2 };
    expect(freeStretches(hole, [{ from: -1, to: 0 }], AT_MIDDLE)).toEqual([{ from: 0, to: 1 }]);
  });

  it('is none of a connection that is not a rod or a hole, once anything is in it: a clip holds one bar', () => {
    const clip: Connector = { kind: 'clip', at: { x: 0, y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0 }, length: 0.4 };
    expect(freeStretches(clip, [{ from: -0.1, to: 0.1 }], AT_MIDDLE)).toEqual([]);
  });
});
