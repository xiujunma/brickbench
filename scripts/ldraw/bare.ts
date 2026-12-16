/**
 * Where a part's bars are bare, its clips empty and its axles free. A bar
 * (barPiece in connectors.ts, or one set by hand) is somewhere a clip or a
 * hand can go only where nothing of its part wraps round it: not where a
 * ready-made assembly's own clip, hand or hole holds it, where a handle
 * runs into its posts, or where a rod goes into a socket or into the part
 * it is pushed into, which LDraw does not draw, nor where its part closes
 * round it a little further out (a bore it runs in, a solid it runs
 * through, a ring on it), or comes too near it for a clip's jaws to go
 * round it (the slot a brick with train wheels has their axles in). So
 * each bar keeps the stretches of it where its own round surface is drawn,
 * no surface a bar's radius from its line faces in towards it and no round
 * surface a little wider goes most of the way round it (bareBars), and
 * where a clip's jaws have room (roomyBars); each at least SHORTEST_BAR
 * long, as a plate's clip is, a stretch with room for the jaws as long as
 * the shortest clip, or the whole of a bar set shorter (a ladder's pivot,
 * which a seat as short holds).
 * This is how LDraw's assemblies show what their own parts leave of a bar
 * that goes on past the clip holding it, a droid's neck with its head on.
 * Clips likewise: a clip is somewhere a bar can go only where nothing of
 * its part is in it already (emptyClips): a screwdriver in a figure's
 * hand, which LDraw does not draw as a bar, or a rider's hands on a
 * scooter's handlebars, which hold them a little off their line or at a
 * slant, where the kinds of their connections don't pair them
 * (finishConnectors); and a bar its part's hand or clip holds so is not
 * bare there either (heldBars). And axles (freeAxles): an axle is
 * somewhere a part can go on or into only where nothing of its part holds
 * it: not where an assembly's own wheel, arm or bearing is on it, at a
 * stop or a ring on it, or where it runs into its part. LDraw draws what
 * holds an axle as it likes (an axle hole, a round hole, a hub's solid, a
 * collar), so the build looks out from the axle's line all round it. Nor
 * where its part shuts it in all along, out of reach though nothing holds
 * it close round it (isShutIn): a pneumatic cylinder's piston rod in its
 * bore, a shock absorber's in its spring, the end of a wind-up motor's
 * axle in its housing.
 */
import { ballStems } from './balls.ts';
import { allConnectors, BAR_RADIUS, finishConnectors, plugged, SHORTEST_BAR, SHORTEST_CLIP, type FlatConnector } from './connectors.ts';
import type { FlatPart, FlatTriangle } from './flatten.ts';
import { across, acrossAt, cross, dot, meet, nearAlong, nearLine, oneWay, PHASE, pointAlong, runsAlong, SAME, sub, waysOut, WAYS_OUT, type Hit, type Near, type Run, type Stretch } from './lineRays.ts';
import type { V3 } from './parse.ts';

/** How near a bar's radius a surface must be, in LDU, to be a bar's own or to wrap round one: as the verify test measures them. */
const SURFACE = 0.12;
/** How squarely a surface must face out from a bar's line, or in towards it, to go round it: one at an end of it faces along it. */
const ROUND = 0.5;
/** A gap in a bar's drawing no longer than this, in LDU, leaves it whole: pieces of a bar join across such gaps (JOIN_GAP). */
const GAP = 1;
/**
 * How far short of a bar's end its drawing may stop and still reach it, and
 * how much shorter than a clip a stretch of it may be and still hold one,
 * in LDU: LDraw writes matrices to a few decimals, which turn a bar a hair
 * shorter (a skeleton's tilted arms are 7.9999 long). Off the quarter-LDU
 * lattice parts are drawn on, so that no length on it is a borderline one.
 */
const SLACK = 0.1;
/** How far out from a bar's line, in LDU, a clip's jaws reach round it: anything of its part nearer leaves them no room there. */
const JAWS = 6.5;
/**
 * How far out from a bar's line, in LDU, a round surface about it closes
 * it when it goes most of the way round (CLOSED): a clip's jaws reach JAWS
 * from the line and a minifigure's hand about 7.5, so within this one can't
 * be got round the bar. The bore a pneumatic cylinder's piston rod runs in
 * is 8 from it.
 */
