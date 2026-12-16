/**
 * Ball joints: a towball, or a ball joint of a towball's size, and the
 * larger ball of a Technic ball joint, a Bionicle's or a Constraction
 * figure's. LDraw draws each ball with sphere primitives, whole or in
 * pieces, a ball's radius across (ballPiece); the pieces about one centre
 * are one ball where they draw most of a sphere, not a dome (ballsOf). Its
 * stem is where its part joins it, told once the part is drawn
 * (ballStems): its axis points from its centre along the stem, as a
 * socket's (set by hand, ballJoints.ts) points out of its mouth, so a ball
 * snapped in at rest has its stem straight out of the socket.
 */
import type { FlatConnector } from './connectors.ts';
import type { FlatTriangle } from './flatten.ts';
import type { Transform, V3 } from './parse.ts';

/** A towball's radius, in LDU, and a ball joint's of the same size (LDraw's Ball Joint-8). */
export const TOWBALL_RADIUS = 8;
/** The radius of a Technic ball joint, in LDU: 10.2 mm across. */
export const TECHNIC_BALL_RADIUS = 12.81;
const BALL_SIZES = [
  { kind: 'towball', radius: TOWBALL_RADIUS },
  { kind: 'technicball', radius: TECHNIC_BALL_RADIUS },
] as const;
/** How far a sphere may be drawn off a ball's radius and still be one, in LDU. */
const RADIUS_SLACK = 0.05;
/** A whole sphere, or a share of one: n-dsphe.dat, in LDraw's usual, hi-res (48\\) or low-res (8\\) primitives. */
const SPHERE = /^(?:48\/|8\/)?(\d+)-(\d+)sphe\.dat$/;
/** How far a sphere may be squashed and still be one: a hundredth of its size. */
const SQUASHED = 0.01;
/** Which way a ball's stem points until its part is drawn: up. */
const UNKNOWN_STEM: V3 = [0, -1, 0];

/** Whether a file is a sphere primitive, or a share of one: a reference to it stands for its own pieces (see ballPiece). */
export function isSphere(file: string): boolean {
  return SPHERE.test(file.replace(/\\/g, '/').toLowerCase());
}

/**
 * A piece of a ball, when a reference draws one: a sphere primitive, or a
 * share of one, as large every way, its surface facing out; `outward` is
 * the share of a sphere it draws, `length` its diameter. Its kind stands
 * until its size tells (ballsOf): a sphere drawn in a file its part scales
 * is a ball's only once scaled. Null for anything else, a sphere inside out
 * (a socket's) included.
 */
export function ballPiece(file: string, matrix: Transform, inverted: boolean): FlatConnector | null {
  const sphere = SPHERE.exec(file.replace(/\\/g, '/').toLowerCase());
  if (inverted || !sphere) return null;
  const [a, b, c, d, e, f, g, h, i] = matrix.m;
  const sizes: V3 = [Math.hypot(a, d, g), Math.hypot(b, e, h), Math.hypot(c, f, i)];
  const radius = (sizes[0] + sizes[1] + sizes[2]) / 3;
  if (radius === 0 || sizes.some((size) => Math.abs(size - radius) > SQUASHED * radius)) return null;
  return { kind: 'towball', at: matrix.t, axis: UNKNOWN_STEM, length: 2 * radius, outward: Number(sphere[1]) / Number(sphere[2]), across: 1 };
}

/** Pieces of a ball about centres this near are of one ball, in LDU. */
const CENTRE_SLACK = 0.1;

/**
 * The balls a part's pieces of spheres draw (see ballPiece), each once, in
 * the order they come: the pieces about one centre and of one size are one
 * sphere, a ball where it is a towball's size or a Technic ball's. How much
 * of it is drawn is told once its part is (ballStems).
 */
export function ballsOf(pieces: readonly FlatConnector[]): FlatConnector[] {
  const spheres = pieces.reduce<FlatConnector[]>((found, piece) => {
    const same = found.some((one) => Math.abs(one.length - piece.length) <= 2 * RADIUS_SLACK && Math.hypot(...difference(one.at, piece.at)) <= CENTRE_SLACK);
    return same ? found : [...found, piece];
  }, []);
  return spheres.flatMap((sphere): FlatConnector[] => {
    const size = BALL_SIZES.find(({ radius }) => Math.abs(sphere.length / 2 - radius) <= RADIUS_SLACK);
    return size ? [{ kind: size.kind, at: sphere.at, axis: UNKNOWN_STEM, length: sphere.length, outward: 0, across: 1 }] : [];
  });
}

/** The share of a sphere its part draws at least, to be a ball: more than a dome. */
const BALL_SHARE = 0.6;
/** A face lies on a ball's surface when its corners are all this near it, in LDU. */
const ON_SURFACE = 0.3;
/** How far inside a ball's surface LDraw draws a print on it, in LDU: its facets' corners come off the sphere so far. */
const PRINT_DEPTH = 0.6;
/** How far past a ball's surface what joins it is looked for, in LDU: its stem's start. */
const STEM_REACH = 2;
/** How much of what joins a ball must lie to one side of it for that to be its stem: of the most it could. */
const ONE_SIDE = 0.25;
/** How small a face is cut to tell where it lies about a ball: its pieces' corners this near their middles, in LDU. */
const PIECE = 0.5;

