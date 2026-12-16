import { describe, expect, it } from 'bun:test';
import { bareBars, emptyClips, freeAxles, partConnections, pastEnds, roomyBars } from './bare.ts';
import type { FlatConnector } from './connectors.ts';
import type { FlatTriangle } from './flatten.ts';
import type { V3 } from './parse.ts';

interface Round {
  /** From where to where along Y it is drawn. */
  readonly y0: number;
  readonly y1: number;
  readonly radius?: number;
  /** Facing in towards its line, as the inside of a clip or a hole does; out from it, as a rod does, when not. */
  readonly inwards?: boolean;
  /** How much of a turn round it goes, from +X. */
  readonly turn?: number;
  /** Where its line is, across Y. */
  readonly x?: number;
  readonly z?: number;
  /** Drawn without a facing (BFC not certified): seen from both sides. */
  readonly doubleSided?: boolean;
}

const SIDES = 16;

/** A round surface about a line along Y, in flat sides with their corners on the circle, as LDraw's cylinder primitives are. */
function round({ y0, y1, radius = 4, inwards = false, turn = 1, x = 0, z = 0, doubleSided = false, sides = SIDES }: Round & { readonly sides?: number }): FlatTriangle[] {
  const steps = Math.round(sides * turn);
  const corner = (k: number, y: number): V3 => {
    const angle = (2 * Math.PI * k) / sides;
    return [x + radius * Math.cos(angle), y, z + radius * Math.sin(angle)];
  };
  return Array.from({ length: steps }, (_, k) => {
    const [p0, p1, p2, p3] = [corner(k, y0), corner(k + 1, y0), corner(k + 1, y1), corner(k, y1)];
    const quad: [V3, V3, V3][] = inwards ? [[p0, p1, p2], [p0, p2, p3]] : [[p0, p3, p2], [p0, p2, p1]];
    return quad.map(([a, b, c]) => ({ a, b, c, color: 16, doubleSided, stud: false }));
  }).flat();
}

/** A point turned half round the Y axis. */
const flip = ([x, y, z]: V3): V3 => [-x, y, -z];

/** A point turned about the Y axis, from +X towards +Z, by the angle whose cosine and sine are given. */
const turn = ([x, y, z]: V3, c: number, s: number): V3 => [c * x - s * z, y, s * x + c * z];

/** A point of a round surface about Y moved out to `radius` where it is at height `y`: one way of drawing a cone. */
const widen = ([x, y, z]: V3, radius: number, at: number): V3 => {
  if (y !== at) return [x, y, z];
  const size = Math.hypot(x, z);
  return [(x / size) * radius, y, (z / size) * radius];
};

/** How many steps a spring's wire goes round in, once round its line. */
const COIL_STEPS = 32;

/**
 * A spring round a line along Y, as far along it as from y0 to y1: its wire a
 * band `wire` long along the line, `radius` out from it, going round it once
 * every `pitch`.
 */
function coil({ y0, y1, radius, pitch = 10, wire = 1.5 }: { readonly y0: number; readonly y1: number; readonly radius: number; readonly pitch?: number; readonly wire?: number }): FlatTriangle[] {
  const steps = Math.ceil(((y1 - y0 - wire) / pitch) * COIL_STEPS);
  const at = (k: number, up: number): V3 => {
    const angle = (2 * Math.PI * k) / COIL_STEPS;
    return [radius * Math.cos(angle), y0 + (pitch * k) / COIL_STEPS + up, radius * Math.sin(angle)];
  };
  return Array.from({ length: steps }, (_, k): [V3, V3, V3][] => [
    [at(k, 0), at(k + 1, 0), at(k + 1, wire)],
    [at(k, 0), at(k + 1, wire), at(k, wire)],
  ])
    .flat()
    .map(([a, b, c]) => ({ a, b, c, color: 16, doubleSided: false, stud: false }));
}

/** A flat wall along Y from y0 to y1, square to Z, `out` from the line along Y (on its -Z side when negative), 20 across along X. */
function wall(y0: number, y1: number, out: number): FlatTriangle[] {
  const [p0, p1, p2, p3]: [V3, V3, V3, V3] = [[-10, y0, out], [10, y0, out], [10, y1, out], [-10, y1, out]];
  return [
    { a: p0, b: p1, c: p2, color: 16, doubleSided: false, stud: false },
    { a: p0, b: p2, c: p3, color: 16, doubleSided: false, stud: false },
  ];
}

/** A quad as two triangles, the way they face (their normal, (p1 - p0) × (p2 - p0)) out of the solid they close. */
function quad(p0: V3, p1: V3, p2: V3, p3: V3): FlatTriangle[] {
  return [
    { a: p0, b: p1, c: p2, color: 16, doubleSided: false, stud: false },
    { a: p0, b: p2, c: p3, color: 16, doubleSided: false, stud: false },
  ];
}

/** Sixteen points round an upright line at `y`, `radius` out from it, a sixteenth of a turn apart, from +z towards +x. */
function circle(y: number, radius: number): V3[] {
  return Array.from({ length: 17 }, (_, k): V3 => [radius * Math.sin((Math.PI * k) / 8), y, radius * Math.cos((Math.PI * k) / 8)]);
}

/** The mouth of a hole a bar's radius across, at `y`: a ring across the line from there out to `out`, facing down it, towards a bar below. */
function mouth(y: number, out = 10): FlatTriangle[] {
  const [inner, outer] = [circle(y, 4), circle(y, out)];
  return inner.slice(0, 16).flatMap((_, k) => quad(inner[k + 1] as V3, outer[k + 1] as V3, outer[k] as V3, inner[k] as V3));
}

/** A bar's rounded tip at `y`: a cone from the bar's radius there to a point `long` up the line, facing out of it. */
function tip(y: number, long = 4): FlatTriangle[] {
  const ring = circle(y, 4);
  return ring.slice(0, 16).map((p, k) => ({ a: p, b: ring[k + 1] as V3, c: [0, y + long, 0] as V3, color: 16, doubleSided: false, stud: false }));
}

/** A closed box between two corners, its faces facing out of it. */
function block([x0, y0, z0]: V3, [x1, y1, z1]: V3): FlatTriangle[] {
  return [
    ...quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]),
    ...quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]),
    ...quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]),
    ...quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]),
    ...quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]),
    ...quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]),
  ];
}

