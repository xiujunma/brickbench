import { describe, expect, it } from 'bun:test';
import { ballPiece, ballsOf, ballStems, isSphere, TECHNIC_BALL_RADIUS, TOWBALL_RADIUS } from './balls.ts';
import type { FlatConnector } from './connectors.ts';
import { flattenPart, type FlatTriangle } from './flatten.ts';
import { memorySource } from './library.ts';
import type { Transform, V3 } from './parse.ts';

/** A uniform scale by `size`, at `t`. */
const scaled = (size: number, t: V3 = [0, 0, 0]): Transform => ({ m: [size, 0, 0, 0, size, 0, 0, 0, size], t });

const face = (a: V3, b: V3, c: V3): FlatTriangle => ({ a, b, c, color: 16, doubleSided: false, stud: false });

/** A sphere of `radius` at `at`, as LDraw draws one: rings of quads, facing out. */
function sphere(at: V3, radius: number, rings = 8, segments = 16): FlatTriangle[] {
  const point = (i: number, j: number): V3 => {
    const [polar, around] = [(Math.PI * i) / rings, (2 * Math.PI * j) / segments];
    return [at[0] + radius * Math.sin(polar) * Math.cos(around), at[1] + radius * Math.cos(polar), at[2] + radius * Math.sin(polar) * Math.sin(around)];
  };
  return Array.from({ length: rings }, (_, i) => Array.from({ length: segments }, (_, j) => [face(point(i, j), point(i, j + 1), point(i + 1, j + 1)), face(point(i, j), point(i + 1, j + 1), point(i + 1, j))])).flat(2);
}

/** A round neck along +X from `x0` to `x1`, of `radius`, about the line through `at` along X, facing out. */
function neck(at: V3, x0: number, x1: number, radius = 3): FlatTriangle[] {
  const ring = (x: number, j: number): V3 => [at[0] + x, at[1] + radius * Math.cos((2 * Math.PI * j) / 16), at[2] + radius * Math.sin((2 * Math.PI * j) / 16)];
  return Array.from({ length: 16 }, (_, j) => [face(ring(x0, j), ring(x1, j), ring(x1, j + 1)), face(ring(x0, j), ring(x1, j + 1), ring(x0, j + 1))]).flat();
}

const flipY = ([x, y, z]: V3): V3 => [x, -y, z];
const ball = (kind: 'towball' | 'technicball', at: V3, radius: number): FlatConnector => ({ kind, at, axis: [0, -1, 0], length: 2 * radius, outward: 0, across: 1 });
const hundredths = (x: number): number => Math.round(x * 100) / 100 + 0;
const rounded = ([x, y, z]: V3): V3 => [hundredths(x), hundredths(y), hundredths(z)];

describe('ballPiece', () => {
  it('finds a piece of a sphere, whole or a share of one, of any size: which balls it makes are told once its part is drawn', () => {
    expect(ballPiece('8-8sphe.dat', scaled(8, [0, 4, -28]), false)).toEqual({ kind: 'towball', at: [0, 4, -28], axis: [0, -1, 0], length: 16, outward: 1, across: 1 });
    expect(ballPiece('48\\1-8SPHE.DAT', scaled(TECHNIC_BALL_RADIUS), false)).toMatchObject({ length: 2 * TECHNIC_BALL_RADIUS, outward: 1 / 8 });
    expect(ballPiece('8/4-8sphe.dat', scaled(7), false)).toMatchObject({ length: 14, outward: 0.5 });
  });

  it('finds none in a sphere inside out or squashed, or in anything but a sphere', () => {
    expect(ballPiece('8-8sphe.dat', scaled(8), true)).toBeNull();
    expect(ballPiece('8-8sphe.dat', { m: [8, 0, 0, 0, 4, 0, 0, 0, 8], t: [0, 0, 0] }, false)).toBeNull();
    expect(ballPiece('4-4cyli.dat', scaled(8), false)).toBeNull();
    expect(ballPiece('s/3184s01.dat', scaled(8), false)).toBeNull();
  });

  it('tells a sphere primitive, whose own pieces its reference stands for', () => {
    expect(isSphere('48\\1-8sphe.dat')).toBe(true);
    expect(isSphere('8-8sphe.dat')).toBe(true);
    expect(isSphere('s/3184s01.dat')).toBe(false);
  });
});