const CLOSE = 8.5;
/** How much of a turn such surfaces must go round a bar between them to close it: half way leaves room for a clip. */
const CLOSED = 0.75;

/**
 * A surface about a bar: from where to where along it, from its middle; and
 * what it is to it: its own round surface, something wrapping round it, a
 * bar's radius from its line and facing in, or part of a round surface a
 * little further out, over the degrees round its line it covers (from, for
 * so many).
 */
type Surface =
  | { readonly from: number; readonly to: number; readonly kind: 'own' | 'wraps' }
  | { readonly from: number; readonly to: number; readonly kind: 'round'; readonly degrees: readonly [number, number] };

/** The degrees round a line a triangle covers, from the way out to its corners: from its first corner to its last, the short way round. */
function degreesOf(radials: readonly V3[], [u, v]: readonly [V3, V3]): readonly [number, number] {
  const angles = radials.map((r) => ((Math.atan2(dot(r, v), dot(r, u)) * 180) / Math.PI + 360) % 360).sort((a, b) => a - b);
  const [a0 = 0, a1 = 0, a2 = 0] = angles;
  const gaps = [a1 - a0, a2 - a1, a0 + 360 - a2];
  const widest = gaps.indexOf(Math.max(...gaps));
  return [[a1, a2, a0][widest] ?? 0, Math.round(360 - (gaps[widest] ?? 0))];
}

/**
 * The surfaces about a bar, along its length, that go round it: those a
 * bar's radius from its line, and those on one round surface about it a
 * little wider, out to CLOSE. One drawn to be seen from both sides (not BFC
 * certified) says nothing of which way it faces: a bar's radius from its
 * line, it is the bar's own.
 */
function surfacesRound(bar: FlatConnector, triangles: readonly FlatTriangle[]): Surface[] {
  const half = bar.length / 2;
  const frame = across(bar.axis);
  return triangles.flatMap((t): Surface[] => {
    const corners = [t.a, t.b, t.c].map((p) => {
      const off = sub(p, bar.at);
      const along = dot(off, bar.axis);
      return { along, radial: sub(off, [bar.axis[0] * along, bar.axis[1] * along, bar.axis[2] * along]) };
    });
    const radii = corners.map(({ radial }) => Math.hypot(...radial));
    const atBar = radii.every((r) => Math.abs(r - BAR_RADIUS) <= SURFACE);
    const wider = radii.every((r) => r > BAR_RADIUS + SURFACE && r <= CLOSE) && Math.max(...radii) - Math.min(...radii) <= 2 * SURFACE;
    if (!atBar && !wider) return [];
    const from = Math.min(...corners.map((c) => c.along));
    const to = Math.max(...corners.map((c) => c.along));
    if (to < -half || from > half) return [];
    const normal = cross(sub(t.b, t.a), sub(t.c, t.a));
    const out = corners.reduce<V3>((sum, { radial }) => [sum[0] + radial[0], sum[1] + radial[1], sum[2] + radial[2]], [0, 0, 0]);
    const size = Math.hypot(...normal) * Math.hypot(...out);
    if (size === 0) return [];
    const facing = dot(normal, out) / size;
    if (Math.abs(facing) < ROUND) return [];
    if (wider) return [{ from, to, kind: 'round', degrees: degreesOf(corners.map((c) => c.radial), frame) }];
    return [{ from, to, kind: !t.doubleSided && facing < 0 ? 'wraps' : 'own' }];
  });
}

/** Whether the surfaces about a bar at one place along it leave it bare there, wrap it, or are none of its own. */
function stateOf(there: readonly Surface[]): 'bare' | 'wrapped' | 'none' {
  const round = new Set<number>();
  for (const s of there) {
    if (s.kind === 'wraps') return 'wrapped';
    if (s.kind === 'round') for (let k = 0; k < s.degrees[1]; k++) round.add(Math.floor(s.degrees[0] + k + 0.5) % 360);
  }
  if (round.size >= CLOSED * 360) return 'wrapped';
  return there.some((s) => s.kind === 'own') ? 'bare' : 'none';
}

