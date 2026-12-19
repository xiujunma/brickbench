/**
 * Where minifigure parts join, set on the LDraw files every variant of each
 * part is drawn from, so a torso's print or a leg's pattern carries them
 * along: a head on the torso's neck, the hips under its waist by the studs
 * on top of them, an arm at each shoulder and a hand at each wrist, the
 * legs on the axle across the hips. The places are where LDraw's own
 * assembled minifigures put the parts (76382.dat, a torso with arms and
 * hands; 73200b-f1.dat, hips with legs); the figures verify test checks
 * them against those files. Dual-moulded arms and legs, drawn from files
 * of their own, join where the classic ones do (16360.dat, 21019b.dat), and
 * so do other arms and legs LDraw puts on a classic torso or classic hips:
 * long ones, wings, flippers, robots' (87858.dat, 10677.dat, 87857.dat and
 * others). Other heads join where the neck hole opens at the underside.
 * Where a mould has no cylinder primitive, the checks measure room for
 * the neck against the faces of the head. The small baby's peg takes
 * heads of its own size. The big figure uses axle pins at the shoulders.
 *
 * A Friends figure joins by joints of its own, which fit no minifigure's:
 * its head on a peg on top of its torso, the peg's top against the top of
 * the hole in the head; its arms by pins in holes in the torso's sides,
 * each arm's shoulder against the hole's mouth; and its torso on its hips
 * by a socket under it, which a peg on top of the hips goes up into, the
 * torso's underside on the hips' top. LDraw's own whole figures put them
 * there (92198p04c01.dat, 92240c01.dat and others). Each joint is in its
 * file's LDraw frame.
 */
import { setJoint as joint, type FlatConnector } from './connectors.ts';
import type { V3 } from './parse.ts';

const UP: V3 = [0, 1, 0];
const ACROSS: V3 = [1, 0, 0];
const ALONG: V3 = [0, 0, 1];

/** A head's underside, `under` LDU under its origin, where the hole the neck goes up into opens: 24 under the hollow stud on top of a standard head. */
const headAt = (under: number): FlatConnector[] => [joint('head', [0, under, 0], UP, 4)];
const HEAD = headAt(24);
const BABY_HEAD = [joint('babyhead', [0, 0, 0], UP, 8)];
const HIP_STUD = [joint('hips', [0, 0, 0], UP, 5.5)];
/** A leg's top, on the hips' axle, where its body is drawn from. */
const LEG = [joint('leg', [0, 0, 0], ACROSS, 20)];
/** An arm's shoulder, where it turns in the torso, and a wrist, where its hand turns in it, `at` along `axis`. */
const SHOULDER_PIN = joint('arm', [0, 0, 0], ACROSS, 6);
const wrist = (at: V3, axis: V3): FlatConnector => joint('wrist', at, axis, 6);
/** The right arm's (the left one is the right one mirrored). */
const ARM = [SHOULDER_PIN, wrist([-4.994, 18.891, -9.898], [0, -1, 1])];
/** A torso's neck on its top, and its shoulders, which turn the arms about 9.8° out from upright. */
const NECK = joint('neck', [0, 0, 0], UP, 4);
const SHOULDERS = [joint('shoulder', [-15.552, 9, 0], [0.985, 0.17, 0], 6), joint('shoulder', [15.552, 9, 0], [0.985, -0.17, 0], 6)];
/** ... and the hips' two studs 32 under it. */
const TORSO = [NECK, joint('waist', [-10, 32, 0], UP, 5.5), joint('waist', [10, 32, 0], UP, 5.5), ...SHOULDERS];

/**
 * Heads moulded other than the classic one. For each mould, a file shared by
 * its prints and the height of the neck opening below that file's origin.
 * Ears, hair and tentacles may hang well below it.
 */
