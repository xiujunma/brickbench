/**
 * What the checks against the real LDraw library share
 * (library.verify.test.ts, figures.verify.test.ts): the library in
 * LDRAW_DIR, its parts' connections as the build finds them, and what their
 * drawings show: the lines their round surfaces turn about, and which way
 * the surfaces a bar's radius from a joint's line face, the inside of a
 * clip or a rod. Test support for the opt-in checks: nothing here reads
 * the library until a check asks.
 */
import { partConnections } from './bare.ts';
import { allConnectors, type FlatConnector } from './connectors.ts';
import { Flattener, type FlatTriangle } from './flatten.ts';
import { directorySource, memorySource, type LibrarySource } from './library.ts';
import { meet } from './lineRays.ts';
import { parseLDraw, type Transform, type V3 } from './parse.ts';

export const library: LibrarySource = directorySource(process.env['LDRAW_DIR'] ?? '');
export const flattener = new Flattener(library);

/** Distance to the first face along a unit ray, or Infinity when the ray misses the part. */
export const reach = (from: V3, way: V3, faces: readonly FlatTriangle[]): number =>
  faces.reduce((nearest, t) => Math.min(nearest, meet(from, way, t)?.far ?? Infinity), Infinity);

/** A source with LDraw's files, and one more of our own on top. */
export const withModel = (name: string, text: string): LibrarySource => {
  const extra = memorySource({ [name]: text });
  return { read: (file) => extra.read(file) ?? library.read(file) };
};
/** Every connection a file is drawn with, in LDraw's frame: those an assembly's own halves take among them. */
export const joinsOf = (file: string, source: LibrarySource = library): FlatConnector[] => allConnectors(new Flattener(source).flatten(file).connectors);
/** Where another part can plug into a file's part, as the build finds it: its connections, its bars where they are bare. */
export const connectionsOf = (file: string): FlatConnector[] => partConnections(new Flattener(library).flatten(file));
/** The kinds of connection a file's part ends up with. */
export const freeOf = (file: string): string => connectionsOf(file).map((j) => j.kind).join(' ');
/** Pairs of joints of these kinds that sit together (to half an LDraw unit) along one line; pointing the same way along it, when `sameWay`. */
export const together = (joints: readonly FlatConnector[], a: FlatConnector['kind'], b: FlatConnector['kind'], sameWay = false): number =>
  joints
    .filter((j) => j.kind === a)
    .filter((j) =>
      joints.some((k) => {
        const along = j.axis[0] * k.axis[0] + j.axis[1] * k.axis[1] + j.axis[2] * k.axis[2];
        return k.kind === b && Math.hypot(j.at[0] - k.at[0], j.at[1] - k.at[1], j.at[2] - k.at[2]) < 0.5 && (sameWay ? along : Math.abs(along)) > 0.999;
      }),
    ).length;

const ROUND = /^(?:48\\|8\\)?\d+-\d+(?:edge|cyli|cylc|cylo|cyls|disc|ndis|con\d+|ring\d*|chrd|tndis|sphe)\.dat$/i;
const STUDS = /^(?:48\\|8\\)?stu/i;
/** One LDraw reference inside another: where the inner one lands. */
const compose = (p: Transform, c: Transform): Transform => {
  const [a, b, cc, d, e, f, g, h, i] = p.m;
  const [A, B, C, D, E, F, G, H, I] = c.m;
  const [x, y, z] = c.t;
  return {
    t: [p.t[0] + a * x + b * y + cc * z, p.t[1] + d * x + e * y + f * z, p.t[2] + g * x + h * y + i * z],
    m: [a * A + b * D + cc * G, a * B + b * E + cc * H, a * C + b * F + cc * I, d * A + e * D + f * G, d * B + e * E + f * H, d * C + e * F + f * I, g * A + h * D + i * G, g * B + h * E + i * H, g * C + h * F + i * I],
  };
};
/** A point's line along `axis`, as the point of it nearest the origin, to a hundredth: "x,y,z". */
export const lineThrough = ([x, y, z]: readonly [number, number, number], [ux, uy, uz]: readonly [number, number, number]): string => {
  const along = x * ux + y * uy + z * uz;
  return [x - along * ux, y - along * uy, z - along * uz].map((v) => Math.round(v * 100) / 100 + 0).join(',');
};
/**
 * The lines the round surfaces a file is drawn with turn about, among
 * those along `axis` (of radius `radius` only, when given), the line of
 * the most surfaces first; studs are left out. This is how a pivot is
 * read off a part's drawing.
 */