/** The stretches along a bar, from its middle, that are bare: drawn, wrapped by nothing, across gaps no longer than GAP. */
function bareStretches(half: number, surfaces: readonly Surface[]): Stretch[] {
  const cuts = [...new Set([-half, half, ...surfaces.flatMap((s) => [s.from, s.to]).filter((s) => s > -half && s < half)])].sort((a, b) => a - b);
  const stretches: Stretch[] = [];
  let wrapped = true;
  for (let k = 0; k + 1 < cuts.length; k++) {
    const [from, to] = [cuts[k] ?? 0, cuts[k + 1] ?? 0];
    if (to - from < SAME) continue;
    const middle = (from + to) / 2;
    const state = stateOf(surfaces.filter((s) => s.from <= middle && s.to >= middle));
    if (state === 'wrapped') wrapped = true;
    if (state !== 'bare') continue;
    const last = stretches.at(-1);
    if (last && !wrapped && from - last.to <= GAP + SAME) stretches[stretches.length - 1] = { from: last.from, to };
    else stretches.push({ from, to });
    wrapped = false;
  }
  return stretches;
}

/**
 * A part's connections with each bar cut to where it is bare, in its place
 * among the others, its pieces in the order they come along it; the others
 * as they are.
 */
export function bareBars(connectors: readonly FlatConnector[], triangles: readonly FlatTriangle[]): FlatConnector[] {
  return connectors.flatMap((connector): FlatConnector[] => {
    if (connector.kind !== 'bar') return [connector];
    const half = connector.length / 2;
    const shortest = Math.min(SHORTEST_BAR, connector.length) - SLACK;
    const kept = bareStretches(half, surfacesRound(connector, triangles)).filter((s) => s.to - s.from >= shortest);
    return piecesOf(connector, kept);
  });
}

/** A bar or an axle as the stretches of it given, from its middle: itself when one of them reaches both its ends. */
function piecesOf(bar: FlatConnector, stretches: readonly Stretch[]): FlatConnector[] {
  const half = bar.length / 2;
  const [only] = stretches;
  if (stretches.length === 1 && only && only.from <= -half + SLACK && only.to >= half - SLACK) return [bar];
  return stretches.map(({ from, to }) => ({ ...bar, at: pointAlong(bar, (from + to) / 2), length: to - from }));
}

/** In how many of the WAYS_OUT ways out of a clip's line, square to it, at a place along it, its fill must be found. */
const FILLED_WAYS = 4;
/** Where along a clip, as a share of its length from its middle, its fill is looked for: its middle, and towards either end. */
const ALONG_CLIP = [-0.4, 0, 0.4];
/**
 * Anything a clip's line meets nearer than this, in LDU, is in the clip,
 * whichever way it faces: the flat sides a clip's inside is drawn with,
 * eight to a turn at the fewest, come no nearer to its line than 3.7.
 */
const WELL_INSIDE = 3.5;


/**
 * How many of the WAYS_OUT ways out of a bar's line, in a row round it, a
 * clip's jaws need clear of its part to go round it: the five eighths of a
 * turn a clip goes round a bar (CLIP_TURN in connectors.ts).
 */
const JAW_WAYS = 10;
/** How far apart along a bar, in LDU, its room for a clip's jaws is looked at: a triangle may come near it anywhere along it, not only at its corners. */
const ROOM_STEP = 1;

/** The most of the ways round a line given in a row that are open, going on round past the last to the first. */
function longestRun(open: readonly boolean[]): number {
  const shut = open.indexOf(false);
  if (shut < 0) return open.length;
  // from just past a shut way round to it, so that no run is cut in two
  const round = [...open.slice(shut + 1), ...open.slice(0, shut + 1)];
  return round.reduce(({ run, most }, isOpen) => (isOpen ? { run: run + 1, most: Math.max(most, run + 1) } : { run: 0, most }), { run: 0, most: 0 }).most;
}

/**
 * Whether a clip's jaws have room round a bar at `from` on its line:
 * JAW_WAYS of the ways out of the line in a row meet nothing of its part
 * past the bar's own surface within JAWS, whichever way it faces. Past the
 * bar's end (pastEnd) as along it: a rounded tip no wider than the bar
 * leaves them room.
 */
