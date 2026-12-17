import { describe, expect, it } from 'bun:test';
import { PLATE_HEIGHT, type Vec3 } from '../grid';
import { brickConnectors, engaged } from '../model/connections';
import { connectorLookup as lookup } from '../model/connectorTestParts';
import { brickOriginLdu, brickTurn, isLoose, placeLoose, turnBricksAbout } from '../model/geometry';
import { isOutOfBounds } from '../model/spatial';
import { makeBrick } from '../model/testUtils';
import type { Brick } from '../model/types';
import { multiplyTurns, rotateBy, transposeTurn } from '../orientation';
import { attachToConnector, type ConnectTurn } from './connect';
import { box, hit, plug, STILL, UP } from './connectTesting';
import { spanOfBrick } from './fitting';
import { holdingOf } from './holding';
import { materialize, payloadFromBricks, payloadFromPart, rotatePayload, type Payload } from './payload';

/** A copy of `group` plugged into `target` at the cursor, as `turned` holds it: its bricks, whether it has room, and its ways; null where it does not plug in. */
function groupAt(group: readonly Brick[] | Payload, target: Brick, point: Vec3, normal: Vec3, turned: ConnectTurn = STILL, others: readonly Brick[] = []) {
  const payload = 'bricks' in group ? group : payloadFromBricks(group, lookup);
  const attached = attachToConnector(hit(point, normal, target.id), target, payload, turned, lookup, [target, ...others]);
  if (!attached) return null;
  let n = 0;
  const bricks = materialize(attached.payload, attached.offset, () => `copy${n++}`);
  return { bricks, free: attached.free, ways: attached.ways, depths: attached.depths };
}

/** How `b` lies against `a`: its turn, and where its origin is, in `a`'s own frame, to a millionth. */
function against(a: Brick, b: Brick): { turn: number[]; at: number[] } {
  const ta = brickTurn(a);
  const oa = brickOriginLdu(a, lookup);
  const ob = brickOriginLdu(b, lookup);
  const r = (v: number): number => Math.round(v * 1e6) / 1e6 + 0;
  const at = rotateBy(transposeTurn(ta), { x: ob.x - oa.x, y: ob.y - oa.y, z: ob.z - oa.z });
  return { turn: multiplyTurns(transposeTurn(ta), brickTurn(b)).map(r), at: [at.x, at.y, at.z].map(r) };
}

/** Expects `b` to lie against `a` as `d` lies against `c`, to a billionth. */
function expectSameShape([a, b]: readonly Brick[], [c, d]: readonly Brick[]): void {
  if (!a || !b || !c || !d) throw new Error('two pairs');
  const [now, was] = [against(a, b), against(c, d)];
  [...now.turn, ...now.at].forEach((value, k) => expect(value).toBeCloseTo([...was.turn, ...was.at][k] ?? NaN, 9));
}

function pluggedInto(a: Brick, b: Brick): boolean {
  return brickConnectors(a, lookup).some((mine) => brickConnectors(b, lookup).some((theirs) => engaged(mine, theirs)));
}

const FRONT = { x: 0, y: 0, z: 1 };
const BACK = { x: 0, y: 0, z: -1 };

// a Technic brick on the ground, its hole running front to back, and the mouth at its back
const further = makeBrick({ id: 'further', partId: 'technic-brick', z: 5 });
const furtherBack = { x: 1, y: 0.7, z: 5 };

/** A bracket with two open studs on its front, and a bar standing in each. */
function barsInBracket() {
  const bracket = makeBrick({ id: 'bracket', partId: 'studded-bracket', z: 3 });
  const left = plug(bracket, 'bar', { x: 0.5, y: 0.5, z: 4.45 }, FRONT, STILL, 'left') as Brick;
  const right = plug(bracket, 'bar', { x: 1.5, y: 0.5, z: 4.45 }, FRONT, STILL, 'right', [left]) as Brick;
  if (!pluggedInto(left, bracket) || !pluggedInto(right, bracket)) throw new Error('bars not in the bracket');
  return { bracket, left, right };
}