const OTHER_HEADS: Readonly<Record<string, number>> = {
  // with a solid stud, with a stud with a small hole, a robot's, with a vented stud, the old classic one's other half
  's/3626as01.dat': 24,
  's/6947s01.dat': 24,
  's/98384s01.dat': 24,
  's/28621s01.dat': 24,
  's/3626bs01.dat': 24,
  's/43693s00.dat': 24,
  // cuboid, cuboid with a raised rectangle, round, giant, and three tall ones of 2 × 2 studs
  's/19729s01.dat': 33,
  's/23766s01.dat': 36.5,
  's/29030s02.dat': 32,
  's/79435s01.dat': 32,
  's/67902s01.dat': 32,
  's/67649s01.dat': 40,
  's/67650s01.dat': 56,
  's/67887s01.dat': 32,
  // heads drawn about their underside
  's/12607s01.dat': 0,
  's/13195s01.dat': 0,
  's/13809s01.dat': 0,
  's/14396s01.dat': 0,
  's/15522s01.dat': 0,
  's/15523s01.dat': 0,
  's/15524s01.dat': 0,
  's/15525s01.dat': 0,
  's/15527s01.dat': 0,
  's/15529s01.dat': 0,
  's/18955s00.dat': 0,
  's/24629s01.dat': 0,
  's/24633s00.dat': 0,
  's/26051s01.dat': 0,
  's/26056s03.dat': 0,
  's/27956s01.dat': 0,
  's/31512s01.dat': 0,
  's/30480s00.dat': 0,
  's/41880s01.dat': 0,
  's/42109s01.dat': 0,
  's/43745s01.dat': 0,
  's/47545s01.dat': 0,
  's/49588s01.dat': 0,
  's/54873s01.dat': 0,
  's/57901s01.dat': 0,
  's/61200s01.dat': 0,
  's/64767s01.dat': 0,
  's/64805s01.dat': 0,
  's/64808s01.dat': 0,
  's/69974s01.dat': 0,
  's/74604s03.dat': 0,
  's/84859s01.dat': 0,
  's/84860s01.dat': 0,
  's/84861s00.dat': 0,
  's/84862s01.dat': 0,
  's/84863s00.dat': 0,
  's/85947s01.dat': 0,
  's/87570s01.dat': 0,
  's/89515s01.dat': 0,
  's/89534s01.dat': 0,
  's/89646s01.dat': 0,
  's/89647s01.dat': 0,
  's/89677s01.dat': 0,
  's/92759s01.dat': 0,
  's/93064s01.dat': 0,
  's/93065s01.dat': 0,
  's/93066s01.dat': 0,
  's/97457s00.dat': 0,
  's/97459s01.dat': 0,
  's/98150s01.dat': 0,
  's/98154s01.dat': 0,
  's/105196s01.dat': 0,
};

/** A Friends figure's shoulders, `apart` from its middle, at the mouths of the holes its arms' pins go `deep` into. */
const dollShoulders = (apart: number, deep: number): FlatConnector[] => [
  joint('dollshoulder', [-apart, 0, 0], ACROSS, deep),
  joint('dollshoulder', [apart, 0, 0], ACROSS, deep),
];
/**
 * A Friends figure's torso: the top of the peg on it its head goes on, `top`
 * high and `z` from its middle front to back, and its underside, `under`
 * low, with the socket in it its hips go into `back` from its middle.
 */
const dollTorso = (top: number, under: number, back: number, z = 0): FlatConnector[] => [
  joint('dollneck', [0, top, z], UP, 8),
  joint('dollwaist', [0, under, back], UP, 9),
];