function hasRoom(bar: FlatConnector, from: V3, crossing: readonly FlatTriangle[]): boolean {
  const open = waysOut(oneWay(bar.axis), PHASE).map(
    (way) =>
      !crossing.some((t) => {
        const met = meet(from, way, t);
        return met !== null && met.far > BAR_RADIUS + SURFACE && met.far <= JAWS;
      }),
  );
  return longestRun(open) >= JAW_WAYS;
}

/**
 * A part's connections with each bar cut to where a clip's jaws have room
 * round it (hasRoom), in its place among the others, its pieces in the
 * order they come along it, each at least as long as the shortest clip
 * (SHORTEST_CLIP), shorter than a bar the build finds whole may be (a pom
 * pom's handle, the ball round the rest of it), or the whole of a bar set
 * shorter; the others as they are.
 */
export function roomyBars(connectors: readonly FlatConnector[], triangles: readonly FlatTriangle[]): FlatConnector[] {
  return connectors.flatMap((connector): FlatConnector[] => {
    if (connector.kind !== 'bar') return [connector];
    const runs = runsAlong(connector, nearAlong(connector, triangles, JAWS), (at, crossing) => !hasRoom(connector, at, crossing), ROOM_STEP);
    const shortest = Math.min(SHORTEST_CLIP, connector.length) - SLACK;
    return piecesOf(connector, runs.filter((run) => !run.closed && run.to - run.from >= shortest));
  });
}

/**
 * Whether something of a clip's part is in it: at some place along it, the
 * ways out of its line meet first, in FILLED_WAYS of WAYS_OUT or more, the
 * inside of a solid no further out than a bar's surface (a rod or a handle
 * in it, a little off its line or not) or anything at all well inside its
 * own wall (WELL_INSIDE). A surface drawn to be seen from both sides says
 * nothing of whether the line is inside it.
 */
function isFilled(clip: FlatConnector, triangles: readonly FlatTriangle[]): boolean {
  const reach = BAR_RADIUS + SURFACE;
  const near = nearLine(clip, triangles, reach);
  const ways = waysOut(clip.axis);
  return ALONG_CLIP.some((share) => {
    const from = pointAlong(clip, share * clip.length);
    const filled = ways.filter((way) => {
      const first = near.reduce<Hit | null>((best, t) => {
        const met = meet(from, way, t);
        return met && (!best || met.far < best.far) ? met : best;
      }, null);
      return first !== null && (first.far < WELL_INSIDE || (first.back && first.far <= reach));
    }).length;
    return filled >= FILLED_WAYS;
  });
}

/** A part's connections without the clips something of the part is in already (isFilled); the others as they are. */
export function emptyClips(connectors: readonly FlatConnector[], triangles: readonly FlatTriangle[]): FlatConnector[] {
  return connectors.filter((connector) => connector.kind !== 'clip' || !isFilled(connector, triangles));
}

/**
 * How far from a clip's line, in LDU, a bar's line may be at either end of
 * the clip and the bar still run through it: half a bar's radius, as a
 * rider's hand holds a handlebar a little off its line or at a slant.
 */
const THROUGH = BAR_RADIUS / 2;

/** The stretch along a bar, from its middle, that a clip holds when the bar runs through it; null when it does not. */
function heldStretch(bar: FlatConnector, clip: FlatConnector): Stretch | null {
  const ends = [pointAlong(clip, -clip.length / 2), pointAlong(clip, clip.length / 2)];
  const along = ends.map((end) => dot(sub(end, bar.at), bar.axis));
  const through = ends.every((end, k) => {
    const s = along[k] ?? 0;
    return Math.hypot(...sub(sub(end, bar.at), [bar.axis[0] * s, bar.axis[1] * s, bar.axis[2] * s])) <= THROUGH;
  });
  const [from, to] = [Math.min(...along), Math.max(...along)];
  return through && to > -bar.length / 2 && from < bar.length / 2 ? { from, to } : null;
}

/** The stretches given, less one cut out of them. */
function without(pieces: readonly Stretch[], cut: Stretch): Stretch[] {
  return pieces.flatMap((p) => [{ from: p.from, to: Math.min(p.to, cut.from) }, { from: Math.max(p.from, cut.to), to: p.to }].filter((q) => q.to - q.from > SAME));
}