/** A bar along Y from y0 to y1, as the part's connections give it. */
const bar = (y0: number, y1: number, x = 0): FlatConnector => ({ kind: 'bar', at: [x, (y0 + y1) / 2, 0], axis: [0, 1, 0], length: y1 - y0, outward: 0, across: 1 });

/** An axle along Y from y0 to y1, as the part's connections give it. */
const axle = (y0: number, y1: number, x = 0): FlatConnector => ({ kind: 'axle', at: [x, (y0 + y1) / 2, 0], axis: [0, 1, 0], length: y1 - y0, outward: 0, across: 1 });

/** The outline of an axle as LDraw draws it, its cross's arms 4 wide and their ends 5.6 out, in turn from +X towards +Z. */
const OUTLINE: readonly (readonly [number, number])[] = [
  [5.6, -2], [5.6, 2], [2, 2], [2, 5.6], [-2, 5.6], [-2, 2], [-5.6, 2], [-5.6, -2], [-2, -2], [-2, -5.6], [2, -5.6], [2, -2],
];

/** An axle's own surface from y0 to y1, facing out from its line; facing in, the walls of an axle hole it lies against. */
const cross = (y0: number, y1: number, inwards = false): FlatTriangle[] =>
  OUTLINE.flatMap(([x0, z0], k) => {
    const [x1, z1] = OUTLINE[(k + 1) % OUTLINE.length] ?? [0, 0];
    const [p0, p1, p2, p3]: [V3, V3, V3, V3] = [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]];
    const sides: [V3, V3, V3][] = inwards ? [[p0, p1, p2], [p0, p2, p3]] : [[p0, p3, p2], [p0, p2, p1]];
    return sides.map(([a, b, c]) => ({ a, b, c, color: 16, doubleSided: false, stud: false }));
  });

/** Each bar and axle as where it starts and ends along Y. */
const stretches = (connectors: readonly FlatConnector[]): string[] =>
  connectors.map((c) => (c.kind === 'bar' || c.kind === 'axle' ? `${Math.round((c.at[1] - c.length / 2) * 100) / 100 + 0}..${Math.round((c.at[1] + c.length / 2) * 100) / 100 + 0}` : c.kind));

