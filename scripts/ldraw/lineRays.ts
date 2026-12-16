/**
 * Rays out of the line a part's bar, clip or axle runs along, and where
 * they meet the triangles its part is drawn with, in LDraw units (LDU):
 * the geometry bare.ts tells by where a bar is bare, a clip empty and an
 * axle free, and how far past its ends a part on it may hang off it.
 */
import type { FlatConnector } from './connectors.ts';
import type { FlatTriangle } from './flatten.ts';
import type { V3 } from './parse.ts';

/** Lengths along a line closer than this are one. */
export const SAME = 1e-6;

/** A stretch along a line, from where to where along it, from its middle. */
export interface Stretch {
  readonly from: number;
  readonly to: number;
}

export function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** Two directions square to a unit axis and to each other, to measure the degrees round it from. */
export function across([x, y, z]: V3): readonly [V3, V3] {
  const side: V3 = Math.abs(y) < 0.9 ? [z, 0, -x] : [0, -z, y];
  const size = Math.hypot(...side);
  const u: V3 = [side[0] / size, side[1] / size, side[2] / size];
  return [u, cross([x, y, z], u)];
}

/** How many ways out of a line, square to it, evenly round it, the rays that look round it go along (waysOut). */
export const WAYS_OUT = 16;

/** Where a ray meets a triangle: how far along it; whether it meets its back (it starts inside a solid); whether the triangle is drawn to be seen from both sides, so that it can't tell. */
export interface Hit {
  readonly far: number;
  readonly back: boolean;
  readonly both: boolean;
}

/** The point `s` along a connection's line from its middle. */
export function pointAlong(connector: FlatConnector, s: number): V3 {
  return [connector.at[0] + connector.axis[0] * s, connector.at[1] + connector.axis[1] * s, connector.at[2] + connector.axis[2] * s];
}

/** The triangles that may come within `reach` of a connection's line, between its ends, by their boxes. */
export function nearLine(connector: FlatConnector, triangles: readonly FlatTriangle[], reach: number): FlatTriangle[] {
  const ends = [pointAlong(connector, -connector.length / 2), pointAlong(connector, connector.length / 2)];
  const lo = [0, 1, 2].map((k) => Math.min(...ends.map((e) => e[k] ?? 0)) - reach);
  const hi = [0, 1, 2].map((k) => Math.max(...ends.map((e) => e[k] ?? 0)) + reach);
  return triangles.filter((t) => [0, 1, 2].every((k) => Math.max(t.a[k] ?? 0, t.b[k] ?? 0, t.c[k] ?? 0) >= (lo[k] ?? 0) && Math.min(t.a[k] ?? 0, t.b[k] ?? 0, t.c[k] ?? 0) <= (hi[k] ?? 0)));
}

/** WAYS_OUT ways out of a line, square to it, evenly round it: from the first of the two directions `across` gives, turned on by `offset` of a step. */
export function waysOut(axis: V3, offset = 0): V3[] {
  const [u, v] = across(axis);
  return Array.from({ length: WAYS_OUT }, (_, k) => {
    const angle = (2 * Math.PI * (k + offset)) / WAYS_OUT;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
  });
}

/**
 * How far round from the first direction `across` gives the first way out
 * of a bar's or an axle's line is turned, in steps: a little past half a
 * step, so that the ways meet the round surfaces LDraw draws with sixteen
 * sides to a turn near the middle of a side, clear of the edges between
 * sides, and clear of the diagonal that cuts each side into two triangles,
 * which crosses the middle of the side halfway along it.
 */
export const PHASE = 0.5 + 1 / 97;

/** A line's direction, of its two, with its largest part positive: the same for a bar or an axle whichever way its connection points along it. */
export function oneWay([x, y, z]: V3): V3 {
  const largest = [x, y, z].reduce((most, v) => (Math.abs(v) > Math.abs(most) ? v : most), 0);
  return largest < 0 ? [-x, -y, -z] : [x, y, z];
}

/** How far along a ray from `from`, going `way`, it meets a triangle, and from which side (Hit); null when it misses it. */
export function meet(from: V3, way: V3, t: FlatTriangle): Hit | null {
  const e1 = sub(t.b, t.a);
  const e2 = sub(t.c, t.a);
  const p = cross(way, e2);
  const det = dot(e1, p);
  if (Math.abs(det) < 1e-12) return null;
  const s = sub(from, t.a);
  const u = dot(s, p) / det;
  if (u < 0 || u > 1) return null;
  const q = cross(s, e1);
  const v = dot(way, q) / det;
  if (v < 0 || u + v > 1) return null;
  const far = dot(e2, q) / det;
  return far > SAME ? { far, back: !t.doubleSided && dot(cross(e1, e2), way) > 0, both: t.doubleSided } : null;
}

/** A triangle near a connection's line, and where along it, from its middle, its corners lie. */
export interface Near {
  readonly t: FlatTriangle;
  readonly along: readonly number[];
  readonly from: number;
  readonly to: number;
}

/** The triangles that may come within `reach` of a connection's line (nearLine), with where they lie along it. */
export function nearAlong(line: FlatConnector, triangles: readonly FlatTriangle[], reach: number): Near[] {
  return nearLine(line, triangles, reach).map((t) => {
    const along = [t.a, t.b, t.c].map((p) => dot(sub(p, line.at), line.axis));
    return { t, along, from: Math.min(...along), to: Math.max(...along) };
  });
}

/** The triangles given that a way out square to the line, at `s` along it, can meet: those across it there. */
export function acrossAt(near: readonly Near[], s: number): FlatTriangle[] {
  return near.filter((n) => n.from <= s && n.to >= s).map((n) => n.t);
}

/** A stretch along a line, and whether its part closes round the line there: holds it, or leaves no room round it. */
export interface Run extends Stretch {
  readonly closed: boolean;
}

/**
 * A connection's line in runs, from its middle, closed or not as `isClosed`
 * finds it at each one's middle, given the triangles across the line there:
 * cut where a triangle near it starts, ends or turns, and into steps no
 * longer than `step`. Runs alike in a row are one.
 */
export function runsAlong(line: FlatConnector, near: readonly Near[], isClosed: (at: V3, crossing: readonly FlatTriangle[]) => boolean, step = Infinity): Run[] {
  const half = line.length / 2;
  const corners = [...new Set([-half, half, ...near.flatMap((n) => n.along).filter((s) => s > -half && s < half)])].sort((a, b) => a - b);
  const cuts = corners.flatMap((s, k) => [...between(corners[k - 1] ?? s, s, step), s]);
  return cuts.slice(1).reduce<Run[]>((runs, to, k) => {
    const from = cuts[k] ?? to;
    if (to - from < SAME) return runs;
    const middle = (from + to) / 2;
    const closed = isClosed(pointAlong(line, middle), acrossAt(near, middle));
    const last = runs.at(-1);
    return last && last.closed === closed && from - last.to <= SAME ? [...runs.slice(0, -1), { ...last, to }] : [...runs, { from, to, closed }];
  }, []);
}

/** The places between `from` and `to` that cut the stretch between them into equal steps no longer than `step`. */
function between(from: number, to: number, step: number): number[] {
  const count = Math.ceil((to - from) / step - SAME);
  return Array.from({ length: Math.max(0, count - 1) }, (_, k) => from + ((to - from) * (k + 1)) / count);
}