export const MINIFIG_JOINTS: Readonly<Record<string, readonly FlatConnector[]>> = {
  // the torso's body, under every torso's print, and the torso's whose notches lock arms with integral hands; a short torso's,
  // which has a taller neck and no place for hips
  's/973s01.dat': TORSO,
  's/43370s01.dat': TORSO,
  's/98127s01.dat': [NECK, ...SHOULDERS],
  's/3626bs02.dat': HEAD,
  's/3626cs01.dat': HEAD,
  's/3626cs02.dat': HEAD,
  // The two studs on the hips also come without base edges, as on a ghost or genie.
  'hipstud.dat': HIP_STUD,
  'hipstuda.dat': HIP_STUD,
  // the hips' body: the axle the legs turn on, 12 LDU down, right across
  's/3815bs01.dat': [joint('hip', [0, 12, 0], ACROSS, 40)],
  's/3817cs01.dat': LEG,
  's/3817cs02.dat': LEG,
  // the right arm's inner half (the left arm is the right one mirrored): its shoulder, and the wrist its hand turns in
  's/3818s01.dat': ARM,
  // the dual-moulded right arm's upper inner half, and the left leg's (the right leg is drawn from it too)
  's/16000s03.dat': ARM,
  's/20460bs04.dat': LEG,
  // other arms that go on a classic torso: long ones, whose hands go on further down; bird wings, flippers, a robot's and a robotic one
  // with a blaster; bat and pterodactyl wings, which hold hands at their tips; arms with integral hands
  's/87774s01.dat': [SHOULDER_PIN, wrist([-6.897, 24.607, -15.896], [0.035, -0.551, 0.833])],
  's/11263s01.dat': [SHOULDER_PIN],
  's/24074s01.dat': [SHOULDER_PIN],
  's/62691s01.dat': [SHOULDER_PIN],
  '34335.dat': [SHOULDER_PIN],
  's/10303s01.dat': [SHOULDER_PIN, wrist([-19.982, 0, -11.989], [0.551, 0, 0.833])],
  's/6954s01.dat': [SHOULDER_PIN, wrist([-20.012, 0, -11.491], [0.551, 0, 0.833])],
  '43369.dat': [SHOULDER_PIN],
  // other legs that go on classic hips: long ones, medium ones, a faun's, spring prosthetics, a robotic one, a wooden one
  's/99100s02.dat': LEG,
  's/37366s02.dat': LEG,
  's/24083s01.dat': LEG,
  's/80690s01.dat': LEG,
  '10177b.dat': LEG,
  '2532.dat': LEG,
  ...Object.fromEntries(Object.entries(OTHER_HEADS).map(([file, under]) => [file, headAt(under)])),
  // a hand, by the pin along its Z it turns on, and its grip, which holds a bar like a clip
  '3820.dat': [joint('hand', [0, 0, 0], [0, 0, 1], 13), joint('clip', [0, -0.823, -9.895], [0, -0.9681, -0.2504], 11)],

  // The small baby's neck peg fits the hole at the underside of its head (25128p01c01).
  's/25128s01.dat': [joint('babyneck', [0, -24, 0], UP, 8)],
  's/24581s01.dat': BABY_HEAD,
  's/73125s01.dat': BABY_HEAD,
  's/33464s01.dat': BABY_HEAD,
  's/35530s01.dat': BABY_HEAD,
  's/100662s01.dat': BABY_HEAD,
  // Maggie takes a standard head and arms. Her body's !HELP gives the shoulder positions and their 3.576° slope.
  '15526.dat': [NECK, joint('shoulder', [-13.5, 8, 0], [1, 0.0625, 0], 6), joint('shoulder', [13.5, 8, 0], [1, -0.0625, 0], 6)],

  // Big figures use axle pins at the shoulders and the hands' own pins at the wrists (10128p01c01).
  // The other arm and hand are drawn by mirroring these. The hand grips a bar from Y = -9.745 up to its tapered edge.
  '10154.dat': [joint('axlehole', [10, 0, 0], ACROSS, 20), joint('pinhole', [30, 40, -31], ALONG, 18)],
  '10127.dat': [joint('clip', [0, -14.1, -20], UP, 8.71)],

  // The rod holes in both mechanical forearms and the two in the shoulder. Each axis points out of the open end.
  '53989.dat': [joint('rodhole', [33, 17.5, 0], ACROSS, 10)],
  '98313.dat': [joint('rodhole', [33, 17.5, 0], ACROSS, 10)],
  '22392.dat': [joint('rodhole', [-15, 4, 0], UP, 12), joint('rodhole', [-4, 0, 0], ACROSS, 8)],
  // The drone's four arms each take a propeller on a pin half a bar's diameter.
  's/66967s01.dat': [joint('rotorhole', [21, -8, 21], UP, 5)],
  '54568.dat': [joint('rotorpin', [0, 0, 0], UP, 5)],

  // Friends figures: the girl's, boy's and woman's torso; the man's, wider; the dual-moulded torsos' inner mould, under all four,
  // and the outer moulds' shoulders, the man's wider
  's/92241s01.dat': [...dollTorso(-18.3, 18, -1), ...dollShoulders(11, 7)],
  's/92242s01.dat': [...dollTorso(-19.8, 16.5, -1), ...dollShoulders(12.5, 8.5)],
  's/1006030s01.dat': dollTorso(-19.3, 17, -0.8, 0.2),
  's/1006030s02.dat': dollShoulders(11, 7),
  's/1011355s01.dat': dollShoulders(12.5, 8.5),
  // the left arm, a woman's and a man's (the right arm is the left one mirrored), by its shoulder, which turns on the pin in it
  's/92244s01.dat': [joint('dollarm', [0, 0, 0], ACROSS, 7)],
  // (an arm stump, drawn as a woman's arm is about its pin)
  's/2758s01.dat': [joint('dollarm', [0, 0, 0], ACROSS, 7)],
  's/92246s01.dat': [joint('dollarm', [0, 0, 0], ACROSS, 8.5)],
  // a girl's head and a man's, by the top of the hole in them
  's/92198s01.dat': [joint('dollhead', [0, 14.8, 0], UP, 8)],
  's/92240s01.dat': [joint('dollhead', [0, 16.3, 0], UP, 8)],
  // the hips, with a thick hinge and a thin one, by the top of each round their peg
  '92248.dat': [joint('dollhips', [0, -11.4, 0.2], UP, 9)],
  '1015152.dat': [joint('dollhips', [0, -11.4, -0.3], UP, 9)],

  // a skeleton, from LDraw's own assembled one (6260c01): the neck at the origin, where the head's joint lands, and the shoulders,
  // where the arms are set, their pins along Z. The legs already go on by the clips at their tops and the bars across the hips
  '6260.dat': [joint('neck', [0, 0, 0], UP, 4), joint('shoulder', [-21.2, 6.8, 0], ALONG, 6), joint('shoulder', [21.2, 6.8, 0], ALONG, 6)],
  '6265.dat': [joint('arm', [0, 0, 0], UP, 6)],
  // heads with no neck-hole primitive and no assembled figure: the joint at the underside, where a neck meets the head
  's/30483s01.dat': headAt(34.2),
  's/54872s01.dat': headAt(32),
  '92743.dat': headAt(43.9),
  '30371.dat': headAt(43.9),
  // a Friends baby: the top of the hole in the head. The body's neck peg is drawn in two mirrored halves
  // (s/111388s02), so the joint is on the body they share, at the peg's top, a little forward of centre
  's/6569s01.dat': [joint('dollhead', [0, -7.3, 0], UP, 8)],
  's/111388s01.dat': [joint('dollneck', [0, -32.5, 1], UP, 8)],
};