/** Bare hips with a right and a left leg on them, and the point at the front of their axle; more hips at `x`, `y` (plates), with nothing on them. */
function legsOnHips(x = 0, y = 6) {
  const hips = makeBrick({ id: 'hips', partId: 'bare-hips', y: 6 });
  const front = { x: 1, y: 6 * PLATE_HEIGHT + 0.44, z: 1 };
  const right = plug(hips, 'leg-right', front, FRONT, STILL, 'right') as Brick;
  const left = plug(hips, 'leg-left', front, FRONT, STILL, 'left', [right]) as Brick;
  const other = makeBrick({ id: 'other', partId: 'bare-hips', x, y });
  return { hips, right, left, other, atOther: { x: x + 1, y: y * PLATE_HEIGHT + 0.44, z: 1 } };
}

// a beam with a pin standing in its middle hole, and another beam two studs off with a pin standing in its own middle hole
const beam = makeBrick({ id: 'beam', partId: 'beam' });
const pin = plug(beam, 'pin', { x: 0.55, y: 1.2, z: 1.45 }, UP, STILL, 'pin') as Brick;
const target = makeBrick({ id: 'target', partId: 'beam', x: 4 });
const standing = plug(target, 'pin', { x: 4.55, y: 1.2, z: 1.45 }, UP, STILL, 'standing') as Brick;

