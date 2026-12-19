/**
 * Checks ball joints against the real LDraw library: the balls the build
 * finds on parts, each pointing along its stem (balls.ts), and the sockets
 * set by hand (ballJoints.ts), each where a ball sits in its part, facing
 * out of its mouth.
 *
 * Opt-in because it needs the library on disk:
 *   LDRAW_DIR=/path/to/ldraw bun test verify
 */
import { describe, expect, it } from 'bun:test';
import { BALL_SOCKETS } from './ballJoints.ts';
import type { FlatConnector } from './connectors.ts';
import type { FlatTriangle } from './flatten.ts';
import { normalizeName } from './library.ts';
import { connectionsOf, joinsOf, library, reach, together, trianglesOf, wallAt, withModel } from './libraryShapes.verify.ts';
import { parseLDraw, type V3 } from './parse.ts';

const LDRAW_DIR = process.env['LDRAW_DIR'];
const BALLS: readonly FlatConnector['kind'][] = ['towball', 'technicball', 'ball16', 'ball18', 'ball19'];
const SOCKETS: readonly FlatConnector['kind'][] = ['towsocket', 'technicsocket', 'socket16', 'socket18', 'socket19'];

const round = (v: number): number => Math.round(v * 100) / 100 + 0;
const shown = (v: V3): string => v.map(round).join(',');
/** A part's connections of these kinds: each its kind, where it is and the way it points. */
const listed = (file: string, kinds: readonly FlatConnector['kind'][]): string[] =>
  connectionsOf(file)
    .filter((c) => kinds.includes(c.kind))
    .map((c) => `${c.kind} ${shown(c.at)} ${shown(c.axis)}`);