export const pivotsOf = (file: string, axis: readonly [number, number, number], radius?: number): string[] => {
  const found = new Map<string, number>();
  const walk = (name: string, at: Transform): void => {
    for (const line of parseLDraw(library.read(name)?.text ?? '')) {
      if (line.kind !== 'ref' || STUDS.test(line.file)) continue;
      const placed = compose(at, line.matrix);
      if (!ROUND.test(line.file)) {
        walk(line.file, placed);
        continue;
      }
      const [a, b, , d, e, , g, h] = placed.m;
      if (Math.abs(b * axis[0] + e * axis[1] + h * axis[2]) / Math.hypot(b, e, h) < 0.999) continue;
      if (radius !== undefined && Math.abs(Math.hypot(a, d, g) - radius) > 0.1) continue;
      const key = lineThrough(placed.t, axis);
      found.set(key, (found.get(key) ?? 0) + 1);
    }
  };
  walk(file, { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] });
  return [...found.entries()].sort((p, q) => q[1] - p[1]).map(([line]) => line);
};
export const pivotOf = (file: string, axis: readonly [number, number, number], radius?: number): string | undefined => pivotsOf(file, axis, radius)[0];
/**
 * Which way the surface a file is drawn with faces, `radius` from a
 * joint's line at `s` along it from its middle: above 0 out from the line
 * (a rod), below 0 in towards it (a seat a rod turns in, the inside of a
 * clip); 0 where there is none.
 */
export const facingAt = (file: string, joint: FlatConnector, s: number, radius: number): number => {
  let out = 0;
  for (const { a, b, c } of trianglesOf(file)) {
    const corners = [a, b, c].map((p) => {
      const off = [p[0] - joint.at[0], p[1] - joint.at[1], p[2] - joint.at[2]] as const;
      const along = off[0] * joint.axis[0] + off[1] * joint.axis[1] + off[2] * joint.axis[2];
      return { along, radial: [off[0] - along * joint.axis[0], off[1] - along * joint.axis[1], off[2] - along * joint.axis[2]] as const };
    });
    if (corners.some(({ radial }) => Math.abs(Math.hypot(...radial) - radius) > 0.3)) continue;
    if (Math.min(...corners.map(({ along }) => along)) > s || Math.max(...corners.map(({ along }) => along)) < s) continue;
    const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const];
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    for (const { radial } of corners) out += normal[0] * radial[0] + normal[1] * radial[1] + normal[2] * radial[2];
  }
  return out;
};
/** Whether a file is drawn with a rod at `s` along a joint's line from its middle. */
export const rodAt = (file: string, joint: FlatConnector, s: number, radius = 4): boolean => facingAt(file, joint, s, radius) > 0;

const drawings = new Map<string, readonly FlatTriangle[]>();
/** The triangles a file is drawn with, flattened once. */
export const trianglesOf = (file: string): readonly FlatTriangle[] => {
  const known = drawings.get(file) ?? new Flattener(library).flatten(file).triangles;
  drawings.set(file, known);
  return known;
};
/** How near a bar's radius (4 LDU) a surface must be to count as a bar's or a clip's, in LDU. */
const BAR_SURFACE = 0.12;
/**
 * How much of a turn the surfaces a file is drawn with go round a joint's
 * line, `radius` from it (a bar's, unless given), at `s` along it from its
 * middle: those facing in towards the line (the inside of a clip or a
 * hole) and those facing out from it (a rod), each from 0 to 1.
 */