describe('ballsOf', () => {
  const piece = (at: V3, share: number, radius = TOWBALL_RADIUS): FlatConnector => ({ ...ball('towball', at, radius), outward: share });

  it('makes the pieces of a sphere about one centre one ball, a towball or a Technic ball by its size', () => {
    const quarters = [0, 1, 2, 3].map(() => piece([0, 4, -28.01], 0.25));
    expect(ballsOf(quarters)).toEqual([ball('towball', [0, 4, -28.01], TOWBALL_RADIUS)]);
    expect(ballsOf([piece([0, 0, 0], 0.5, 12.8), piece([0, 0, 0.05], 0.25, TECHNIC_BALL_RADIUS)])).toEqual([ball('technicball', [0, 0, 0], 12.8)]);
  });

  it('leaves out a sphere of another size, and keeps balls about other centres or of other sizes apart', () => {
    expect(ballsOf([piece([0, 0, 0], 1, 10)])).toEqual([]);
    expect(ballsOf([piece([0, 0, 0], 1), piece([30, 0, 0], 1), piece([0, 0, 0], 1, TECHNIC_BALL_RADIUS)])).toEqual([
      ball('towball', [0, 0, 0], TOWBALL_RADIUS),
      ball('towball', [30, 0, 0], TOWBALL_RADIUS),
      ball('technicball', [0, 0, 0], TECHNIC_BALL_RADIUS),
    ]);
  });
});