/** A part's bars cut where clips that are filled hold them (heldStretch), each piece left at least SHORTEST_BAR long; the others as they are. */
function heldBars(connectors: readonly FlatConnector[], holders: readonly FlatConnector[]): FlatConnector[] {
  return connectors.flatMap((connector): FlatConnector[] => {
    if (connector.kind !== 'bar') return [connector];
    const held = holders.flatMap((holder) => heldStretch(connector, holder) ?? []);
    if (held.length === 0) return [connector];
    const half = connector.length / 2;
    const left = held.reduce(without, [{ from: -half, to: half }]);
    return piecesOf(connector, left.filter((p) => p.to - p.from >= SHORTEST_BAR - SLACK));
  });
}

/** How far out from an axle's line, in LDU, its own surface reaches: its cross's arms end 6 out, as wide as a Technic hole. */
const AXLE_RADIUS = 6;
/**
 * A wall of its part facing an axle's line nearer than this, in LDU, leaves
 * no room round the axle for anything to go on it there: the wall round any
 * hole an axle goes into reaches further out than a pin hole's mouth, which
 * is counterbored to 8 from its line.
 */
const NO_ROOM = 8.5;
/**
 * The back of a surface met first nearer than this, in LDU, out from an
 * axle's line, finds the line inside a solid of its part: a stop on it, or
 * the hub or bearing it runs through, drawn without the hole it is in. A
 * surface met from behind further off is more often the back of one drawn
 * thin, as LDraw draws stickers and shells, than the far side of a solid.
 */
const INSIDE = 16;
/** In how many of the WAYS_OUT ways out of an axle's line its part must hold it, at a place along it, to hold it there: three quarters (CLOSED). */
const HELD_WAYS = 12;
/**
 * A hold shorter than this along an axle, in LDU, leaves it free across it:
 * the rim of the hole of its part it runs out of, or a coil of a spring
 * wound loosely round it; a stop or a ring on an axle is longer, and so is
 * a spring wound tight (freeStretches). Off the quarter LDU parts are drawn
 * on, so that no length on it is a borderline one.
 */
const SLIGHT_HOLD = 1.1;
/**
 * The shortest piece of an axle kept where its part holds the rest, in LDU:
 * no Technic part that goes on an axle has a shorter hole (a 14-tooth bevel
 * gear's is 4 deep). An axle its part leaves whole is kept however short,
 * as the ends of a flexible axle are.
 */
const SHORTEST_AXLE = 4;
/** Surfaces this near each other along a way out, in LDU, are at one place on it: an axle hole's wall and the side of the axle lying against it. */
const TOUCHING = 0.01;
/**
 * In how many ways out of an axle's line, at `from` on it, its part holds
 * it: past where each way leaves the axle's own surface (the furthest
 * surface it meets from behind within the axle's radius), the first
 * surface it meets is a wall facing the line nearer than NO_ROOM, or one it
 * meets from behind nearer than INSIDE. A surface drawn to be seen from
 * both sides is the axle's own within its radius, a wall beyond it. The
 * ways start at PHASE, round the line taken one way (oneWay): turned the
 * other way, they would meet a part drawn unevenly round it elsewhere.
 */
function heldWays(axle: FlatConnector, from: V3, crossing: readonly FlatTriangle[]): number {
  return waysOut(oneWay(axle.axis), PHASE).filter((way) => {
    const hits = crossing.flatMap((t) => meet(from, way, t) ?? []).sort((p, q) => p.far - q.far);
    const behind = (hit: Hit): boolean => hit.back || hit.both;
    const exit = hits.reduce((out, hit) => (behind(hit) && hit.far <= AXLE_RADIUS + SURFACE ? Math.max(out, hit.far) : out), 0);
    const first = hits.find((hit) => hit.far >= exit - TOUCHING && !(behind(hit) && hit.far <= exit + TOUCHING));
    return first !== undefined && first.far <= (first.back ? INSIDE : NO_ROOM);
  }).length;
}

/**
 * The stretches along an axle, from its middle, that its part leaves free:
 * between the places along it where a triangle near it starts, ends or
 * turns, where fewer than HELD_WAYS ways out of its line find it held
 * (heldWays), across holds shorter than SLIGHT_HOLD. Holds less than SLACK
 * apart are one.
 */