describe('plugging a group in by its connections', () => {
  it('plugs a beam with a pin in it into another beam by the pin’s free end, the two as they were together', () => {
    // over the other beam's end hole, from above: the pin goes in tip first, so the group comes upside down onto it
    const plugged = groupAt([beam, pin], target, { x: 4.55, y: 1.2, z: 0.45 }, UP);
    if (!plugged) throw new Error('no group');
    expect(plugged.free).toBe(true);
    const [beamCopy, pinCopy] = plugged.bricks;
    if (!beamCopy || !pinCopy) throw new Error('two bricks');
    expect(beamCopy.partId).toBe('beam');
    expect(pinCopy.partId).toBe('pin');
    expect(isLoose(beamCopy) && isLoose(pinCopy)).toBe(true);
    expect(pluggedInto(pinCopy, target)).toBe(true);
    expect(against(beamCopy, pinCopy)).toEqual(against(beam, pin));
    // by the pin's free end, the only one of the group's connections that goes into a hole: the beam's holes do not, and the pin's
    // other end is in the beam
    expect(plugged.ways.plugs).toHaveLength(1);
    expect(beamCopy.m?.[4]).toBeCloseTo(-1, 9);
  });

  it('goes onto a pin by a hole its own pin leaves free, the one it fills not among them, and C chooses which', () => {
    const onPin = { x: 4.9, y: 1.6, z: 1.5 };
    const side = { x: 1, y: 0, z: 0 };
    const plugged = groupAt([beam, pin], standing, onPin, side);
    if (!plugged) throw new Error('no group');
    expect(plugged.free).toBe(true);
    // by either end hole of the beam (its first and third connections), never by its middle one, which its pin fills
    expect([...plugged.ways.plugs].sort()).toEqual([0, 2]);
    expect(plugged.ways.at).toBe(0);
    const [beamCopy, pinCopy] = plugged.bricks;
    if (!beamCopy || !pinCopy) throw new Error('two bricks');
    expect(pluggedInto(beamCopy, standing)).toBe(true);
    expect(against(beamCopy, pinCopy)).toEqual(against(beam, pin));
    // C puts it on by the other end hole: the beam lies two studs along from where it did, still flat, a stud above the first beam
    const other = plugged.ways.plugs[1];
    const chosen = groupAt([beam, pin], standing, onPin, side, { ...STILL, via: other });
    if (!chosen) throw new Error('no group');
    expect(chosen.ways.at).toBe(1);
    const [byOther] = chosen.bricks;
    if (!byOther) throw new Error('no beam');
    expect(box(byOther).y).toEqual(box(beamCopy).y);
    expect(Math.abs(box(byOther).z[0]! - box(beamCopy).z[0]!)).toBeCloseTo(2, 9);
    expect(against(byOther, chosen.bricks[1] as Brick)).toEqual(against(beam, pin));
  });

  it('goes on by the free connection nearest where it is held, of those that fit as well', () => {
    const onPin = { x: 4.9, y: 1.6, z: 1.5 };
    const side = { x: 1, y: 0, z: 0 };
    // dragged by the beam's far end, over its third hole: by that hole first, and C goes to the other
    const held = payloadFromBricks([beam, pin], lookup, { x: 0.5, y: 1.2, z: 2.5 });
    expect(groupAt(held, standing, onPin, side)?.ways).toEqual({ at: 0, plugs: [2, 0] });
  });

  it('turns the group a quarter about the connection with R', () => {
    const onPin = { x: 4.9, y: 1.6, z: 1.5 };
    const side = { x: 1, y: 0, z: 0 };
    const still = groupAt([beam, pin], standing, onPin, side)?.bricks[0];
    const turned = groupAt([beam, pin], standing, onPin, side, { spin: 1, flipped: false })?.bricks[0];
    if (!still || !turned) throw new Error('no group');
    // lying along z, then along x, about the pin's upright axis
    expect(box(still).z[1]! - box(still).z[0]!).toBeCloseTo(3, 9);
    expect(box(turned).x[1]! - box(turned).x[0]!).toBeCloseTo(3, 9);
    expect(box(turned).y).toEqual(box(still).y);
  });

  it('turns only about the connection with R, however R has turned the copy itself', () => {
    // R turns a pasted copy too, for where it goes onto studs: plugged in, it goes as it did, then turned by R about the connection
    const onPin = { x: 4.9, y: 1.6, z: 1.5 };
    const side = { x: 1, y: 0, z: 0 };
    const copy = payloadFromBricks([beam, pin], lookup);
    for (const spin of [0, 1, 2, 3]) {
      const turned = { spin, flipped: false };
      const plugged = groupAt(copy, standing, onPin, side, turned);
      if (!plugged) throw new Error('no group');
      for (const dir of [1, -1] as const) expect(groupAt(rotatePayload(copy, lookup, dir), standing, onPin, side, turned)?.bricks).toEqual(plugged.bricks);
    }
  });

  it('puts a part onto its connection as it goes on alone, however the group has that part turned', () => {
    // a right leg the copy has turned a quarter, a beam beside it: onto bare hips by the leg, which faces as the hips do, as a leg on its own would
    const hips = makeBrick({ id: 'hips', partId: 'bare-hips', x: 10, y: 12 });
    const front = { x: 11, y: 12 * PLATE_HEIGHT + 0.44, z: 1 };
    const alone = plug(hips, 'leg-right', front, FRONT, STILL, 'alone') as Brick;
    const leg = makeBrick({ id: 'leg', partId: 'leg-right', r: 1 });
    const beside = makeBrick({ id: 'beside', partId: 'beam', x: 3 });
    const plugged = groupAt([leg, beside], hips, front, FRONT);
    const legCopy = plugged?.bricks[0];
    if (!legCopy) throw new Error('no leg');
    brickTurn(legCopy).forEach((value, k) => expect(value).toBeCloseTo(brickTurn(alone)[k] ?? NaN, 9));
    const [at, was] = [brickOriginLdu(legCopy, lookup), brickOriginLdu(alone, lookup)];
    for (const axis of ['x', 'y', 'z'] as const) expect(at[axis]).toBeCloseTo(was[axis], 6);
    expect(plugged?.free).toBe(true);
  });

  it('has no room for two pins in one place, which would go into one hole', () => {
    const pinPart = lookup('pin');
    if (!pinPart) throw new Error('pin');
    const single = payloadFromPart(pinPart, 4, 0);
    const pair = { ...single, bricks: [...single.bricks, ...single.bricks] };
    const plugged = groupAt(pair, target, { x: 4.55, y: 1.2, z: 1.45 }, UP);
    expect(plugged?.free).toBe(false);
    expect(plugged?.bricks.every((brick) => pluggedInto(brick, target))).toBe(true);
  });

  it('moves a pair of legs onto other hips, each on its own side of the axle as before', () => {
    const { hips, right, left, other, atOther } = legsOnHips(10, 12);
    const plugged = groupAt([right, left], other, atOther, FRONT);
    if (!plugged) throw new Error('no legs');
    expect(plugged.free).toBe(true);
    const [rightCopy, leftCopy] = plugged.bricks;
    if (!rightCopy || !leftCopy) throw new Error('two legs');
    expect(pluggedInto(rightCopy, other) && pluggedInto(leftCopy, other)).toBe(true);
    expectSameShape([other, rightCopy], [hips, right]);
    expectSameShape([other, leftCopy], [hips, left]);
  });

  it('has no room where two of its parts go into a connection that holds one of them, as a second right leg on one axle', () => {
    // a right leg, and another where the left leg hangs: both would hang on the hips' axle, pointing the same way
    const { right, left, other, atOther } = legsOnHips(10, 12);
    const twin = { ...right, id: 'twin', x: left.x, y: left.y, z: left.z };
    const plugged = groupAt([right, twin], other, atOther, FRONT);
    expect(plugged?.free).toBe(false);
    // as each would go there on its own: the first on the hips' axle, and the other beside it where it has no room
    const [first] = plugged?.bricks ?? [];
    if (!first) throw new Error('no legs');
    expect(pluggedInto(first, other)).toBe(true);
  });

  it('stays upright as it is held, however the part it goes on by is turned among the others', () => {
    // a Technic brick with a pin in its hole, sticking out at its front, turned half round about its axis: round, it is in as well either way
    const technic = makeBrick({ id: 'technic', partId: 'technic-brick' });
    const spun = plug(technic, 'pin', { x: 1, y: 0.7, z: 1 }, FRONT, { spin: 2, flipped: false }, 'spun') as Brick;
    const plugged = groupAt([technic, spun], further, furtherBack, BACK);
    const [brickCopy, pinCopy] = plugged?.bricks ?? [];
    if (!brickCopy || !pinCopy) throw new Error('no group');
    expect(pluggedInto(pinCopy, further)).toBe(true);
    expect(brickTurn(brickCopy)[4]).toBeCloseTo(1, 9);
  });

  it('turns over sooner than put a part of it into the ground, however far that part is from the connection', () => {
    // the Technic brick up a brick's height, its pin sticking out at the front, and a brick on the ground behind it, clear of the target
    // wherever the group goes
    const high = makeBrick({ id: 'high', partId: 'technic-brick', y: 3 });
    const pinned = plug(high, 'pin', { x: 1, y: 1.9, z: 1 }, FRONT, STILL, 'pinned') as Brick;
    const low = makeBrick({ id: 'low', partId: 'brick-2x4', z: -3 });
    // into the hole of a Technic brick on the ground: upright the low brick would go under the ground, so the group goes on upside down
    const plugged = groupAt([high, pinned, low], further, furtherBack, BACK);
    if (!plugged) throw new Error('no group');
    expect(plugged.bricks.some((brick) => isOutOfBounds(brick, lookup))).toBe(false);
    expect(brickTurn(plugged.bricks[0] as Brick)[4]).toBeCloseTo(-1, 9);
    expect(pluggedInto(plugged.bricks[1] as Brick, further)).toBe(true);
  });

  it('keeps its parts as they were among each other where the corner of its box is a turned part’s, between LDraw units', () => {
    // the pin turned a twelfth about its own upright axis, so its box reaches past the beam's by an odd fraction of a stud
    const [turned] = turnBricksAbout([pin], lookup, UP, Math.PI / 6, { x: 0.5, y: 0, z: 1.5 });
    if (!turned) throw new Error('no pin');
    const plugged = groupAt([beam, turned], target, { x: 4.55, y: 1.2, z: 0.45 }, UP);
    if (!plugged) throw new Error('no group');
    expectSameShape(plugged.bricks, [beam, turned]);
  });

  it('plugs in by the free stretch of an axle that one of its parts holds a stretch of, and never by that stretch', () => {
    // an axle on the ground, a bush on its right end, and a Technic brick whose hole runs front to back, its back mouth under the cursor
    const axle = makeBrick({ id: 'axle', partId: 'axle', z: 8 });
    const bush = plug(axle, 'bush', { x: 3.9, y: 0.3, z: 8.5 }, { x: 1, y: 0, z: 0 }, STILL, 'bush') as Brick;
    expect(box(bush).x).toEqual([3, 4]);
    const holder = makeBrick({ id: 'holder', partId: 'technic-brick', x: 10, z: 8 });
    const plugged = groupAt([axle, bush], holder, { x: 11, y: 0.7, z: 8 }, BACK);
    if (!plugged) throw new Error('no group');
    expect(plugged.free).toBe(true);
    const [axleCopy, bushCopy] = plugged.bricks;
    if (!axleCopy || !bushCopy) throw new Error('two bricks');
    expect(pluggedInto(axleCopy, holder)).toBe(true);
    expectSameShape([axleCopy, bushCopy], [axle, bush]);
    // the bush stays where it was on the axle, out of the brick: the axle goes in by its free end, behind the brick
    expect(box(bushCopy).z).toEqual([5, 6]);
    // turned end over end by T, the axle comes through the hole from the brick's front, the bush against its front face: not in it
    const turned = groupAt([axle, bush], holder, { x: 11, y: 0.7, z: 8 }, BACK, { ...STILL, flipped: true });
    if (!turned) throw new Error('no group');
    const [axleThrough, bushInFront] = turned.bricks;
    if (!axleThrough || !bushInFront) throw new Error('two bricks');
    expect(pluggedInto(axleThrough, holder)).toBe(true);
    expect(box(bushInFront).z).toEqual([9, 10]);
    // it plugs in by the three studs of the axle the bush leaves free, and the bush, which the axle fills, by none
    const held = holdingOf(payloadFromBricks([axle, bush], lookup), lookup);
    expect(held?.parts.map((part) => part.free)).toEqual([[true], [false]]);
    expect(held?.parts[0]?.plugs[0]?.length).toBeCloseTo(3, 9);
  });

  it('plugs in by either stretch of an axle that one of its parts holds in the middle: the longer, or the other as C chooses', () => {
    // a bush on the axle a stud from its left end: a stud of axle free on one side of it, two on the other
    const axle = makeBrick({ id: 'axle', partId: 'axle', z: 8 });
    const bush = plug(axle, 'bush', { x: 1.5, y: 0.8, z: 8.5 }, UP, STILL, 'bush') as Brick;
    expect(box(bush).x).toEqual([1, 2]);
    // held by the end of the shorter stretch
    const payload = payloadFromBricks([axle, bush], lookup, { x: 0.2, y: 0.3, z: 8.5 });
    const held = holdingOf(payload, lookup);
    expect(held?.parts[0]?.free).toEqual([true, true]);
    expect(held?.parts[0]?.plugs.map((plugged) => plugged.length)).toEqual([2, 1]);
    // both stretches are the axle's one connection, and the bush's is numbered on from them
    expect(held?.parts[0]?.of).toEqual([0, 0]);
    expect(held?.parts.map((part) => part.first)).toEqual([0, 2]);
    // into a Technic brick's hole from behind, a stud in: by the two studs of axle, the bush a stud behind the brick
    const holder = makeBrick({ id: 'holder', partId: 'technic-brick', x: 10, z: 8 });
    const plugged = groupAt(payload, holder, { x: 11, y: 0.7, z: 8 }, BACK);
    if (!plugged) throw new Error('no group');
    expect(plugged.ways.plugs).toHaveLength(2);
    const [axleCopy, bushCopy] = plugged.bricks;
    if (!axleCopy || !bushCopy) throw new Error('two bricks');
    expect(pluggedInto(axleCopy, holder)).toBe(true);
    expect(box(bushCopy).z).toEqual([6, 7]);
    // C: by the stud of axle on the bush's other side, the bush against the brick's back
    const other = plugged.ways.plugs.find((way) => way !== plugged.ways.plugs[plugged.ways.at]);
    const chosen = groupAt(payload, holder, { x: 11, y: 0.7, z: 8 }, BACK, { ...STILL, via: other });
    if (!chosen) throw new Error('no group');
    const [axleStub, bushBack] = chosen.bricks;
    if (!axleStub || !bushBack) throw new Error('two bricks');
    expect(chosen.free).toBe(true);
    expect(pluggedInto(axleStub, holder)).toBe(true);
    expect(box(bushBack).z).toEqual([7, 8]);
    expectSameShape([axleStub, bushBack], [axle, bush]);
  });

  it('goes onto a pin by the half of a pin joiner’s hole that the pin in its other half leaves free, that pin pointing away', () => {
    const joiner = makeBrick({ id: 'joiner', partId: 'pin-joiner', z: 3 });
    const inJoiner = plug(joiner, 'pin', { x: 0.05, y: 0.5, z: 3.5 }, { x: -1, y: 0, z: 0 }, STILL, 'in-joiner') as Brick;
    expect(box(inJoiner).x).toEqual([-1, 1]);
    // the standing pin's top end, a stud above the beam it stands in
    const top = box(standing).y[1] ?? 0;
    const plugged = groupAt([joiner, inJoiner], standing, { x: 4.5, y: top, z: 1.5 }, UP, STILL, [target]);
    if (!plugged) throw new Error('no group');
    expect(plugged.free).toBe(true);
    const [joinerCopy, pinCopy] = plugged.bricks;
    if (!joinerCopy || !pinCopy) throw new Error('two bricks');
    expect(pluggedInto(joinerCopy, standing)).toBe(true);
    expectSameShape([joinerCopy, pinCopy], [joiner, inJoiner]);
    // the joiner stands on the pin, its free half over the pin's top end, and the pin in its other half points up out of it
    expect(box(pinCopy).y[0] ?? 0).toBeGreaterThan(top - 0.01);
  });

  it('takes a connection that its own part fills but for the play parts have along each other for full', () => {
    // the beam's pin a twentieth of a stud higher in its hole, as LDraw draws an axle that much short: it leaves no more of the hole free
    const origin = brickOriginLdu(pin, lookup);
    const raised = placeLoose(pin, lookup, { ...origin, y: origin.y + 1 }, brickTurn(pin));
    const held = holdingOf(payloadFromBricks([beam, raised], lookup), lookup);
    expect(held?.parts[0]?.free).toEqual([true, false, true]);
    expect(held?.parts[1]?.free.filter(Boolean)).toHaveLength(1);
  });

  it('finds a bar in an open stud that stands out of its part’s cells, as on a bracket’s side, plugged in', () => {
    const { bracket, left } = barsInBracket();
    const held = holdingOf(payloadFromBricks([bracket, left], lookup), lookup);
    // the left stud full, the right one free, and the bar free beyond the stud, which takes a fifth of a stud of it
    expect(held?.parts.map((part) => part.free)).toEqual([[false, true], [true]]);
    expect(held?.parts[1]?.plugs[0]?.length).toBeCloseTo(2.8, 9);
  });

  it('takes the box a target fills to reach to its connections, where they stand out of its cells, to find the parts of the group near it', () => {
    const { bracket } = barsInBracket();
    // the bracket's cells end a stud in front of its back, at z 4, and the holes down its studs reach a fifth to two fifths of a stud past that
    const span = spanOfBrick(bracket, lookup);
    expect(span.min.z).toBeCloseTo(3, 9);
    expect(span.max.z).toBeCloseTo(4.4, 9);
  });

  it('takes the hips’ axle for full with a leg on it, though a leg’s joint lies along its middle alone: a leg hangs on its own side', () => {
    const { hips, right } = legsOnHips();
    const held = holdingOf(payloadFromBricks([hips, right], lookup), lookup);
    // the two studs on top of the hips, free, and the axle
    expect(held?.parts[0]?.free).toEqual([true, true, false]);
  });

  it('stands in an open stud by a bar of one part, though the parts together are more than that bar', () => {
    const round = makeBrick({ id: 'round', partId: 'round-brick' });
    const top = { x: 0.55, y: 1.4, z: 0.5 };
    // a sword, little more than its hilt, held with a brick beside it: the two go in by the hilt, blade up
    const sword = makeBrick({ id: 'sword', partId: 'sword' });
    const wide = makeBrick({ id: 'wide', partId: 'brick-2x2', x: 3 });
    const held = groupAt([sword, wide], round, top, UP);
    const copy = held?.bricks.find((brick) => brick.partId === 'sword');
    expect(copy?.m?.[4]).toBeCloseTo(1, 9);
    expect(copy && box(copy).y[0]).toBeCloseTo(1.2, 9);
    expect(copy && pluggedInto(copy, round)).toBe(true);
    expect(held?.free).toBe(true);
    // a plate with a handle is still no bar to stand in a stud, held with another part or on its own
    const plate = makeBrick({ id: 'plate', partId: 'handle-plate' });
    expect(groupAt([plate, wide], round, top, UP)).toBeNull();
  });

  it('does not plug in where none of the group’s free connections mates the one under the cursor', () => {
    // two beams side by side: holes go into no hole
    const twin = makeBrick({ id: 'twin', partId: 'beam', x: 1 });
    expect(groupAt([beam, twin], target, { x: 4.55, y: 1.2, z: 0.45 }, UP)).toBeNull();
  });
});