describe('where a bar is bare', () => {
  it('keeps a bar drawn all the way round with nothing about it whole', () => {
    expect(bareBars([bar(0, 40)], round({ y0: 0, y1: 40 }))).toEqual([bar(0, 40)]);
  });

  it('cuts a bar where a clip or a hole wraps round it, at the clip’s ends', () => {
    const rod = round({ y0: 0, y1: 40 });
    // a clip's inside, five eighths of a turn, round its middle: a bar either side of it
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 16, y1: 24, inwards: true, turn: 5 / 8 })]))).toEqual(['0..16', '24..40']);
    // a hole all the way round one end of it
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 0, y1: 10, inwards: true })]))).toEqual(['10..40']);
    // a little of a turn is enough: nothing else goes round it there
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 30, y1: 40, inwards: true, turn: 2 / 16 })]))).toEqual(['0..30']);
    // and so is a collar round it thinner than a gap in its drawing it would be whole across
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 20, y1: 20.5, inwards: true })]))).toEqual(['0..20', '20.5..40']);
  });

  it('leaves out what is left too short to hold a clip, and bars wrapped from end to end', () => {
    const rod = round({ y0: 0, y1: 40 });
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 4, y1: 12, inwards: true })]))).toEqual(['12..40']);
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 0, y1: 40, inwards: true, turn: 0.75 })]))).toEqual([]);
    // eight long is just long enough
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 8, y1: 40, inwards: true })]))).toEqual(['0..8']);
  });

  it('allows for matrices LDraw writes to a few decimals, which turn a bar a hair shorter or its drawing a hair off its ends', () => {
    // a bar eight long, turned by such a matrix: 7.9999 long, and drawn to its ends
    const short = bar(0, 7.9999);
    expect(bareBars([short], round({ y0: 0, y1: 7.9999 }))).toEqual([short]);
    // its drawing stopping a twentieth of an LDU short of either end still reaches them
    expect(bareBars([bar(0, 40)], round({ y0: 0.05, y1: 39.95 }))).toEqual([bar(0, 40)]);
    // a stretch left a hair under eight long is kept; one a fifth of an LDU under is not
    expect(stretches(bareBars([bar(0, 40)], [...round({ y0: 0, y1: 40 }), ...round({ y0: 7.95, y1: 40, inwards: true })]))).toEqual(['0..7.95']);
    expect(stretches(bareBars([bar(0, 40)], [...round({ y0: 0, y1: 40 }), ...round({ y0: 7.8, y1: 40, inwards: true })]))).toEqual([]);
  });

  it('keeps a bar set shorter than a clip whole where it is bare from end to end, and nothing of it where it is not', () => {
    // a ladder's pivot, four long: a seat as short holds it
    expect(bareBars([bar(0, 4)], round({ y0: 0, y1: 4 }))).toEqual([bar(0, 4)]);
    // half of it in a hole, the rest too short for anything
    expect(bareBars([bar(0, 4)], [...round({ y0: 0, y1: 4 }), ...round({ y0: 2, y1: 4, inwards: true })])).toEqual([]);
  });

  it('keeps only where its own surface is drawn, across gaps in it of no more than an LDU', () => {
    // drawn no further than 30: the rest is inside its part, out of sight
    expect(stretches(bareBars([bar(0, 40)], round({ y0: 0, y1: 30 })))).toEqual(['0..30']);
    expect(stretches(bareBars([bar(0, 40)], [...round({ y0: 0, y1: 20 }), ...round({ y0: 21, y1: 40 })]))).toEqual(['0..40']);
    expect(stretches(bareBars([bar(0, 40)], [...round({ y0: 0, y1: 20 }), ...round({ y0: 22, y1: 40 })]))).toEqual(['0..20', '22..40']);
    expect(bareBars([bar(0, 40)], [])).toEqual([]);
    // a triangle with its corners on one line, as LDraw files sometimes have, is no surface
    const sliver: FlatTriangle = { a: [4, 0, 0], b: [4, 20, 0], c: [4, 40, 0], color: 16, doubleSided: false, stud: false };
    expect(bareBars([bar(0, 40)], [sliver])).toEqual([]);
  });

  it('cuts a bar where its part closes round it a little further out: a bore it runs in, a solid it runs through, a ring on it', () => {
    const rod = round({ y0: 0, y1: 40 });
    // a piston rod in the bore of its cylinder, 8 from its line; a lead buried in a plug's solid body; a stop ring
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 0, y1: 25, inwards: true, radius: 8 })]))).toEqual(['25..40']);
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 20, y1: 40, radius: 6.7 })]))).toEqual(['0..20']);
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 18, y1: 20, radius: 5.5 })]))).toEqual(['0..18', '20..40']);
    // three quarters of the way round closes it; half way leaves room for a clip, as does a bore wider than a hand
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 0, y1: 25, inwards: true, radius: 6, turn: 0.75 })]))).toEqual(['25..40']);
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 0, y1: 25, inwards: true, radius: 6, turn: 0.5 })]))).toEqual(['0..40']);
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...round({ y0: 0, y1: 25, inwards: true, radius: 9 })]))).toEqual(['0..40']);
    // only a round surface about its line closes it, every corner the same way out: not one sloping from 5 out to 8, as a
    // cone's, nor flat faces near it, which would close it or not by how they are cut into triangles
    const cone = round({ y0: 0, y1: 25, inwards: true, radius: 5 }).map((t) => ({ ...t, a: widen(t.a, 8, 0), b: widen(t.b, 8, 0), c: widen(t.c, 8, 0) }));
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...cone]))).toEqual(['0..40']);
    // pieces of one round surface each go part of the way: together they close it
    const halves = [...round({ y0: 0, y1: 25, inwards: true, radius: 8, turn: 0.5 }), ...round({ y0: 0, y1: 25, inwards: true, radius: 8, turn: 0.5 }).map((t) => ({ ...t, a: flip(t.a), b: flip(t.b), c: flip(t.c) }))];
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...halves]))).toEqual(['25..40']);
  });

  it('heeds only surfaces a bar’s radius from its own line that face round it', () => {
    const rod = round({ y0: 0, y1: 40 });
    // a hole wider than a hand round it, the inside of a clip beside it, and half a clip a fifth of an LDU too wide do not touch it
    const near = [...round({ y0: 10, y1: 20, inwards: true, radius: 9 }), ...round({ y0: 10, y1: 20, inwards: true, x: 10 }), ...round({ y0: 10, y1: 20, inwards: true, radius: 4.2, turn: 0.5 })];
    expect(stretches(bareBars([bar(0, 40)], [...rod, ...near]))).toEqual(['0..40']);
    // a ring across its line, the end of a wider part it runs into, faces along it, not round it
    const ring: FlatTriangle = { a: [4, 20, 0], b: [0, 20, 4.05], c: [-4, 20, 0], color: 16, doubleSided: false, stud: false };
    expect(stretches(bareBars([bar(0, 40)], [...rod, ring]))).toEqual(['0..40']);
    // as does the lip of a hole's mouth, sloping, a bar's radius from its line: more along it than in towards it
    const lip: FlatTriangle = { a: [4.1, 20, 0], b: [0, 20, 4.1], c: [2.758, 20.2, 2.758], color: 16, doubleSided: false, stud: false };
    expect(stretches(bareBars([bar(0, 40)], [...rod, lip]))).toEqual(['0..40']);
  });

  it('takes surfaces drawn to be seen from both sides as its own, never as wrapping it', () => {
    expect(stretches(bareBars([bar(0, 40)], round({ y0: 0, y1: 40, doubleSided: true })))).toEqual(['0..40']);
    expect(stretches(bareBars([bar(0, 40)], [...round({ y0: 0, y1: 40 }), ...round({ y0: 10, y1: 20, inwards: true, doubleSided: true })]))).toEqual(['0..40']);
  });

  it('cuts each bar on its own line, in its place among the part’s other connections, from where it starts', () => {
    const clip: FlatConnector = { kind: 'clip', at: [20, 20, 0], axis: [0, 1, 0], length: 8, outward: 0, across: 1 };
    const down: FlatConnector = { ...bar(0, 40, 40), axis: [0, -1, 0] };
    const drawn = [...round({ y0: 0, y1: 40 }), ...round({ y0: 16, y1: 24, inwards: true }), ...round({ y0: 0, y1: 40, x: 40 }), ...round({ y0: 0, y1: 10, inwards: true, x: 40 })];
    const kept = bareBars([bar(0, 40), clip, down], drawn);
    expect(stretches(kept)).toEqual(['0..16', '24..40', 'clip', '10..40']);
    // a bar keeps the way its axis points, and the first of its pieces is the one it starts with
    expect(kept.map((c) => c.axis[1])).toEqual([1, 1, 1, -1]);
    expect(kept[2]).toBe(clip);
  });

  it('gives a part’s connections as the build keeps them: those its own pieces leave free, bars where they are bare', () => {
    // a bar drawn in two pieces, and a hole: an assembly's clip wraps one end of the bar
    const pieces: FlatConnector[] = [bar(0, 20), bar(20, 40), { kind: 'pinhole', at: [40, 0, 0], axis: [0, 1, 0], length: 20, outward: 0, across: 1 }];
    const drawn = [...round({ y0: 0, y1: 40 }), ...round({ y0: 0, y1: 8, inwards: true, turn: 5 / 8 })];
    expect(stretches(partConnections({ connectors: pieces, triangles: drawn }))).toEqual(['pinhole', '8..40']);
  });

  it('measures a bar on a line that runs between the axes', () => {
    // the same bar and clip, turned an eighth of a turn about Z
    const [c, s] = [Math.cos(Math.PI / 4), Math.sin(Math.PI / 4)];
    const turn = ([x, y, z]: V3): V3 => [c * x - s * y, s * x + c * y, z];
    const drawn = [...round({ y0: 0, y1: 40 }), ...round({ y0: 16, y1: 24, inwards: true, turn: 5 / 8 })].map((t) => ({ ...t, a: turn(t.a), b: turn(t.b), c: turn(t.c) }));
    const tilted: FlatConnector = { ...bar(0, 40), at: turn([0, 20, 0]), axis: turn([0, 1, 0]) };
    const kept = bareBars([tilted], drawn);
    expect(kept.map((k) => Math.round(k.length * 100) / 100)).toEqual([16, 16]);
    expect(kept.map((k) => k.at.map((v) => Math.round(v * 100) / 100 + 0))).toEqual([turn([0, 8, 0]), turn([0, 32, 0])].map((p) => p.map((v) => Math.round(v * 100) / 100 + 0)));
  });
});