function freeStretches(axle: FlatConnector, triangles: readonly FlatTriangle[]): Stretch[] {
  const runs = runsAlong(axle, nearAlong(axle, triangles, INSIDE), (at, crossing) => heldWays(axle, at, crossing) >= HELD_WAYS);
  // a free sliver between two holds is no gap in them: they are one, as the coils of a spring wound tight are
  const joined = runs.reduce<Run[]>((sofar, run, k) => {
    const sliver = !run.closed && run.to - run.from < SLACK && runs[k - 1]?.closed === true && runs[k + 1]?.closed === true;
    const closed = run.closed || sliver;
    const last = sofar.at(-1);
    return last && last.closed === closed ? [...sofar.slice(0, -1), { ...last, to: run.to }] : [...sofar, { ...run, closed }];
  }, []);
  return joined
    .filter(({ from, to, closed }) => !closed || to - from < SLIGHT_HOLD)
    .reduce<Stretch[]>((free, { from, to }) => {
      const last = free.at(-1);
      return last && from - last.to <= SAME ? [...free.slice(0, -1), { from: last.from, to }] : [...free, { from, to }];
    }, []);
}

/**
 * How far out from an axle's line, in LDU, its part walls it in when it is
 * there in HELD_WAYS of the ways out of the line, at every place along a
 * piece of it nothing holds (isShutIn): nothing could get at the axle to go
 * on it there. A pneumatic cylinder's bore is 8 from its piston rod's line,
 * a 12V point motor's case 12 from its lever's, and a wind-up motor's
 * housing closes round its axle's end within 29.
 */
const SHUT_IN = 30;
/**
 * How long a stretch of an axle, in LDU, a spring wound round it goes most
 * of the way round it in (HELD_WAYS of the ways out of its line): every
 * spring on a shock absorber's piston rod comes round it in this, and is
 * somewhere round it nearer than NO_ROOM all along it.
 */
const COIL_SPAN = 8;
/** How far apart along a piece of an axle, in LDU, its part is looked for round it. */
const SHUT_STEP = 0.5;

/** The places in the middles of equal steps along a stretch, none longer than `step`. */
function placesAlong({ from, to }: Stretch, step: number): number[] {
  const count = Math.max(1, Math.ceil((to - from) / step - SAME));
  return Array.from({ length: count }, (_, k) => from + ((to - from) * (k + 0.5)) / count);
}

/** How far out of an axle's line, at `from` on it, each way out of it meets its part past the axle's own surface, whichever way it faces; Infinity where it meets nothing. */
function wallsRound(axle: FlatConnector, from: V3, crossing: readonly FlatTriangle[]): number[] {
  return waysOut(oneWay(axle.axis), PHASE).map((way) =>
    crossing.reduce((nearest, t) => {
      const met = meet(from, way, t);
      return met && met.far > AXLE_RADIUS + SURFACE && met.far < nearest ? met.far : nearest;
    }, Infinity),
  );
}

/**
 * Whether its part shuts in a piece of an axle nothing holds close round
 * it: at every place along it, the part is there within SHUT_IN in
 * HELD_WAYS of the ways out of its line (a bore it runs in, a housing); or
 * a spring is wound round it, somewhere round it nearer than NO_ROOM at
 * every place along it, and in HELD_WAYS of the ways out over every
 * COIL_SPAN of it (or over the whole of a piece shorter).
 */
function isShutIn(axle: FlatConnector, piece: Stretch, near: readonly Near[]): boolean {
  const places = placesAlong(piece, SHUT_STEP);
  const wallsAt = (s: number): number[] => wallsRound(axle, pointAlong(axle, s), acrossAt(near, s));
  if (places.every((s) => wallsAt(s).filter((far) => far <= SHUT_IN).length >= HELD_WAYS)) return true;
  // the ways in which something is nearer than NO_ROOM, at each place: a spring's wire, going round
  const close = places.map((s) => wallsAt(s).flatMap((far, way) => (far <= NO_ROOM ? [way] : [])));
  if (close.some((ways) => ways.length === 0)) return false;
  const span = Math.min(close.length, Math.round(COIL_SPAN / SHUT_STEP));
  return close.slice(0, close.length - span + 1).every((_, k) => new Set(close.slice(k, k + span).flat()).size >= HELD_WAYS);
}