describe('ballStems', () => {
  it('turns the known line through a pierced ball with the beam, even with less than half its surface showing', () => {
    const source = memorySource({
      's/98577s02.dat': '0 BFC CERTIFY CCW\n3 16 0 0 0 1 0 0 0 1 0',
      'beam.dat': '0 BFC CERTIFY CCW\n1 16 10 20 30 1 0 0 0 0 -1 0 1 0 s/98577s02.dat',
    });
    const beam = flattenPart('beam.dat', source);
    const [middle] = ballStems(beam.connectors, beam.triangles);
    expect(middle).toMatchObject({ kind: 'technicball', at: [10, 20, 30], length: 2 * TECHNIC_BALL_RADIUS });
    expect(rounded(middle?.axis ?? [0, 0, 0])).toEqual([0, 1, 0]);
  });

  it('points each ball along its stem: from its centre to what of its part joins it', () => {
    const drawn = [...sphere([0, 0, 0], 8), ...neck([0, 0, 0], 6, 20)];
    const [stemmed] = ballStems([ball('towball', [0, 0, 0], 8)], drawn);
    expect(rounded(stemmed?.axis ?? [0, 0, 0])).toEqual([1, 0, 0]);
  });

  it('heeds a stem that ends in a part beside the ball, as a plate with a towball on its side, and not the ball itself', () => {
    // the neck along -X into a wall across X at -12, which stops 6 short of the ball's middle
    const wall = [face([-12, -20, -20], [-12, 20, -20], [-12, 20, 20]), face([-12, -20, -20], [-12, 20, 20], [-12, -20, 20])];
    const drawn = [...sphere([0, 0, 0], 8), ...neck([0, 0, 0], -12, -6), ...wall];
    const [stemmed] = ballStems([ball('towball', [0, 0, 0], 8)], drawn);
    expect(rounded(stemmed?.axis ?? [0, 0, 0])).toEqual([-1, 0, 0]);
  });

  it('heeds no print on the ball, drawn a little inside its surface, nor anything deep inside it', () => {
    // a print a little inside the ball's surface on its far side, and a slot across it, deep inside
    const print = sphere([0, 0, 0], 7.55).filter((t) => [t.a, t.b, t.c].every((p) => p[0] < -4));
    const slot = [face([-6, -1, -3], [6, -1, -3], [6, -1, 3]), face([-6, -1, -3], [6, -1, 3], [-6, -1, 3])];
    const [stemmed] = ballStems([ball('towball', [0, 0, 0], 8)], [...sphere([0, 0, 0], 8), ...print, ...slot, ...neck([0, 0, 0], 6, 20)]);
    expect(rounded(stemmed?.axis ?? [0, 0, 0])).toEqual([1, 0, 0]);
  });

  it('points a ball with no neck along the hole into it, by the hole’s mouth, and one with a neck along it, a slot through it as it may be', () => {
    // a ball with a hole into it from +Y, its wall from the surface down to 5 from the centre
    const wall = (j: number, y: number): V3 => [3 * Math.cos((2 * Math.PI * j) / 16), y, 3 * Math.sin((2 * Math.PI * j) / 16)];
    const mouth = Array.from({ length: 16 }, (_, j) => [face(wall(j, Math.sqrt(55)), wall(j, 5), wall(j + 1, 5)), face(wall(j, Math.sqrt(55)), wall(j + 1, 5), wall(j + 1, Math.sqrt(55)))]).flat();
    const [stemmed] = ballStems([ball('towball', [0, 0, 0], 8)], [...sphere([0, 0, 0], 8), ...mouth]);
    expect(rounded(stemmed?.axis ?? [0, 0, 0])).toEqual([0, 1, 0]);
    // the same ball on a neck along +X, the hole now a slot through it, the hook with a towball's
    const [necked] = ballStems([ball('towball', [0, 0, 0], 8)], [...sphere([0, 0, 0], 8), ...mouth, ...mouth.map((t) => ({ ...t, a: flipY(t.a), b: flipY(t.c), c: flipY(t.b) })), ...neck([0, 0, 0], 6, 20)]);
    expect(rounded(necked?.axis ?? [0, 0, 0])).toEqual([1, 0, 0]);
  });

  it('points a ball held on both sides along those two, and leaves out one its part joins all round', () => {
    const both = [...sphere([0, 0, 0], 8), ...neck([0, 0, 0], 6, 20), ...neck([0, 0, 0], -20, -6)];
    const [stemmed] = ballStems([ball('towball', [0, 0, 0], 8)], both);
    expect(Math.abs(rounded(stemmed?.axis ?? [0, 0, 0])[0])).toBe(1);
    // necks on four sides, in one plane: no one line through the ball
    const around = [...sphere([0, 0, 0], 8), ...neck([0, 0, 0], 6, 20), ...neck([0, 0, 0], -20, -6)];
    const side = (t: FlatTriangle): FlatTriangle => ({ ...t, a: [t.a[2], t.a[1], t.a[0]], b: [t.b[2], t.b[1], t.b[0]], c: [t.c[2], t.c[1], t.c[0]] });
    expect(ballStems([ball('towball', [0, 0, 0], 8)], [...around, ...neck([0, 0, 0], 6, 20).map(side), ...neck([0, 0, 0], -20, -6).map(side)])).toEqual([]);
  });

  it('points a ball held on both sides the same way, though the faces holding it lean a little either way', () => {
    // necks along Z, then along X, that rise or fall two thousandths, more than a part's faces do: the line through the ball points to
    // +Z, then +X, every time
    const moved = (to: (p: V3) => V3) => (t: FlatTriangle): FlatTriangle => ({ ...t, a: to(t.a), b: to(t.b), c: to(t.c) });
    const both = [...sphere([0, 0, 0], 8), ...neck([0, 0, 0], 6, 20), ...neck([0, 0, 0], -20, -6)];
    const lineOf = (faces: readonly FlatTriangle[]): V3 => rounded(ballStems([ball('towball', [0, 0, 0], 8)], faces)[0]?.axis ?? [0, 0, 0]);
    for (const tilt of [2e-3, -2e-3]) {
      expect(lineOf(both.map(moved(([x, y, z]) => [z, y + x * tilt, x])))).toEqual([0, 0, 1]);
      expect(lineOf(both.map(moved(([x, y, z]) => [x, y + x * tilt, z])))).toEqual([1, 0, 0]);
    }
  });

  it('leaves out a dome, no more than half a sphere drawn, though its part joins it on one side', () => {
    const dome = sphere([0, 0, 0], 8).filter((t) => [t.a, t.b, t.c].every((p) => p[1] <= 1e-9));
    expect(ballStems([ball('towball', [0, 0, 0], 8)], [...dome, ...neck([0, 0, 0], 6, 20)])).toEqual([]);
  });

  it('leaves out a ball with nothing of its part joining it, and keeps every other connection as it is', () => {
    const bar: FlatConnector = { kind: 'bar', at: [40, 0, 0], axis: [0, 1, 0], length: 8, outward: 0, across: 1 };
    expect(ballStems([ball('towball', [0, 0, 0], 8), bar], sphere([0, 0, 0], 8))).toEqual([bar]);
  });

  it('places a Technic ball by its own radius', () => {
    const drawn = [...sphere([0, 0, 0], TECHNIC_BALL_RADIUS), ...neck([0, 0, 0], -30, -10, 4)];
    const [stemmed] = ballStems([ball('technicball', [0, 0, 0], TECHNIC_BALL_RADIUS)], drawn);
    expect(rounded(stemmed?.axis ?? [0, 0, 0])).toEqual([-1, 0, 0]);
  });
});