describe('where a clip has room round a bar', () => {
  const rod = round({ y0: 0, y1: 40 });
  const room = (...drawn: FlatTriangle[][]): string[] => stretches(roomyBars([bar(0, 40)], [...rod, ...drawn.flat()]));

  it('keeps a bar with nothing within a clip’s jaws of it whole, or something on one side of it only', () => {
    expect(roomyBars([bar(0, 40)], rod)).toEqual([bar(0, 40)]);
    // a plate under a handle, its jaws' reach from it: a clip goes on from above
    expect(roomyBars([bar(0, 40)], [...rod, ...wall(0, 40, -6)])).toEqual([bar(0, 40)]);
    // walls either side further out than a clip's jaws reach
    expect(roomyBars([bar(0, 40)], [...rod, ...wall(0, 40, 7), ...wall(0, 40, -7)])).toEqual([bar(0, 40)]);
  });

  it('cuts a bar where it lies in a slot too narrow for a clip’s jaws, as the axles of a brick with train wheels do', () => {
    // a slot 12.2 across from 10 to 30 along it: a clip goes on either side of it
    expect(room(wall(10, 30, 6.1), wall(10, 30, -6.1))).toEqual(['0..10', '30..40']);
    // in the slot from end to end, or with too little of it left out of the slot to hold a clip: nothing of it
    expect(room(wall(0, 40, 6.1), wall(0, 40, -6.1))).toEqual([]);
    expect(room(wall(4, 40, 6.1), wall(4, 40, -6.1))).toEqual([]);
    // as long as the shortest clip or longer, out of the slot, it holds one, shorter as it is than a bar the build finds whole: a
    // cheerleader's pom pom by its handle, the ball round the rest
    expect(room(wall(6, 40, 6.1), wall(6, 40, -6.1))).toEqual(['0..6']);
  });

  it('heeds anything past the bar’s own surface within a clip’s jaws, whichever way it faces', () => {
    // half a shell half an LDU out from the bar, from 10 to 20, facing in or out: a clip goes on either side of it
    expect(room(round({ y0: 10, y1: 20, inwards: true, radius: 4.5, turn: 0.5 }))).toEqual(['0..10', '20..40']);
    expect(room(round({ y0: 10, y1: 20, radius: 4.5, turn: 0.5 }))).toEqual(['0..10', '20..40']);
    // a quarter of a turn of one leaves room: a clip goes round five eighths of one
    expect(room(round({ y0: 10, y1: 20, radius: 5, turn: 0.25 }))).toEqual(['0..40']);
    // its own surface, drawn a hair wide of a bar's radius, is no obstacle
    expect(roomyBars([bar(0, 40)], round({ y0: 0, y1: 40, radius: 4.1 }))).toEqual([bar(0, 40)]);
  });

  it('keeps a bar set shorter than a clip whole only where it has room from end to end', () => {
    // a ladder's pivot, four long, in a slot along half of it
    expect(roomyBars([bar(0, 4)], round({ y0: 0, y1: 4 }))).toEqual([bar(0, 4)]);
    expect(roomyBars([bar(0, 4)], [...round({ y0: 0, y1: 4 }), ...wall(2, 4, 6.1), ...wall(2, 4, -6.1)])).toEqual([]);
  });

  it('cuts each bar on its own line, in its place among the part’s other connections', () => {
    const clip: FlatConnector = { kind: 'clip', at: [40, 20, 0], axis: [0, 1, 0], length: 8, outward: 0, across: 1 };
    const kept = roomyBars([bar(0, 40), clip, bar(0, 40, 80)], [...rod, ...wall(10, 30, 6.1), ...wall(10, 30, -6.1), ...round({ y0: 0, y1: 40, x: 80 })]);
    expect(stretches(kept)).toEqual(['0..10', '30..40', 'clip', '0..40']);
    expect(kept[2]).toBe(clip);
  });

  it('measures the room round a bar on a line that runs between the axes', () => {
    const [c, s] = [Math.cos(Math.PI / 4), Math.sin(Math.PI / 4)];
    const tilt = ([x, y, z]: V3): V3 => [c * x - s * y, s * x + c * y, z];
    const drawn = [...rod, ...wall(10, 30, 6.1), ...wall(10, 30, -6.1)].map((t) => ({ ...t, a: tilt(t.a), b: tilt(t.b), c: tilt(t.c) }));
    const kept = roomyBars([{ ...bar(0, 40), at: tilt([0, 20, 0]), axis: tilt([0, 1, 0]) }], drawn);
    expect(kept.map((k) => Math.round(k.length * 100) / 100)).toEqual([10, 10]);
  });

  it('leaves a part’s bars, as the build keeps them, only where a clip has room round them', () => {
    expect(stretches(partConnections({ connectors: [bar(0, 40)], triangles: [...rod, ...wall(0, 20, 6.1), ...wall(0, 20, -6.1)] }))).toEqual(['20..40']);
  });
});