/** Where a connection lies along another's line: from where to where along its axis, from its middle. */
function alongLine(line: FlatConnector, connector: FlatConnector): Stretch {
  const s = dot(sub(connector.at, line.at), line.axis);
  return { from: s - connector.length / 2, to: s + connector.length / 2 };
}

/**
 * A part's connections with each axle cut to where its part leaves it free
 * (freeStretches) and where no hole of its own that it runs through holds
 * it (`holes`, its part's holes, taken or not: however the part round such
 * a hole is drawn, the hole holds it), less the pieces its part shuts in
 * (isShutIn), in its place among the others, its pieces in the order they
 * come along it, each piece at least SHORTEST_AXLE long; the others as they
 * are.
 */
export function freeAxles(connectors: readonly FlatConnector[], triangles: readonly FlatTriangle[], holes: readonly FlatConnector[] = []): FlatConnector[] {
  return connectors.flatMap((connector): FlatConnector[] => {
    if (connector.kind !== 'axle') return [connector];
    const half = connector.length / 2;
    const near = nearAlong(connector, triangles, SHUT_IN);
    const free = holes
      .filter((hole) => plugged(connector, hole))
      .map((hole) => alongLine(connector, hole))
      .reduce(without, freeStretches(connector, triangles))
      .filter((piece) => !isShutIn(connector, piece, near));
    const [only] = free;
    if (free.length === 1 && only && only.from <= -half + SLACK && only.to >= half - SLACK) return [connector];
    return piecesOf(connector, free.filter((s) => s.to - s.from >= SHORTEST_AXLE - SLACK));
  });
}

/**
 * How far past an end of a bar, in LDU, a clip on it may hang off it at
 * most: further than any clip is long, a minifigure's hand, the longest,
 * being 11.
 */
const BAR_PAST = 12;
/**
 * How far past an end of an axle, in LDU, a part on it may hang off it at
 * most: two studs, as far as a wheel's hub two studs long hangs off the
 * shortest axle the build keeps (SHORTEST_AXLE).
 */
const AXLE_PAST = 40;
/**
 * How far out from a bar's line, and from an axle's, in LDU, the rays that
 * look past an end of it along it go (alongPast): past the bar's own
 * surface, within a clip's jaws; past the axle's, within the wall round
 * any hole that goes on it.
 */
const BAR_RAYS = (BAR_RADIUS + JAWS) / 2;
const AXLE_RAYS = (AXLE_RADIUS + NO_ROOM) / 2;

/** Whether its part comes nearer an axle's line than NO_ROOM at `from` on it, in any of the ways out of it, whichever way it faces: nothing that goes on the axle has room there. */
function crowds(axle: FlatConnector, from: V3, crossing: readonly FlatTriangle[]): boolean {
  return waysOut(oneWay(axle.axis), PHASE).some((way) =>
    crossing.some((t) => {
      const met = meet(from, way, t);
      return met !== null && met.far <= NO_ROOM;
    }),
  );
}

/**
 * How far past one end of a bar or an axle (`way` 1 the end its axis
 * points to) rays along its line meet its part, in LDU, one from each of
 * the ways out of the line (waysOut), `radius` out from it: from a hair
 * (SLACK) before the end, so as to meet a face that lies where it ends.
 * One that meets the back of a surface first starts inside a solid, and
 * meets its part where it starts. Infinity where one meets nothing.
 */
function alongPast(rod: FlatConnector, way: 1 | -1, near: readonly FlatTriangle[], radius: number): number[] {
  const out: V3 = [rod.axis[0] * way, rod.axis[1] * way, rod.axis[2] * way];
  const start = pointAlong(rod, way * (rod.length / 2 - SLACK));
  return waysOut(oneWay(rod.axis), PHASE).map((round) => {
    const from: V3 = [start[0] + round[0] * radius, start[1] + round[1] * radius, start[2] + round[2] * radius];
    const first = near.reduce<Hit | null>((best, t) => {
      const met = meet(from, out, t);
      return met && (!best || met.far < best.far) ? met : best;
    }, null);
    if (first === null) return Infinity;
    return first.back ? 0 : Math.max(0, first.far - SLACK);
  });
}