/**
 * A part's connections with each ball pointing along its stem (stemOf);
 * a ball of which its part draws no more than a dome (BALL_SHARE), that
 * nothing of its part joins, or that its part joins all round, left out;
 * the others as they are.
 */
export function ballStems(connectors: readonly FlatConnector[], triangles: readonly FlatTriangle[]): FlatConnector[] {
  return connectors.flatMap((connector): FlatConnector[] => {
    if (!BALL_SIZES.some(({ kind }) => kind === connector.kind)) return [connector];
    const stem = drawnShare(connector, triangles) >= BALL_SHARE ? stemOf(connector, triangles) : null;
    return stem ? [{ ...connector, axis: stem }] : [];
  });
}

/** How much of a ball's sphere its part draws: the faces on its surface, of the whole sphere's area. */
function drawnShare(ball: FlatConnector, triangles: readonly FlatTriangle[]): number {
  const radius = ball.length / 2;
  const drawn = triangles.filter((t) => onSurface(ball, t)).reduce((sum, t) => sum + area(t), 0);
  return drawn / (4 * Math.PI * radius * radius);
}

/** Whether a face lies on a ball's surface, its corners all ON_SURFACE of it. */
function onSurface(ball: FlatConnector, t: Corners): boolean {
  return [t.a, t.b, t.c].every((p) => Math.abs(Math.hypot(...difference(p, ball.at)) - ball.length / 2) <= ON_SURFACE);
}

/**
 * The way from a ball's centre along its stem: towards what of its part
 * other than the ball itself lies just outside its surface, within
 * STEM_REACH of it, its neck; where nothing does, towards what lies just
 * inside it, the mouth of a hole into it. Null where there is nothing
 * either, or it lies as much on every side.
 */
function stemOf(ball: FlatConnector, triangles: readonly FlatTriangle[]): V3 | null {
  const radius = ball.length / 2;
  const others = triangles.filter((t) => !ballsOwn(ball, t));
  const neck = pullWithin(ball.at, others, radius, radius + STEM_REACH);
  const { sum, total } = neck.total > 0 ? neck : pullWithin(ball.at, others, radius - STEM_REACH, radius);
  const size = Math.hypot(...sum);
  return total > 0 && size >= ONE_SIDE * total ? [sum[0] / size, sum[1] / size, sum[2] / size] : null;
}

/** Whether a face is the ball's own: on its surface, a print on it drawn a little inside it, or wholly inside it. */
function ballsOwn(ball: FlatConnector, t: Corners): boolean {
  const radius = ball.length / 2;
  const corners = [t.a, t.b, t.c].map((p) => Math.hypot(...difference(p, ball.at)));
  return corners.every((d) => d <= radius + ON_SURFACE && d >= radius - PRINT_DEPTH) || corners.every((d) => d < radius - PRINT_DEPTH);
}

type Corners = Pick<FlatTriangle, 'a' | 'b' | 'c'>;
type Pull = { readonly sum: V3; readonly total: number };
const NO_PULL: Pull = { sum: [0, 0, 0], total: 0 };

/** The faces' pull on a ball's centre between `inner` and `outer` from it: each piece of them there by its area, along the way to it. */
function pullWithin(centre: V3, triangles: readonly Corners[], inner: number, outer: number): Pull {
  return triangles.reduce((pull, t) => plus(pull, pieceOf(centre, t, inner, outer)), NO_PULL);
}

/** A face's pull (see pullWithin), cut into quarters until its pieces are small (PIECE) where they come between `inner` and `outer`. */
function pieceOf(centre: V3, t: Corners, inner: number, outer: number): Pull {
  const middle: V3 = [(t.a[0] + t.b[0] + t.c[0]) / 3, (t.a[1] + t.b[1] + t.c[1]) / 3, (t.a[2] + t.b[2] + t.c[2]) / 3];
  const away = Math.hypot(...difference(middle, centre));
  const reach = Math.max(...[t.a, t.b, t.c].map((p) => Math.hypot(...difference(p, middle))));
  if (away - reach > outer || away + reach < inner) return NO_PULL;
  if (reach > PIECE) return quarters(t).reduce((pull, quarter) => plus(pull, pieceOf(centre, quarter, inner, outer)), NO_PULL);
  if (away < inner || away > outer || away === 0) return NO_PULL;
  const weight = area(t);
  const toward = difference(middle, centre);
  return { sum: [(toward[0] * weight) / away, (toward[1] * weight) / away, (toward[2] * weight) / away], total: weight };
}

function quarters({ a, b, c }: Corners): Corners[] {
  const half = (p: V3, q: V3): V3 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  const [ab, bc, ca] = [half(a, b), half(b, c), half(c, a)];
  return [
    { a, b: ab, c: ca },
    { a: ab, b, c: bc },
    { a: ca, b: bc, c },
    { a: ab, b: bc, c: ca },
  ];
}

function plus(p: Pull, q: Pull): Pull {
  return { sum: [p.sum[0] + q.sum[0], p.sum[1] + q.sum[1], p.sum[2] + q.sum[2]], total: p.total + q.total };
}

function difference(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function area(t: Corners): number {
  const [u, v] = [difference(t.b, t.a), difference(t.c, t.a)];
  return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
}