describe('where a clip is empty', () => {
  /** A clip along Y from 0 to 8, and its inside: five eighths of a turn of a bar's radius, facing in. */
  const clip: FlatConnector = { kind: 'clip', at: [0, 4, 0], axis: [0, 1, 0], length: 8, outward: 0, across: 1 };
  const inside = round({ y0: 0, y1: 8, inwards: true, turn: 5 / 8 });
  const kept = (...drawn: FlatTriangle[][]) => emptyClips([clip], [...inside, ...drawn.flat()]).length;
  /** A flat face across Y at `x`, from y0 to y1, its front towards -X: towards the clip's line, when x is above 0. */
  const fin = (x: number, y0: number, y1: number): FlatTriangle[] => [
    { a: [x, y0, -6], b: [x, y0, 6], c: [x, y1, 6], color: 16, doubleSided: false, stud: false },
    { a: [x, y0, -6], b: [x, y1, 6], c: [x, y1, -6], color: 16, doubleSided: false, stud: false },
  ];

  it('keeps a clip with nothing in it, whatever is round it', () => {
    expect(emptyClips([clip], inside)).toEqual([clip]);
    // its outside, the part it is on beside it, and a hand round it a little wider
    expect(kept(round({ y0: 0, y1: 8, turn: 5 / 8, radius: 6 }), fin(-9, -10, 20), round({ y0: 0, y1: 8, inwards: true, radius: 7 }))).toBe(1);
    // its inside drawn with as few as eight flat sides to a turn, which come in to 3.7 from its line
    expect(emptyClips([clip], round({ y0: 0, y1: 8, inwards: true, turn: 5 / 8, sides: 8 }))).toEqual([clip]);
  });

  it('leaves out a clip its part fills: a rod through it, a handle in it, a rod off its line or part of the way in', () => {
    expect(kept(round({ y0: -10, y1: 18 }))).toBe(0);
    // a screwdriver's handle, thinner than a bar
    expect(kept(round({ y0: -10, y1: 18, radius: 3 }))).toBe(0);
    // a handlebar a rider's hand holds a little off its line
    expect(kept(round({ y0: -10, y1: 18, x: 0.6 }))).toBe(0);
    // a rod that goes no further into it than a quarter of its length
    expect(kept(round({ y0: -10, y1: 2 }))).toBe(0);
    // a rod drawn a tenth of an LDU wider than a bar
    expect(kept(round({ y0: -10, y1: 18, radius: 4.1 }))).toBe(0);
  });

  it('leaves out a clip something pokes into, but not for a stray few of the ways out of it', () => {
    // a fin 2 from its line meets a third of the ways out of it, nearer than 3.5; one 3.6 out, just inside its wall, none
    expect(kept(fin(2, -10, 20))).toBe(0);
    expect(kept(fin(3.6, -10, 20))).toBe(1);
    // a fin 2.5 out, turned to meet four of the sixteen ways out, a quarter of them, fills it
    const [c, s] = [Math.cos(Math.PI / 16), Math.sin(Math.PI / 16)];
    const turned = fin(2.5, -10, 20).map((t) => ({ ...t, a: turn(t.a, c, s), b: turn(t.b, c, s), c: turn(t.c, c, s) }));
    expect(kept(turned)).toBe(0);
    // a sliver 2.5 out, which only one or two of them meet, does not, nor does a fin 3 out, which three of them meet, fewer than a
    // quarter
    expect(kept(round({ y0: -10, y1: 20, radius: 0.5, x: 2.5 }))).toBe(1);
    expect(kept(fin(3, -10, 20))).toBe(1);
  });

  it('tells nothing from surfaces drawn to be seen from both sides, but where they come well inside it', () => {
    expect(kept(round({ y0: -10, y1: 18, doubleSided: true }))).toBe(1);
    expect(kept(round({ y0: -10, y1: 18, radius: 3, doubleSided: true }))).toBe(0);
  });

  it('cuts a bar its part holds in a clip it fills, a little off the clip’s line or at a slant, where the clip holds it', () => {
    // a handlebar, a bar from -10 to 18, that a rider's hand holds 0.7 off its line, and at a slant of 5 degrees
    const handlebar: FlatConnector = { ...bar(-10, 18), at: [0.7, 4, 0] };
    const off = round({ y0: -10, y1: 18, x: 0.7 });
    expect(stretches(partConnections({ connectors: [clip, handlebar], triangles: [...inside, ...off] }))).toEqual(['-10..0', '8..18']);
    const [c, s] = [Math.cos((5 * Math.PI) / 180), Math.sin((5 * Math.PI) / 180)];
    const tilt = ([x, y, z]: V3): V3 => [x, c * (y - 4) - s * z + 4, s * (y - 4) + c * z];
    const slanted: FlatConnector = { ...bar(-10, 18), axis: tilt([0, 5, 0]).map((v, k) => v - ([0, 4, 0][k] ?? 0)) as unknown as V3 };
    const drawn = round({ y0: -10, y1: 18 }).map((t) => ({ ...t, a: tilt(t.a), b: tilt(t.b), c: tilt(t.c) }));
    expect(partConnections({ connectors: [clip, slanted], triangles: [...inside, ...drawn] }).map((k) => `${k.kind} ${Math.round(k.length)}`)).toEqual(['bar 10', 'bar 10']);
    // what the clip leaves of it shorter than a clip goes: a handlebar from -2
    expect(stretches(partConnections({ connectors: [clip, { ...bar(-2, 18), at: [0.7, 8, 0] }], triangles: [...inside, ...round({ y0: -2, y1: 18, x: 0.7 })] }))).toEqual(['8..18']);
    // with a handle filling the clip from its middle on, a bar that crosses the clip's line at one end only, at a slant, and one
    // beside it, through none of it, are left as they are
    const handle = round({ y0: 4, y1: 18, radius: 3 });
    const crossing: FlatConnector = { ...bar(-15, 15), at: [0, 0, 0], axis: [0, Math.SQRT1_2, Math.SQRT1_2] };
    const slant = ([x, y, z]: V3): V3 => [x, Math.SQRT1_2 * (y - z), Math.SQRT1_2 * (y + z)];
    const crossingDrawn = round({ y0: -15, y1: 15 }).map((t) => ({ ...t, a: slant(t.a), b: slant(t.b), c: slant(t.c) }));
    expect(partConnections({ connectors: [clip, crossing], triangles: [...inside, ...handle, ...crossingDrawn] })).toEqual([{ ...crossing, overhang: expect.any(Array) }]);
    const beside = bar(-10, 18, 8);
    expect(stretches(partConnections({ connectors: [clip, beside], triangles: [...inside, ...handle, ...round({ y0: -10, y1: 18, x: 8 })] }))).toEqual(['-10..18']);
  });

  it('keeps every other connection, and leaves the part’s connections as the build keeps them', () => {
    const pin: FlatConnector = { ...clip, kind: 'pin' };
    expect(emptyClips([pin, clip], [...inside, ...round({ y0: -10, y1: 18 })])).toEqual([pin]);
    expect(partConnections({ connectors: [clip, bar(20, 40)], triangles: [...inside, ...round({ y0: -10, y1: 18, radius: 3 }), ...round({ y0: 20, y1: 40 })] }).map((c) => c.kind)).toEqual(['bar']);
  });
});