/** The furthest that `width` of the distances given, in a row round a line (going on round past the last to the first), all reach. */
function widestReach(reach: readonly number[], width: number): number {
  return Math.max(...reach.map((_, k) => Math.min(...Array.from({ length: width }, (_, j) => reach[(k + j) % reach.length] ?? 0))));
}

/**
 * How far past one end of a bar or an axle (`way` 1 the end its axis
 * points to) a part on it may hang off it, in LDU: as far as its line runs
 * on clear of its part, a clip's jaws having room round a bar's (hasRoom),
 * nothing of its part within NO_ROOM of an axle's (crowds); no further than
 * a face of its part across the line, a post or a wall it runs into or a
 * stop on it, which rays along the line meet (alongPast) in JAW_WAYS of the
 * ways round a bar in a row, in any of those round an axle; nor than a hole
 * of its own (`holes`) the axle runs on into; and no further than BAR_PAST
 * or AXLE_PAST.
 */
function pastEnd(rod: FlatConnector, way: 1 | -1, triangles: readonly FlatTriangle[], holes: readonly FlatConnector[]): number {
  const isBar = rod.kind === 'bar';
  const most = isBar ? BAR_PAST : AXLE_PAST;
  // the line on past the end, as far as a part may hang off it, pointing away from the rod
  const line: FlatConnector = { ...rod, at: pointAlong(rod, way * (rod.length / 2 + most / 2)), axis: [rod.axis[0] * way, rod.axis[1] * way, rod.axis[2] * way], length: most };
  const near = nearAlong(line, triangles, isBar ? JAWS : NO_ROOM);
  const isClosed = isBar ? (at: V3, crossing: readonly FlatTriangle[]) => !hasRoom(rod, at, crossing) : (at: V3, crossing: readonly FlatTriangle[]) => crowds(rod, at, crossing);
  const [first] = runsAlong(line, near, isClosed, ROOM_STEP);
  const clear = first === undefined || first.closed ? 0 : first.to - first.from;
  const faces = widestReach(alongPast(rod, way, near.map((n) => n.t), isBar ? BAR_RAYS : AXLE_RAYS), isBar ? JAW_WAYS : WAYS_OUT);
  // where a hole of its own on the line past the end begins, from the end
  const intoHoles = isBar ? [] : holes.filter((hole) => plugged(line, hole)).map((hole) => Math.max(0, alongLine(line, hole).from + most / 2));
  return Math.min(clear, faces, ...intoHoles);
}

/**
 * A part's connections with how far past each end of each bar and axle a
 * part on it may hang off it (pastEnd), as `overhang`: past the end its
 * axis points from, then past the end it points to; the others as they
 * are. `holes` are its part's holes, taken or not (see freeAxles).
 */
export function pastEnds(connectors: readonly FlatConnector[], triangles: readonly FlatTriangle[], holes: readonly FlatConnector[] = []): FlatConnector[] {
  return connectors.map((connector) =>
    connector.kind === 'bar' || connector.kind === 'axle' ? { ...connector, overhang: [pastEnd(connector, -1, triangles, holes), pastEnd(connector, 1, triangles, holes)] as const } : connector,
  );
}

/**
 * Where other parts can plug into a part: its connections (finishConnectors),
 * its bars where they are bare, a clip has room round them and no clip its
 * part fills holds them, its clips that are empty, its axles where they are
 * free; each bar and axle with how far past each end a part on it may hang
 * off it (pastEnds); each ball pointing along its stem (ballStems).
 */
export function partConnections(part: Pick<FlatPart, 'connectors' | 'triangles'>): FlatConnector[] {
  const finished = finishConnectors(part.connectors);
  const empty = emptyClips(finished, part.triangles);
  // the clips emptyClips leaves out are those its own part fills
  const filled = finished.filter((c) => !empty.includes(c));
  const holes = allConnectors(part.connectors).filter((c) => c.kind === 'axlehole' || c.kind === 'pinhole');
  const kept = freeAxles(heldBars(roomyBars(bareBars(empty, part.triangles), part.triangles), filled), part.triangles, holes);
  return ballStems(pastEnds(kept, part.triangles, holes), part.triangles);
}