const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The point of a face nearest a point (Ericson, Real-Time Collision Detection, 5.1.5). */
const nearestOn = (p: V3, { a, b, c }: FlatTriangle): V3 => {
  const [ab, ac, ap] = [minus(b, a), minus(c, a), minus(p, a)];
  const [d1, d2] = [dot(ab, ap), dot(ac, ap)];
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = minus(p, b);
  const [d3, d4] = [dot(ab, bp), dot(ac, bp)];
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return plus(a, times(ab, d1 / (d1 - d3)));
  const cp = minus(p, c);
  const [d5, d6] = [dot(ab, cp), dot(ac, cp)];
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return plus(a, times(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return plus(b, times(minus(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const scale = 1 / (va + vb + vc);
  return plus(a, plus(times(ab, vb * scale), times(ac, vc * scale)));
};

/** Ways out from a point, spread evenly over a sphere. */
const WAYS: readonly V3[] = Array.from({ length: 300 }, (_, i): V3 => {
  const y = 1 - (2 * (i + 0.5)) / 300;
  const across = Math.sqrt(1 - y * y);
  const turn = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(turn) * across, y, Math.sin(turn) * across];
});

/** How far a part's faces are from the surface of a ball there, where they come nearest: below 0 where they come into it. */
const gapAt = (at: V3, radius: number, faces: readonly FlatTriangle[]): number =>
  Math.min(...faces.map((t) => Math.hypot(...minus(nearestOn(at, t), at)))) - radius;
/** A number, and where it is not between `low` and `high`, that it is not. */
const within = (value: number, low: number, high: number): string => `${round(value)}${value >= low && value <= high ? '' : ` not in ${low}..${high}`}`;

/**
 * A ball in a socket, and the part round it: how far the part is from
 * the ball where it comes nearest; how much nearer it would come, the
 * ball pushed half an LDU further in; whether a ray straight out of the
 * mouth meets nothing; and of the ways out past the faces round the ball,
 * how they line up with the mouth on the whole (1: all out of it), and
 * how near the socket's line they lie (1: all along it, either way).
 */
const seated = (file: string, socket: FlatConnector) => {
  const radius = socket.length / 2;
  const faces = trianglesOf(file).filter((t) => [t.a, t.b, t.c].some((p) => Math.hypot(...minus(p, socket.at)) < radius + 30));
  const gap = gapAt(socket.at, radius, faces);
  const ways = WAYS.filter((way) => reach(socket.at, way, faces) > radius + 3);
  const out = ways.reduce<V3>(plus, [0, 0, 0]);
  return {
    gap,
    deeper: gap - gapAt(minus(socket.at, times(socket.axis, 0.5)), radius, faces),
    mouthOpen: reach(socket.at, socket.axis, faces) === Infinity,
    outOfMouth: dot(out, socket.axis) / (Math.hypot(...out) || 1),
    alongLine: ways.reduce((sum, way) => sum + Math.abs(dot(way, socket.axis)), 0) / (ways.length || 1),
  };
};

/** The files a file is drawn from, itself among them, by the names the build keys them by. */
const filesIn = (file: string, seen: ReadonlySet<string> = new Set()): ReadonlySet<string> => {
  const name = normalizeName(file);
  if (seen.has(name)) return seen;
  return parseLDraw(library.read(name)?.text ?? '').reduce<ReadonlySet<string>>(
    (known, line) => (line.kind === 'ref' ? filesIn(line.file, known) : known),
    new Set([...seen, name]),
  );
};

/** Parts with round sockets, and how many each has. Open fittings are checked against their own shapes below. */
const WITH_SOCKETS: Readonly<Record<string, number>> = {
  // towball sockets, and Joint-8 ones: friction and square, on a blaster, bores in plates, an arm piece, a steering arm, a locking
  // hinge, and the rings of steering links
  ...{ '14418.dat': 1, '23922.dat': 1, '98263.dat': 1, '3730.dat': 1, '3491.dat': 1, '3183a.dat': 1, '3183b.dat': 1, '3183c.dat': 1 },
  ...{ '3613.dat': 1, '6571.dat': 2, '30396.dat': 1, '2739a.dat': 2, '4514.dat': 2, '32005.dat': 2, '32293.dat': 2 },
  // Technic ball sockets: a connector block, connectors with and without a rubber insert, the bricks with a socket, Constraction
  // connectors and limbs, feet
  ...{ '32172.dat': 1, '47326.dat': 1, '47325.dat': 1, '57910.dat': 1, '62712.dat': 1, '92013.dat': 1, '67696.dat': 1 },
  ...{ '60176.dat': 1, '61053.dat': 2, '32174.dat': 1, '47296.dat': 2, '89650.dat': 2, '50898.dat': 2, '90617.dat': 1, '98565.dat': 2 },
  ...{ '67695.dat': 1, '93571.dat': 1, '41668.dat': 1, '32475.dat': 1, '62386.dat': 1 },
  // the half-pipe on a 2 × 4 plate, an 18 mm castor socket and a 19 mm socket
  ...{ '3779.dat': 1, '92911.dat': 1, '39370.dat': 1 },
};

describe.skipIf(!LDRAW_DIR)('ball joints in the LDraw library', () => {
  it('finds the balls of towballs and ball joints, each pointing along its stem', () => {
    // plates with a towball on an end, pointing back along the plate; a Technic axle's and a pin's, along it
    expect(listed('3184.dat', BALLS)).toEqual(['towball 0,4,-28 0,0,1']);
    expect(listed('3731.dat', BALLS)).toEqual(['towball 0,4,-40 0,0,1']);
    expect(listed('2736.dat', BALLS)).toEqual(['towball -12,0,0 1,0,0']);
    expect(listed('6628.dat', BALLS)).toEqual(['towball -10,0,0 1,0,0']);
    // Joint-8 balls, LDraw's primitive for them, one on each end of a plate
    expect(listed('3170.dat', BALLS)).toEqual(['towball -30,4,0 1,0,0', 'towball 30,4,0 -1,0,0']);
    // a ball on a neck that starts at its centre (a trailer's), one on a hook's shank, and a suspension arm's
    expect(listed('817.dat', BALLS)).toEqual(['towball 0,-8,-138 0,0,1']);
    expect(listed('30395.dat', BALLS)).toEqual(['towball 0,0,0 0,1,0']);
    expect(listed('6572.dat', BALLS)).toEqual(['towball 0,0,-40 0,0,1']);
    // Technic ball joints: on an angled liftarm, a ball with a blind axle hole (its stem the hole's way, with a print on it or not),
    // and the end of a Constraction limb
    expect(listed('50923.dat', BALLS)).toEqual(['technicball 20,0,-20 -0.71,0,0.71']);
    expect(listed('32474.dat', BALLS)).toEqual(['technicball 0,0,0 0,1,0']);
    expect(listed('32474p01.dat', BALLS)).toEqual(['technicball 0,0,0 0,1,0']);
    // the middle balls of Constraction limbs and a connector, held on both sides: the same ball points the same way in each, however
    // the faces about it lean by a hair; the straight limbs have a ball at their end besides
    expect(listed('90608.dat', BALLS)).toEqual(['technicball 0,0,-50 0,0,1', 'technicball 0,0,-10 0,0,1']);
    expect(listed('90609.dat', BALLS)).toEqual(['technicball 0,0,-40 0,0,1', 'technicball 0,0,0 0,0,1']);
    expect(listed('90616.dat', BALLS)).toEqual(['technicball 0,0,-10 0,0,1']);
    expect(listed('90617.dat', BALLS)).toEqual(['technicball 0,0,0 0,0,1']);
    expect(listed('90622.dat', BALLS)).toEqual(['technicball 0,0,0 0,0,1']);
    // Constraction torsos: of the four balls in a row across the top, the two held on both sides point the same way, and those at the
    // ends inward along their stems
    expect(listed('90623.dat', BALLS)).toEqual([
      ...['technicball -80,0,0 1,0,0', 'technicball -40,0,0 1,0,0', 'technicball -40,160,0 1,0,0', 'technicball 0,-40,0 0,1,0'],
      ...['technicball 0,100,0 0,0,-1', 'technicball 40,0,0 1,0,0', 'technicball 40,160,0 -1,0,0', 'technicball 80,0,0 -1,0,0'],
    ]);
    expect(listed('90625.dat', BALLS)).toEqual([
      ...['technicball -80,0,0 1,0,0', 'technicball -40,0,0 1,0,0', 'technicball -40,120,0 1,0,0', 'technicball 0,-40,0 0,1,0'],
      ...['technicball 0,60,0 0,0,-1', 'technicball 40,0,0 1,0,0', 'technicball 40,120,0 -1,0,0', 'technicball 80,0,0 -1,0,0'],
    ]);
    // a ball with an axle hole through it, along the hole
    expect(listed('53585.dat', BALLS)).toEqual(['technicball 0,0,0 0,1,0']);
    // balls of the other sizes, whole balls set at their middles: a 16.5 mm Bionicle ball, an 18 mm steel ball, a 19 mm ball
    expect(listed('54821.dat', BALLS)).toEqual(['ball16 0,0,0 0,-1,0']);
    expect(listed('99948.dat', BALLS)).toEqual(['ball18 0,0,0 0,-1,0']);
    expect(listed('52629.dat', BALLS)).toEqual(['ball19 0,0,0 0,-1,0']);
  });

  it('leaves out domes and a ball shut in all round', () => {
    // a domed cylinder's top, and the inside of a boat mast base's top
    for (const file of ['58176.dat', '4844b.dat']) expect(`${file} ${listed(file, BALLS).length}`).toBe(`${file} 0`);
  });

  it('finds the beam’s faceted ball once, between its supports and round the middle of its three pin holes', () => {
    const file = '98577.dat';
    expect(listed(file, BALLS)).toEqual(['technicball 0,0,0 0,0,1']);
    expect(listed(file, ['pinhole'])).toEqual(['pinhole 0,0,-20 0,1,0', 'pinhole 0,0,0 0,1,0', 'pinhole 0,0,20 0,1,0']);
    const ball = connectionsOf(file).find((c) => c.kind === 'technicball');
    if (!ball) throw new Error('missing beam ball');
    const points = trianglesOf(file).flatMap((t) => [t.a, t.b, t.c]);
    const onBall = points.filter((p) => Math.abs(Math.hypot(...minus(p, ball.at)) - ball.length / 2) < 0.1);
    expect(new Set(onBall.map(shown)).size).toBeGreaterThan(80);
    expect(Math.max(...points.map(([x]) => x))).toBeCloseTo(ball.length / 2, 2);
    // The other beams turn the same subfile both ways.
    for (const other of ['98590.dat', '24010.dat', '24190.dat']) {
      expect(listed(other, BALLS).filter((entry) => entry.startsWith('technicball 0,40,0 '))).toEqual(['technicball 0,40,0 0,1,0']);
    }
  });

  it('fits a shell over the beam with both ends of the beam clear of its jaws', () => {
    // The socket clips on from the side. Both supports pass between its jaws, along the shell's Y.
    for (const file of ['90636.dat', '90638.dat', '90639.dat', '90640.dat', '90641.dat', '90650.dat', '90652.dat']) {
      expect(listed(file, SOCKETS)).toEqual(['technicsocket 0,0,0 0,1,0']);
    }
    // The shoulder and breastplate use the same socket twice, one mirrored.
    for (const [file, x] of [['90649.dat', 40], ['98604.dat', 80]] as const) {
      expect(listed(file, SOCKETS)).toEqual([`technicsocket -${x},0,0 1,0,0`, `technicsocket ${x},0,0 -1,0,0`]);
    }
    const shell = '90641.dat';
    const socket = connectionsOf(shell).find((c) => c.kind === 'technicsocket');
    if (!socket) throw new Error('missing shell socket');
    const { gap, deeper, mouthOpen } = seated(shell, socket);
    expect(gap).toBeGreaterThan(-0.75);
    expect(gap).toBeLessThan(0);
    expect(deeper).toBeGreaterThan(0.1);
    expect(mouthOpen).toBe(true);
    expect(reach(socket.at, times(socket.axis, -1), trianglesOf(shell))).toBe(Infinity);
    const assembly = withModel('beam.ldr', '1 16 0 0 0 1 0 0 0 0 1 0 -1 0 98577.dat\n1 16 0 0 0 1 0 0 0 1 0 0 0 1 90641.dat');
    expect(together(joinsOf('beam.ldr', assembly), 'technicball', 'technicsocket', true)).toBe(1);
  });

  it('centres a towball between the street sweeper’s two pierced prongs and against the back stop', () => {
    const file = '2578a.dat';
    expect(listed(file, SOCKETS)).toEqual(['towsocket 0,0,0 0,0,1']);
    const socket = connectionsOf(file).find((c) => c.kind === 'towsocket');
    if (!socket) throw new Error('missing brush holder socket');
    // The rigid mesh shows the prongs at rest, 12 LDU apart. Their holes face each other across the gap.
    const holes: FlatConnector = { ...socket, axis: [0, 1, 0] };
    for (const side of [-1, 1]) {
      expect([5, 7, 9, 11, 13].map((s) => wallAt(file, holes, side * s, 3).inwards)).toEqual([0, 1, 1, 1, 0]);
    }
    expect(reach(socket.at, times(socket.axis, -1), trianglesOf(file))).toBe(socket.length / 2);
    expect(reach(socket.at, socket.axis, trianglesOf(file))).toBe(Infinity);
    expect(listed('2578b.dat', SOCKETS)).toEqual([]);
  });

  it('fits four 16.5 mm balls against the floor of the shooter and up the bend of its magazine', () => {
    const [ball] = connectionsOf('54821.dat').filter((c) => c.kind === 'ball16');
    const shooter = '54271.dat';
    const magazine = '53550.dat';
    const sockets = (file: string) => connectionsOf(file).filter((c) => c.kind === 'socket16');
    const bottom = sockets(shooter);
    const above = sockets(magazine).sort((a, b) => b.at[1] - a.at[1]);
    expect(bottom).toHaveLength(1);
    expect(above).toHaveLength(3);
    const [first] = bottom;
    if (!ball || !first) throw new Error('missing ball or shooter socket');
    const radius = ball.length / 2;
    expect(first.length).toBe(ball.length);
    expect(reach(first.at, [0, 1, 0], trianglesOf(shooter))).toBeCloseTo(radius, 3);
    expect(reach(first.at, first.axis, trianglesOf(shooter))).toBe(Infinity);
    // The magazine's axle goes from Y = 30 to 50, down the shooter's hole at Z = -20 from Y = -30.
    const offset: V3 = [0, -60, -20];
    const centres = [first.at, ...above.map((c) => plus(c.at, offset))];
    for (const [i, at] of centres.entries()) {
      const gap = Math.min(gapAt(at, radius, trianglesOf(shooter)), gapAt(minus(at, offset), radius, trianglesOf(magazine)));
      expect(gap).toBeGreaterThanOrEqual(-0.01);
      expect(gap).toBeLessThan(0.5);
      const previous = centres[i - 1];
      if (previous) expect(Math.hypot(...minus(at, previous))).toBeCloseTo(2 * radius, 2);
    }
    for (const socket of above) {
      expect(socket.length).toBe(2 * radius);
      expect(reach(socket.at, socket.axis, trianglesOf(magazine))).toBeGreaterThan(2 * radius);
    }
  });

  it('sets each socket where a ball sits in its part, facing out of its mouth', () => {
    for (const [file, count] of Object.entries(WITH_SOCKETS)) {
      const sockets = connectionsOf(file).filter((c) => SOCKETS.includes(c.kind));
      expect(`${file} ${sockets.length}`).toBe(`${file} ${count}`);
      for (const socket of sockets) {
        const { gap, deeper, mouthOpen, outOfMouth, alongLine } = seated(file, socket);
        const where = `${file} ${shown(socket.at)}`;
        // the ball meets the part, pressing into it no deeper than a friction socket's ribs do, or loose in a socket made for a rubber
        // insert without one; and it is as far in as it goes: pushed further, it would cut into what closes the socket
        expect(`${where} ${within(gap, -0.75, 0.5)}`).toBe(`${where} ${round(gap)}`);
        expect(`${where} ${within(deeper, 0.1, Infinity)}`).toBe(`${where} ${round(deeper)}`);
        // nothing stands in the way straight out of the mouth, and the ways out of the socket lead out of it, on the whole, unless it
        // is a ring, open both ways along its line
        expect(`${where} ${mouthOpen}`).toBe(`${where} true`);
        expect(`${where} ${outOfMouth > 0.7 || (outOfMouth > -0.5 && alongLine > 0.7)}`).toBe(`${where} true`);
      }
    }
    const checked = [...Object.keys(WITH_SOCKETS), '90641.dat', '2578a.dat', '54271.dat', '53550.dat'];
    const drawn = new Set(checked.flatMap((file) => [...filesIn(file)]));
    for (const file of Object.keys(BALL_SOCKETS)) expect(`${file} ${drawn.has(file)}`).toBe(`${file} true`);
  });
});