describe('where an axle is free', () => {
  const rod = cross(0, 40);
  const free = (...drawn: FlatTriangle[][]): string[] => stretches(freeAxles([axle(0, 40)], [...rod, ...drawn.flat()]));

  it('keeps an axle with nothing of its part round it whole, drawn or not', () => {
    expect(freeAxles([axle(0, 40)], rod)).toEqual([axle(0, 40)]);
    expect(freeAxles([axle(0, 40)], [])).toEqual([axle(0, 40)]);
  });

  it('cuts an axle where a hole of its part holds it: a round hole, or an axle hole whose walls it lies against', () => {
    expect(free(round({ y0: 16, y1: 24, inwards: true, radius: 6 }))).toEqual(['0..16', '24..40']);
    expect(free(cross(16, 24, true))).toEqual(['0..16', '24..40']);
    // the counterbored mouth of a pin hole, 8 out, and a hole all along it: nothing is left
    expect(free(round({ y0: 34, y1: 40, inwards: true, radius: 8 }))).toEqual(['0..34']);
    expect(free(round({ y0: 0, y1: 40, inwards: true, radius: 6 }))).toEqual([]);
  });

  it('cuts it where it runs through a solid of its part: a stop on it, a hub drawn without the hole it is in', () => {
    expect(free(round({ y0: 18, y1: 20, radius: 8 }))).toEqual(['0..18', '20..40']);
    expect(free(round({ y0: 30, y1: 40, radius: 15 }))).toEqual(['0..30']);
    // a solid reaching further out than 16 from it is something it runs past, not through
    expect(free(round({ y0: 30, y1: 40, radius: 17 }))).toEqual(['0..40']);
  });

  it('leaves it where its part goes only part of the way round it, or leaves room round it', () => {
    // a wall three quarters of the way round holds it; eleven sixteenths does not
    expect(free(round({ y0: 16, y1: 24, inwards: true, radius: 6, turn: 0.75 }))).toEqual(['0..16', '24..40']);
    expect(free(round({ y0: 16, y1: 24, inwards: true, radius: 6, turn: 11 / 16 }))).toEqual(['0..40']);
    // a bore 9 out leaves room for a bush; one 8 out does not; a hole beside it is not round it
    expect(free(round({ y0: 10, y1: 30, inwards: true, radius: 9 }))).toEqual(['0..40']);
    expect(free(round({ y0: 0, y1: 40, inwards: true, radius: 8 }))).toEqual([]);
    expect(free(round({ y0: 0, y1: 40, inwards: true, radius: 6, x: 20 }))).toEqual(['0..40']);
  });

  it('meets each side of a round wall clear of the diagonal it is cut along, where a drawing may leave a hairline crack', () => {
    // each triangle a hair smaller about its middle: a crack along every edge, and down the middle of every side
    const hairline = (t: FlatTriangle): FlatTriangle => {
      const [mx, my, mz] = [0, 1, 2].map((k) => ((t.a[k] ?? 0) + (t.b[k] ?? 0) + (t.c[k] ?? 0)) / 3) as [number, number, number];
      const pull = ([x, y, z]: V3): V3 => [x + (mx - x) * 0.0002, y + (my - y) * 0.0002, z + (mz - z) * 0.0002];
      return { ...t, a: pull(t.a), b: pull(t.b), c: pull(t.c) };
    };
    expect(free(round({ y0: 16, y1: 24, inwards: true, radius: 6 }).map(hairline))).toEqual(['0..16', '24..40']);
  });

  it('finds the same whichever way an axle’s connection points along it, round a part drawn unevenly round it', () => {
    // a ring drawn with every other one of 32 sides, as some holes are: the ways out meet it as often either way round
    const facets = round({ y0: 16, y1: 24, inwards: true, radius: 6, sides: 32 }).filter((_, k) => Math.floor(k / 2) % 2 === 0);
    const up = freeAxles([axle(0, 40)], [...rod, ...facets]);
    const down = freeAxles([{ ...axle(0, 40), axis: [0, -1, 0] }], [...rod, ...facets]);
    // each lists its pieces from where it starts, so the other way round
    expect(stretches(down).reverse()).toEqual(stretches(up));
  });

  it('looks past what is inside the axle’s own surface: a hollow axle on a steel one', () => {
    expect(free(round({ y0: 0, y1: 40, inwards: true, radius: 2 }), round({ y0: 0, y1: 40, radius: 2 }))).toEqual(['0..40']);
    // and takes for its own an axle drawn a little wider than one, its sixteen flat sides 6.08 from its line and the edges between
    // them 6.2: measured, as every surface is, across the middle of a side
    expect(stretches(freeAxles([axle(0, 40)], round({ y0: 0, y1: 40, radius: 6.2 })))).toEqual(['0..40']);
  });

  it('takes a hold shorter than an LDU and a tenth for none, and leaves out what is left shorter than the thinnest gear', () => {
    // a rim an LDU long where it runs out of its part, or a coil of a spring, does not cut it; an LDU and a quarter does
    expect(free(round({ y0: 20, y1: 21, inwards: true, radius: 6 }))).toEqual(['0..40']);
    expect(free(round({ y0: 20, y1: 21.25, inwards: true, radius: 6 }))).toEqual(['0..20', '21.25..40']);
    // between two holds, three and a half LDU is too short for anything to go on; four, a thin bevel gear's hole, is not
    expect(free(round({ y0: 10, y1: 20, inwards: true, radius: 6 }), round({ y0: 23.5, y1: 30, inwards: true, radius: 6 }))).toEqual(['0..10', '30..40']);
    expect(free(round({ y0: 10, y1: 20, inwards: true, radius: 6 }), round({ y0: 24, y1: 30, inwards: true, radius: 6 }))).toEqual(['0..10', '20..24', '30..40']);
    // two holds less than a tenth of an LDU apart are one, long enough to cut it; a sixth of an LDU apart, each is too short
    const ring = (y0: number) => round({ y0, y1: y0 + 0.8, inwards: true, radius: 6 });
    expect(free(ring(10), ring(10.8001))).toEqual(['0..10', '11.6..40']);
    expect(free(ring(10), ring(10.95))).toEqual(['0..40']);
  });

  it('leaves out a piece its part walls in all along, out of reach though nothing holds it close round it', () => {
    const cap = round({ y0: 25, y1: 28, inwards: true, radius: 6 });
    // a piston rod in its cylinder's bore, 18 out, past the cylinder's cap that holds it: it comes out above the cap
    expect(free(round({ y0: 0, y1: 25, inwards: true, radius: 18 }), cap)).toEqual(['28..40']);
    // the end of an axle in a housing open on one side, its walls within a stud and a half of it three quarters of the way round
    expect(free(round({ y0: 0, y1: 25, inwards: true, radius: 25, turn: 0.75 }), cap)).toEqual(['28..40']);
    // open further round, or its walls further out, it is not walled in; nor where they go along only some of it
    expect(free(round({ y0: 0, y1: 25, inwards: true, radius: 25, turn: 11 / 16 }), cap)).toEqual(['0..25', '28..40']);
    expect(free(round({ y0: 0, y1: 25, inwards: true, radius: 31 }), cap)).toEqual(['0..25', '28..40']);
    expect(free(round({ y0: 5, y1: 25, inwards: true, radius: 18 }), cap)).toEqual(['0..25', '28..40']);
  });

  it('leaves out a piece a spring is wound round all along, however loosely', () => {
    // its wire an LDU and a half thick along the axle, 7.5 out, once round every 10: at each place a few of the ways out meet it,
    // and over any 8 of it, nearly all of them
    expect(free(coil({ y0: -10, y1: 50, radius: 7.5 }))).toEqual([]);
    // between its part's holds, a shock absorber's cylinder and the top of its piston rod
    const holds = [round({ y0: 0, y1: 6, inwards: true, radius: 6 }), round({ y0: 34, y1: 40, inwards: true, radius: 6 })];
    expect(free(...holds, coil({ y0: 0, y1: 40, radius: 7.5 }))).toEqual([]);
    // wound further out than a bush needs room, or only part of the way along it, it leaves the axle free
    expect(free(coil({ y0: -10, y1: 50, radius: 9.5 }))).toEqual(['0..40']);
    expect(free(coil({ y0: -10, y1: 25, radius: 7.5 }))).toEqual(['0..40']);
  });

  it('keeps an axle shorter than that whole when nothing holds it, as the ends of a flexible axle are', () => {
    expect(freeAxles([axle(0, 3.6)], cross(0, 3.6))).toEqual([axle(0, 3.6)]);
    // but what its part's hold leaves of one that short goes
    expect(freeAxles([axle(0, 6)], [...cross(0, 6), ...round({ y0: 0, y1: 2.5, inwards: true, radius: 6 })])).toEqual([]);
  });

  it('takes a hole of its own it runs through as holding it, however its part is drawn round the hole', () => {
    const hole = (kind: 'pinhole' | 'axlehole', y0: number, y1: number, x = 0): FlatConnector => ({ kind, at: [x, (y0 + y1) / 2, 0], axis: [0, 1, 0], length: y1 - y0, outward: 0, across: 1 });
    expect(stretches(freeAxles([axle(0, 40)], rod, [hole('pinhole', 16, 24)]))).toEqual(['0..16', '24..40']);
    expect(stretches(freeAxles([axle(0, 40)], rod, [hole('axlehole', 34, 54)]))).toEqual(['0..34']);
    // a hole pointing the other way along the line, off the axle's middle, holds it where it is
    expect(stretches(freeAxles([axle(0, 40)], rod, [{ ...hole('axlehole', 26, 34), axis: [0, -1, 0] }]))).toEqual(['0..26', '34..40']);
    // not a hole beside it, nor one on its line past its end
    expect(freeAxles([axle(0, 40)], rod, [hole('pinhole', 16, 24, 20), hole('axlehole', 40, 60)])).toEqual([axle(0, 40)]);
  });

  it('tells its own surface from a hole’s only by which way they face: drawn to be seen from both sides, one where it is is its own', () => {
    const seenBoth = (t: FlatTriangle): FlatTriangle => ({ ...t, doubleSided: true });
    expect(stretches(freeAxles([axle(0, 40)], [...rod.map(seenBoth), ...round({ y0: 16, y1: 24, inwards: true, radius: 6, doubleSided: true })]))).toEqual(['0..40']);
    // further out than its own surface, such a wall holds it
    expect(stretches(freeAxles([axle(0, 40)], [...rod.map(seenBoth), ...round({ y0: 16, y1: 24, radius: 7, doubleSided: true })]))).toEqual(['0..16', '24..40']);
  });

  it('cuts each axle on its own line, in its place among the part’s other connections, from where it starts', () => {
    const hole: FlatConnector = { kind: 'pinhole', at: [20, 20, 0], axis: [0, 1, 0], length: 20, outward: 0, across: 1 };
    const down: FlatConnector = { ...axle(0, 40, 40), axis: [0, -1, 0] };
    const drawn = [...rod, ...round({ y0: 16, y1: 24, inwards: true, radius: 6 }), ...round({ y0: 0, y1: 10, inwards: true, radius: 6, x: 40 })];
    const kept = freeAxles([axle(0, 40), hole, bar(0, 40, -40), down], drawn);
    expect(stretches(kept)).toEqual(['0..16', '24..40', 'pinhole', '0..40', '10..40']);
    expect(kept.map((c) => c.axis[1])).toEqual([1, 1, 1, 1, -1]);
    expect(kept[2]).toBe(hole);
  });

  it('measures an axle on a line that runs between the axes', () => {
    const [c, s] = [Math.cos(Math.PI / 4), Math.sin(Math.PI / 4)];
    const tilt = ([x, y, z]: V3): V3 => [c * x - s * y, s * x + c * y, z];
    const drawn = [...rod, ...round({ y0: 16, y1: 24, inwards: true, radius: 6 })].map((t) => ({ ...t, a: tilt(t.a), b: tilt(t.b), c: tilt(t.c) }));
    const kept = freeAxles([{ ...axle(0, 40), at: tilt([0, 20, 0]), axis: tilt([0, 1, 0]) }], drawn);
    expect(kept.map((k) => Math.round(k.length * 100) / 100)).toEqual([16, 16]);
    expect(kept.map((k) => k.at.map((v) => Math.round(v * 100) / 100 + 0))).toEqual([tilt([0, 8, 0]), tilt([0, 32, 0])].map((p) => p.map((v) => Math.round(v * 100) / 100 + 0)));
  });

  it('gives a part’s connections as the build keeps them: an axle through a hole of its own, cut where the hole holds it', () => {
    // a wheel's hole round the axle's middle: the hole is taken, and the axle goes on either side of it, whether the wheel is drawn
    // round it or not
    const pieces: FlatConnector[] = [axle(0, 40), { kind: 'pinhole', at: [0, 20, 0], axis: [0, 1, 0], length: 8, outward: 0, across: 1 }];
    expect(stretches(partConnections({ connectors: pieces, triangles: [...rod, ...round({ y0: 16, y1: 24, inwards: true, radius: 6 })] }))).toEqual(['0..16', '24..40']);
    expect(stretches(partConnections({ connectors: pieces, triangles: rod }))).toEqual(['0..16', '24..40']);
    // and a gear's axle hole on it, its part drawn open round it
    const geared: FlatConnector[] = [axle(0, 40), { kind: 'axlehole', at: [0, 20, 0], axis: [0, 1, 0], length: 8, outward: 0, across: 1 }];
    expect(stretches(partConnections({ connectors: geared, triangles: rod }))).toEqual(['0..16', '24..40']);
  });
});

