/**
 * Clips LDraw draws in ways their shape alone does not tell from a groove
 * or a hole (see clipArc in connectors.ts): clips of half a turn, as the
 * hands of Friends figures and a few other figures are, which grooves,
 * sockets and wheels' notched holes are drawn like; clips with straight
 * jaws, clips that go three quarters of the way round, and clips drawn
 * face by face. Each is set on the file that draws it: its middle on
 * the line it holds a bar along, a bar's radius from the inside of the
 * clip, the way that line runs and how long the clip is along it. With
 * them, bars the rule for bars (a whole cylinder at least 8 LDU long) does
 * not find: a shaft drawn in pieces round the hole through it, where a
 * clip found here would otherwise seem free, and a Fabuland ladder's
 * pivots, 4 LDU long, which its support's seats hold (partConnections
 * keeps a bar set shorter whole where it is bare from end to end). The
 * library verify test checks each against the part's shape: surface a
 * bar's radius from the line, half to three quarters of the way round it
 * and facing in for a clip, all the way round and facing out for a bar,
 * from one end to the other and no further. Each is in its file's LDraw
 * frame.
 */
import { setJoint as joint, type FlatConnector } from './connectors.ts';
import type { V3 } from './parse.ts';

const ACROSS: V3 = [1, 0, 0];
const UPRIGHT: V3 = [0, 1, 0];
const ALONG: V3 = [0, 0, 1];
const AT_ORIGIN: V3 = [0, 0, 0];

/** A clip is 8 LDU long, where nothing else is said. */
const clip = (at: V3, runs: V3, length = 8): FlatConnector => joint('clip', at, runs, length);

/** The clips of a ladder: one each side of its end rung. */
const rungClips = (z: number): FlatConnector[] => [clip([-16, 0, z], ACROSS), clip([16, 0, z], ACROSS)];