export const wallAt = (file: string, joint: FlatConnector, s: number, radius = 4): { readonly inwards: number; readonly outwards: number } => {
  const [x, y, z] = joint.axis;
  const side = Math.abs(y) < 0.9 ? ([z, 0, -x] as const) : ([0, -z, y] as const);
  const size = Math.hypot(...side);
  const u = [side[0] / size, side[1] / size, side[2] / size] as const;
  const v = [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]] as const;
  const degrees = { inwards: new Set<number>(), outwards: new Set<number>() };
  for (const { a, b, c } of trianglesOf(file)) {
    const corners = [a, b, c].map((p) => {
      const off = [p[0] - joint.at[0], p[1] - joint.at[1], p[2] - joint.at[2]] as const;
      return { along: off[0] * x + off[1] * y + off[2] * z, pu: off[0] * u[0] + off[1] * u[1] + off[2] * u[2], pv: off[0] * v[0] + off[1] * v[1] + off[2] * v[2] };
    });
    if (corners.some(({ pu, pv }) => Math.abs(Math.hypot(pu, pv) - radius) > BAR_SURFACE)) continue;
    if (Math.min(...corners.map(({ along }) => along)) > s || Math.max(...corners.map(({ along }) => along)) < s) continue;
    const [p, q] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const];
    const normal = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]] as const;
    const [nu, nv] = [normal[0] * u[0] + normal[1] * u[1] + normal[2] * u[2], normal[0] * v[0] + normal[1] * v[1] + normal[2] * v[2]];
    const facing = corners.reduce((sum, { pu, pv }) => sum + nu * pu + nv * pv, 0);
    if (facing === 0) continue;
    // the degrees round the line the triangle covers: from its first corner to its last, the short way round
    const angles = corners.map(({ pu, pv }) => ((Math.atan2(pv, pu) * 180) / Math.PI + 360) % 360).sort((m, n) => m - n) as [number, number, number];
    const gaps = [angles[1] - angles[0], angles[2] - angles[1], angles[0] + 360 - angles[2]];
    const widest = gaps.indexOf(Math.max(...gaps));
    const from = [angles[1], angles[2], angles[0]][widest] ?? 0;
    for (let k = 0; k < Math.round(360 - (gaps[widest] ?? 0)); k++) (facing < 0 ? degrees.inwards : degrees.outwards).add(Math.floor(from + k + 0.5) % 360);
  }
  return { inwards: degrees.inwards.size / 360, outwards: degrees.outwards.size / 360 };
};
/**
 * What a file is drawn with round a joint's line at `s`: 'clip', the
 * inside of one, going half to three quarters of the way round with no
 * rod in it; 'rod', one going all the way round; '-', nothing a bar's
 * radius from the line; or else how much faces in and out.
 */
export const drawnAt = (file: string, joint: FlatConnector, s: number): string => {
  const { inwards, outwards } = wallAt(file, joint, s);
  if (inwards === 0 && outwards === 0) return '-';
  if (outwards === 0 && inwards > 0.45 && inwards < 0.8) return 'clip';
  if (inwards === 0 && outwards > 0.9) return 'rod';
  return `in ${inwards.toFixed(2)} out ${outwards.toFixed(2)}`;
};
/** ... at seven places along it: a third of an LDU beyond each end and inside it, at its middle and near either end. */
export const drawnAlong = (file: string, joint: FlatConnector): string => {
  const half = joint.length / 2;
  return [-half - 0.3, -half + 0.3, -0.8 * half, 0, 0.8 * half, half - 0.3, half + 0.3].map((s) => drawnAt(file, joint, s)).join(' ');
};
/** A clip is drawn as one from end to end and stops there; so is a rod. */
export const AS_CLIP = '- clip clip clip clip clip -';
export const AS_ROD = '- rod rod rod rod rod -';
/** The clips a file's part ends up with, free for a bar. */
export const freeClips = (file: string): FlatConnector[] => connectionsOf(file).filter((c) => c.kind === 'clip');