describe('how far past its ends a part may hang off a bar or an axle', () => {
  /** How far past each end of each connection a part may hang off it, to a hundredth of an LDU: past the end its axis points from, then past the other; null for one that says nothing of it. */
  const past = (connectors: readonly FlatConnector[], triangles: readonly FlatTriangle[], holes: readonly FlatConnector[] = []): (number[] | null)[] =>
    pastEnds(connectors, triangles, holes).map((c) => c.overhang?.map((v) => Math.round(v * 100) / 100 + 0) ?? null);
  const rod = round({ y0: 0, y1: 20 });
  const shaft = cross(0, 40);

  it('lets a clip hang off a bar with nothing past its ends further than any clip is longer than a bar', () => {
    expect(past([bar(0, 20)], rod)).toEqual([[12, 12]]);
  });

  it('lets it hang off no end its part goes on past: into a post however wide, a hole round its line, a stop on it', () => {
    // a wall three studs across, much wider than a clip's jaws reach, that it runs into
    expect(past([bar(0, 20)], [...rod, ...block([-30, -10, -30], [30, 0, 30])])).toEqual([[0, 12]]);
    // a hole a bar's radius round its line, past its far end, its mouth across the line; a stop on its far end, a little wider than the bar
    expect(past([bar(0, 20)], [...rod, ...mouth(20), ...round({ y0: 20, y1: 30, inwards: true })])).toEqual([[12, 0]]);
    expect(past([bar(0, 20)], [...rod, ...block([-6, 20, -6], [6, 22, 6])])).toEqual([[12, 0]]);
  });

  it('lets it hang off a rounded tip no wider than the bar, as a handlebar’s grip ends', () => {
    expect(past([bar(0, 20)], [...rod, ...tip(20)])).toEqual([[12, 12]]);
  });

  it('lets it hang off an end only as far as a clip’s jaws have room past it, as they must along it', () => {
    // a slot too narrow for them, from five past its far end on
    expect(past([bar(0, 20)], [...rod, ...wall(25, 40, 5), ...wall(25, 40, -5)])).toEqual([[12, 5]]);
    // a plate along one side of its line within their reach, and the end of one across that side only: they go round from the other
    expect(past([bar(0, 20)], [...rod, ...wall(20, 40, -6)])).toEqual([[12, 12]]);
    expect(past([bar(0, 20)], [...rod, ...block([-10, 25, -10], [10, 30, -4.5])])).toEqual([[12, 12]]);
  });

  it('lets a part hang off an axle with nothing past its ends as far as two studs, and off no end its part holds or crowds', () => {
    expect(past([axle(0, 40)], shaft)).toEqual([[40, 40]]);
    // its part's hole round it, holding it on past its near end, drawn or not; a stop on its far end
    expect(past([axle(0, 40)], [...cross(-10, 40), ...round({ y0: -10, y1: 0, inwards: true, radius: 6 })])).toEqual([[0, 40]]);
    const hole: FlatConnector = { kind: 'axlehole', at: [0, -5, 0], axis: [0, 1, 0], length: 10, outward: 0, across: 1 };
    expect(past([axle(0, 40)], shaft, [hole])).toEqual([[0, 40]]);
    expect(past([axle(0, 40)], [...shaft, ...block([-8, 40, -8], [8, 42, 8])])).toEqual([[40, 0]]);
    // a wall nearer its line than the wall round any hole reaches, from ten past its far end; one further off leaves room
    expect(past([axle(0, 40)], [...shaft, ...wall(50, 70, 7)])).toEqual([[40, 10]]);
    expect(past([axle(0, 40)], [...shaft, ...wall(40, 80, 9)])).toEqual([[40, 40]]);
  });

  it('measures each bar and axle from its own ends, in its place among the part’s other connections, and leaves the others as they are', () => {
    const hole: FlatConnector = { kind: 'pinhole', at: [40, 10, 0], axis: [0, 1, 0], length: 20, outward: 0, across: 1 };
    // a handle's two stretches either side of a post between them
    const kept = pastEnds([bar(0, 8), hole, bar(12, 40)], [...round({ y0: 0, y1: 8 }), ...round({ y0: 12, y1: 40 }), ...block([-6, 8, -6], [6, 12, 6])]);
    expect(kept.map((c) => c.overhang ?? null)).toEqual([[12, 0], null, [0, 12]]);
    expect(kept[1]).toBe(hole);
  });

  it('measures past the ends of a bar on a line that runs between the axes', () => {
    const [c, s] = [Math.cos(Math.PI / 4), Math.sin(Math.PI / 4)];
    const tilt = ([x, y, z]: V3): V3 => [c * x - s * y, s * x + c * y, z];
    const drawn = [...rod, ...block([-6, 20, -6], [6, 22, 6])].map((t) => ({ ...t, a: tilt(t.a), b: tilt(t.b), c: tilt(t.c) }));
    expect(past([{ ...bar(0, 20), at: tilt([0, 10, 0]), axis: tilt([0, 1, 0]) }], drawn)).toEqual([[12, 0]]);
  });

  it('gives a part’s bars and axles as the build keeps them, with how far past each end a part may hang off them', () => {
    // a plate's handle: a post either side of its middle stretch, and free ends past them
    const posts = [...block([-6, 8, -6], [6, 14, 6]), ...block([-6, 26, -6], [6, 32, 6])];
    const handle = [...round({ y0: 0, y1: 8 }), ...round({ y0: 14, y1: 26 }), ...round({ y0: 32, y1: 40 }), ...posts];
    const kept = partConnections({ connectors: [bar(0, 8), bar(14, 26), bar(32, 40)], triangles: handle });
    expect(kept.map((c) => c.overhang ?? null)).toEqual([[12, 0], [0, 0], [0, 12]]);
    // an axle through a wheel's hole, which it takes, its part drawn or not: free past its ends, held past the hole's
    const wheeled: FlatConnector[] = [axle(0, 40), { kind: 'pinhole', at: [0, 20, 0], axis: [0, 1, 0], length: 8, outward: 0, across: 1 }];
    expect(partConnections({ connectors: wheeled, triangles: shaft }).map((c) => c.overhang ?? null)).toEqual([[40, 0], [0, 40]]);
    expect(partConnections({ connectors: wheeled, triangles: [] }).map((c) => c.overhang ?? null)).toEqual([[40, 0], [0, 40]]);
  });
});