export const CLIP_JOINTS: Readonly<Record<string, readonly FlatConnector[]>> = {
  // a bar a stud and a half long with a clip on its end, drawn face by face. The one with a hole through its shaft draws the shaft
  // in pieces: it is the bar the plain one's is, from 6.4 to 29 LDU down
  '48729a.dat': [clip(AT_ORIGIN, ALONG)],
  '48729b.dat': [clip(AT_ORIGIN, ALONG), joint('bar', [0, 17.7, 0], UPRIGHT, 22.6)],
  // droids' arms: a straight one with a clip at each end, one square to the other; one with a clip and a hole for a rod; a wiry one
  '59230.dat': [clip(AT_ORIGIN, ACROSS), clip([0, 40, 0], ALONG)],
  '53989.dat': [clip(AT_ORIGIN, ALONG)],
  '10058.dat': [clip(AT_ORIGIN, ACROSS)],
  // A battle droid's legs and a mechanical leg clip onto the bar across the hips.
  '30376.dat': [clip([0, -38, 0], ACROSS)],
  '53984.dat': [clip([0, -46.14, 10.2], ACROSS, 7.9)],
  // a super battle droid: its arms, plain and with a blaster, clip onto its body's shoulders, and its legs onto the bar of its hips
  '41890.dat': [clip(AT_ORIGIN, ACROSS), clip([5.6, 56, 0], ACROSS, 8.4)],
  '64796.dat': [clip(AT_ORIGIN, ACROSS)],
  '42687.dat': [clip([0, -62.5, 0], ACROSS)],
  // figures' bent arms, whose hands are clips eleven long
  '66788.dat': [clip([9.7, 24.4, 0], ALONG, 11)],
  '28660.dat': [clip([10.4, 16.4, 0], ALONG, 11)],
  // a martian's head, drawn as two halves, plain and printed
  '30529.dat': [clip(AT_ORIGIN, ACROSS)],
  '30529p01.dat': [clip(AT_ORIGIN, ACROSS)],
  '30529p02.dat': [clip(AT_ORIGIN, ACROSS)],
  // a horse's saddle with a clip on one side, or on both
  '4491a.dat': [clip([-31, -10, 17.5], UPRIGHT)],
  '4491b.dat': [clip([-31, -10, 17.5], UPRIGHT), clip([31, -10, 17.5], UPRIGHT)],
  // an arm with a towball and a clip; a sabre with a clip for a pommel; feathers with a clip, plain and printed
  '30082.dat': [clip([0, 0, -10], UPRIGHT)],
  '59229.dat': [clip([0, 18, 0], ALONG)],
  '30127.dat': [clip(AT_ORIGIN, UPRIGHT)],
  '30127p01.dat': [clip(AT_ORIGIN, UPRIGHT)],
  // ladders, 7 × 3, with clips at one end or at both
  '6020.dat': rungClips(0),
  '30095.dat': [...rungClips(0), ...rungClips(160)],
  // leaves with a clip ten long; a panel that clips on
  '30239.dat': [clip([0, 5, 30], UPRIGHT, 10)],
  '30034.dat': [clip([0, 2, -20], ACROSS)],
  // a trap door's frame, which holds the door's bar in two flat clips
  '92107.dat': [clip([-50, 2, -30], ALONG), clip([-50, 2, 30], ALONG)],
  // Technic connectors with two clips, drawn from one file four times over
  '47994.dat': [clip([-30, -9.75, 0], UPRIGHT), clip([-30, 9.75, 0], UPRIGHT)],
  '19159.dat': [clip([-30, -9.75, 0], UPRIGHT), clip([-30, 9.75, 0], UPRIGHT)],
  // a 2 × 3 tile with two angled clips: its shape is in a file its printed one is drawn from too
  's/30350as01.dat': [clip([-10, 2, 40], ACROSS), clip([10, 2, 40], ACROSS)],
  // a skateboard's two wheel clips, which go three quarters of the way round its wheels' axles
  '45917.dat': [clip([-30, 15, 0], ALONG), clip([30, 15, 0], ALONG)],
  // a cannon's base: the two short clips its barrel turns in, four long, and two upright at its back
  '2527.dat': [clip([-18, -28, -30], ACROSS, 4), clip([18, -28, -30], ACROSS, 4), clip([-30, -12, 10], UPRIGHT), clip([30, -12, 10], UPRIGHT)],
  // a conveyor belt's frame: two short clips its drum turns in, and two each end its axles turn in
  '633.dat': [
    clip([-18, 0, 0], ACROSS, 4),
    clip([18, 0, 0], ACROSS, 4),
    ...[-140, 140].flatMap((z) => [clip([-32, -34, z], ACROSS), clip([32, -34, z], ACROSS)]),
  ],
  // a three-wheeled motorcycle's body, which holds its forks' stem upright
  '30187.dat': [clip([0, -4, -84], UPRIGHT)],
  // a trap door's frame, older than 92107, which holds the door's bar in two flat clips
  '30041.dat': [clip([-50, 10, -30], ALONG), clip([-50, 10, 30], ALONG)],
  // an ornamented arch, with a clip either side
  '2145.dat': [clip([-50, 18, 10], ACROSS), clip([50, 18, 10], ACROSS)],
  // the hands of Friends figures, which hold a bar front to back, eleven long: a female arm's, in the file its printed ones are
  // drawn from, which a right arm and torsos with arms are drawn from too, mirrored or not, and a male arm's
  's/92244s01.dat': [clip([15, 27.5, 1.8], ALONG, 11)],
  's/92246s01.dat': [clip([13.5, 30.3, 6.8], ALONG, 11)],
  // a short curved arm with a hand, which a cloud and a creature with arms are drawn with
  '24129.dat': [clip([8.5, 17, 0], ALONG, 11)],
  // a samurai's helmet and a dragon helmet, whose clips hold a crest: a horn
  '30175.dat': [clip([0, -6, -18], ACROSS)],
  '6122.dat': [clip([0, -19.4, -12.6], ACROSS)],
  // a 6 × 3 hinge panel stands on two legs, each a clip three quarters round, open downwards, onto a bar along its foot; its printed
  // ones are drawn from the same shape
  's/2440s01.dat': [clip([0, 10, -18], ALONG, 4), clip([0, 10, 18], ALONG, 4)],
  // a link of a chain tread, whose two clips, six long, go onto the bar of the next link
  '69910.dat': [clip([-11, 0, -30], ACROSS, 6), clip([11, 0, -30], ACROSS, 6)],
  // a bar with two clips side by side on top, each open upwards
  '48457.dat': [clip([-10, -46.25, 0], ACROSS, 7.5), clip([10, -46.25, 0], ACROSS, 7.5)],
  // a wheelbarrow, whose axle goes through its sides into a half-round seat each side, under its tray
  '276.dat': [clip([-33.5, 10, 0], ACROSS, 4), clip([33.5, 10, 0], ACROSS, 4)],
  // a Fabuland ladder support, its two half-round seats; and the ladder's pivots that rest in them, closed cylinders either side
  '3999.dat': [clip([16, -52, -18], ALONG, 4), clip([16, -52, 18], ALONG, 4)],
  '4000.dat': [joint('bar', [0, 0, -18.5], ALONG, 4), joint('bar', [0, 0, 18.5], ALONG, 4)],
  // the base of a winch, the bearings its drum's axle lies in: half-round, in its outer and inner walls either side
  '3750.dat': [clip([-38, 18, 0], ACROSS, 4), clip([-22, 18, 0], ACROSS, 4), clip([22, 18, 0], ACROSS, 4), clip([38, 18, 0], ACROSS, 4)],
  // an old 1 × 9 × 11 door hangs by two half-round clips up its edge, each drawn from this file
  's/2596s01.dat': [clip(AT_ORIGIN, UPRIGHT)],
  // the clip a container's door hangs by on an upright bar: half round, between two jaws
  's/64454s03.dat': [clip([0, -3.5, 0], UPRIGHT, 7)],
  // a trailer's ramp, by its two clips onto a bar; and the half-round seats under a trailer's base an axle is pressed up into
  '727.dat': [clip([-34, 0, 0], ACROSS, 4), clip([34, 0, 0], ACROSS, 4)],
  '968.dat': [clip([-18, 8, -30], ACROSS, 4), clip([18, 8, -30], ACROSS, 4)],
};
