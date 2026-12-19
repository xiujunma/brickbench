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

/** The share of a sphere its part draws at least, to be a ball: more than a dome. A hole through a ball takes the poles, so a through ball draws a little less than three fifths. */
const BALL_SHARE = 0.55;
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
 * the others as they are. The shared drawing of the pierced beam ball
 * gives both the ball and the line of its supports.
 */
export function ballStems(connectors: readonly FlatConnector[], triangles: readonly FlatTriangle[]): FlatConnector[] {
  return connectors.flatMap((connector): FlatConnector[] => {
    if (!BALL_SIZES.some(({ kind }) => kind === connector.kind)) return [connector];
    // A pin hole and two supports can leave less than BALL_SHARE of a known ball exposed (98577).
    if (connector.throughBall) return [{ ...connector, axis: throughAxis(connector.axis) }];
    const share = drawnShare(connector, triangles);
    if (share < BALL_SHARE) return [];
    const stem = stemOf(connector, triangles);
    if (stem) return [{ ...connector, axis: stem }];
    // A hand-set ball may already point along a hole that doesn't pick a line of its own (90623).
    const unset = connector.axis[0] === 0 && connector.axis[1] === -1 && connector.axis[2] === 0;
    return unset ? [] : [connector];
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
 * inside it, the mouth of a hole into it. Where that lies as much on two
 * opposite sides (a ball held in a fork, a hole through the ball), along
 * the line those two sides make. Null where there is nothing, or it lies
 * as much on every side.
 */
function stemOf(ball: FlatConnector, triangles: readonly FlatTriangle[]): V3 | null {
  const radius = ball.length / 2;
  const others = triangles.filter((t) => !ballsOwn(ball, t));
  const neck = pullWithin(ball.at, others, radius, radius + STEM_REACH);
  const pull = neck.total > 0 ? neck : pullWithin(ball.at, others, radius - STEM_REACH, radius);
  const size = Math.hypot(...pull.sum);
  if (pull.total > 0 && size >= ONE_SIDE * pull.total) return [pull.sum[0] / size, pull.sum[1] / size, pull.sum[2] / size];
  return alongBothSides(pull);
}

/** Whether a face is the ball's own: on its surface, a print on it drawn a little inside it, or wholly inside it. */
function ballsOwn(ball: FlatConnector, t: Corners): boolean {
  const radius = ball.length / 2;
  const corners = [t.a, t.b, t.c].map((p) => Math.hypot(...difference(p, ball.at)));
  return corners.every((d) => d <= radius + ON_SURFACE && d >= radius - PRINT_DEPTH) || corners.every((d) => d < radius - PRINT_DEPTH);
}

type Corners = Pick<FlatTriangle, 'a' | 'b' | 'c'>;
/** A pull on a centre, and how it is spread: the second moments of its directions, so two opposite sides can be told from a part all round. */
type Pull = {
  readonly sum: V3;
  readonly total: number;
  readonly xx: number;
  readonly yy: number;
  readonly zz: number;
  readonly xy: number;
  readonly xz: number;
  readonly yz: number;
};
const NO_PULL: Pull = { sum: [0, 0, 0], total: 0, xx: 0, yy: 0, zz: 0, xy: 0, xz: 0, yz: 0 };
/** How much of a balanced pull must lie on one line for that to be the stem: of the most it could. A fork's two sides do; a ball shut in all round does not. */
const ONE_LINE = 0.65;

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
  const [x, y, z] = [toward[0] / away, toward[1] / away, toward[2] / away];
  return {
    sum: [x * weight, y * weight, z * weight],
    total: weight,
    xx: x * x * weight,
    yy: y * y * weight,
    zz: z * z * weight,
    xy: x * y * weight,
    xz: x * z * weight,
    yz: y * z * weight,
  };
}

/**
 * How near nothing a part of a line's way is that counts as none (see
 * throughAxis): the faces LDraw draws a part with leave a line that runs along an
 * axis as much as a thousandth or so off it, one way or the other.
 */
const NONE_ALONG = 1e-2;

/** Which way a line through a ball points: the way with a positive part on Y, then on Z, then on X, a part nearer nothing than NONE_ALONG counting as none. */
function throughAxis(v: V3): V3 {
  const first = [v[1], v[2], v[0]].find((part) => Math.abs(part) > NONE_ALONG) ?? 0;
  return first < 0 ? [-v[0], -v[1], -v[2]] : v;
}

/**
 * The line a pull makes when it is balanced, two sides of the ball and not
 * all round it: the way the pull is spread most (its second moments), when
 * that is most of it. Its sign is throughAxis's, so a hole through a ball points
 * the same way each time, however the faces about it lean by a hair.
 */
function alongBothSides(pull: Pull): V3 | null {
  if (pull.total <= 0) return null;
  let v: V3 = [pull.xx, pull.yy, pull.zz];
  if (Math.hypot(...v) === 0) v = [1, 0, 0];
  for (let i = 0; i < 16; i++) {
    const next: V3 = [
      pull.xx * v[0] + pull.xy * v[1] + pull.xz * v[2],
      pull.xy * v[0] + pull.yy * v[1] + pull.yz * v[2],
      pull.xz * v[0] + pull.yz * v[1] + pull.zz * v[2],
    ];
    const size = Math.hypot(...next);
    if (size === 0) return null;
    v = [next[0] / size, next[1] / size, next[2] / size];
  }
  const along = pull.xx * v[0] * v[0] + pull.yy * v[1] * v[1] + pull.zz * v[2] * v[2] + 2 * (pull.xy * v[0] * v[1] + pull.xz * v[0] * v[2] + pull.yz * v[1] * v[2]);
  if (along < ONE_LINE * pull.total) return null;
  return throughAxis(v);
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
  return {
    sum: [p.sum[0] + q.sum[0], p.sum[1] + q.sum[1], p.sum[2] + q.sum[2]],
    total: p.total + q.total,
    xx: p.xx + q.xx,
    yy: p.yy + q.yy,
    zz: p.zz + q.zz,
    xy: p.xy + q.xy,
    xz: p.xz + q.xz,
    yz: p.yz + q.yz,
  };
}

function difference(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function area(t: Corners): number {
  const [u, v] = [difference(t.b, t.a), difference(t.c, t.a)];
  return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
}
