/**
 * Where the sockets of ball joints hold their balls, set on the LDraw
 * files that draw them: LDraw draws a socket with plain shapes, so no
 * primitive marks it. Each is at the centre of the ball it holds, its axis
 * pointing out of its mouth, as a ball's points along its stem (balls.ts),
 * in its file's LDraw frame. A socket drawn in a file several parts share
 * is set on that file, so every part drawn with it has it.
 *
 * A socket's centre is where a ball sits in it: the middle of a round
 * cavity; in an older towball socket, drawn as a plain bore, as deep as the
 * ball goes, touching what closes the bore; in a ring open both ways, in
 * its middle. ballJoints.verify.test.ts checks those stops and the way
 * out of each mouth against the part's faces. It checks the sweeper's
 * prongs by their opposed holes and the shooter's magazine by the row of
 * balls that fit together inside it.
 */
import { TECHNIC_BALL_RADIUS, TOWBALL_RADIUS } from './balls.ts';
import { setJoint, type FlatConnector } from './connectors.ts';
import type { V3 } from './parse.ts';

/** A towball's socket, or a ball joint's of the same size, there, its mouth facing `out`. */
const towSocket = (at: V3, out: V3): FlatConnector => setJoint('towsocket', at, out, 2 * TOWBALL_RADIUS);
/** A Technic ball joint's socket, there, its mouth facing `out`. */
const technicSocket = (at: V3, out: V3): FlatConnector => setJoint('technicsocket', at, out, 2 * TECHNIC_BALL_RADIUS);
/** Radii in LDU: 16.5 mm, the 18 mm steel ball as LDraw draws it (22.5), and the 19 mm ball as drawn (24). */
const BALL16 = 16.5 / 0.8;
const BALL18 = 22.5;
const BALL19 = 24;
const ball16 = (at: V3, stem: V3): FlatConnector => setJoint('ball16', at, stem, 2 * BALL16);
const socket16 = (at: V3, out: V3): FlatConnector => setJoint('socket16', at, out, 2 * BALL16);
const ball18 = (at: V3, stem: V3): FlatConnector => setJoint('ball18', at, stem, 2 * BALL18);
const ball19 = (at: V3, stem: V3): FlatConnector => setJoint('ball19', at, stem, 2 * BALL19);

export const BALL_SOCKETS: Readonly<Record<string, readonly FlatConnector[]>> = {
  // LDraw's Joint-8 sockets, about their own origins: with friction (joint8socket1.dat draws this one too) and free and square
  'joint8socket2.dat': [towSocket([0, 0, 0], [0, 0, -1])],
  'joint8socket3.dat': [towSocket([0, 0, 0], [0, 0, -1])],
  // towball sockets drawn as bores, the ball as deep as it goes: plates with a socket on an end or a side, an arm piece
  '3730.dat': [towSocket([0, 4, -32], [0, 0, -1])],
  '3491.dat': [towSocket([-52, 12.4, 0], [0, 1, 0])],
  '3183a.dat': [towSocket([0, 4, -22], [0, 0, -1])],
  '3183b.dat': [towSocket([0, 4, -22], [0, 0, -1])],
  '3183c.dat': [towSocket([0, 4, -18], [0, 0, -1])],
  '3613.dat': [towSocket([0, 0, -22], [0, 0, -1])],
  // The street sweeper holds the ball between two flat prongs, centred on their opposed holes.
  '2578a.dat': [towSocket([0, 0, 0], [0, 0, 1])],
  // a Technic steering arm's two, above and below its pivot, open to the side the suspension arms come from
  '6571.dat': [towSocket([0, -20, 0], [0, 0, 1]), towSocket([0, 20, 0], [0, 0, 1])],
  // the rings at the ends of Technic steering links, a ball pushed up into them from below: open both ways, with a stop above, with
  // a ridge below
  's/2739as01.dat': [towSocket([0, 0, 0], [0, 1, 0])],
  's/32005s01.dat': [towSocket([0, 0, 0], [0, 1, 0])],
  's/32293s01.dat': [towSocket([0, 0, 0], [0, 1, 0])],
  // a locking hinge's, between its fingers
  's/30396s01.dat': [towSocket([0, 0, 10], [0, 0, 1])],
  // Technic ball sockets: a connector block's, open below; a connector's with a rubber insert, or without
  '32172.dat': [technicSocket([0, 0, 0], [0, 1, 0])],
  '47325.dat': [technicSocket([0, 0, -20], [0, 0, -1])],
  // bricks 2 x 2 with a ball socket, of each type
  '57910.dat': [technicSocket([40, 10, 0], [1, 0, 0])],
  '62712.dat': [technicSocket([40, 10, 0], [1, 0, 0])],
  '92013.dat': [technicSocket([40, 10, 0], [1, 0, 0])],
  '67696.dat': [technicSocket([40, 10, 0], [1, 0, 0])],
  // Constraction connectors' and limbs' sockets, single or one at each end: angled, round, straight, and the quarter of one LDraw
  // draws the square based and the reinforced ones with
  's/60176s01.dat': [technicSocket([0, 0, -19.9], [0, 0, -1])],
  's/32174s01.dat': [technicSocket([0, 0, -19.5], [0, 0, -1])],
  's/89650s01.dat': [technicSocket([0, 0, 0.5], [0, 0, 1])],
  's/50898s01.dat': [technicSocket([0, 0, -19.7], [0, 0, -1])],
  's/90617s04.dat': [technicSocket([0, 0, 0.2], [0, 0, 1])],
  // A shell clips over a beam's middle ball from the side. The beam passes through its jaws along Z in this file.
  's/90640s03.dat': [technicSocket([0, 0, 0], [0, 0, 1])],
  '67695.dat': [technicSocket([0, 0, -20], [0, 0, -1])],
  '93571.dat': [technicSocket([0, 0, -20.1], [0, 0, -1])],
  // Constraction feet, open above
  '41668.dat': [technicSocket([0, 0, -2], [0, -1, 0])],
  '32475.dat': [technicSocket([0, 0, 0], [0, -1, 0])],
  '62386.dat': [technicSocket([0, 0, 0], [0, -1, 0])],
  // a 2 × 4 plate's socket on its top, a half-pipe open upwards
  '3779.dat': [towSocket([20, -12, 0], [0, -1, 0])],
  // The bottom sphere rests on the shooter's floor at Y = 27. With the magazine 60 up and 20 forward on its axle,
  // three more touch in a column that bends 22.5° with the magazine. The last one stands proud of the opening.
  '54271.dat': [socket16([0, 27 - BALL16, -70], [0, 0, -1])],
  '53550.dat': [
    socket16([0, 87 - 3 * BALL16, -50], [0, -1, 0]),
    socket16([0, -16.05, -47.46], [0, -0.924, 0.383]),
    socket16([0, -54.16, -31.68], [0, -0.924, 0.383]),
  ],
  // an 18 mm steel ball's socket, the ball at its origin in LDraw's own assembly, its mouth away from the frame; a 19 mm ball's, the ball set 46 above the beam
  '92911.dat': [setJoint('socket18', [0, 0, 0], [0, 0, -1], 2 * BALL18)],
  // the cavity is drawn a little larger than the 19 mm ball
  '39370.dat': [setJoint('socket19', [0, 46, 0], [0, 1, 0], 48.6)],
};

/**
 * Balls LDraw draws with plain shapes, or of a size other than a towball's
 * and a Technic ball's, set on the file that draws them. A Technic ball
 * here is pointed along its stem once the part is drawn (ballStems), which
 * is the line of the two sides that hold it when a fork or a hole through
 * it does. A loose ball of another size, nothing joining it, points up.
 */
export const FIXED_BALLS: Readonly<Record<string, readonly FlatConnector[]>> = {
  // the ball in the middle of a Constraction limb, held in its fork
  's/90617s01.dat': [setJoint('technicball', [0, 0, 0], [0, -1, 0], 2 * TECHNIC_BALL_RADIUS)],
  // A beam's middle ball, held along Z with a pin hole through Y, and a loose ball with an axle hole right through it.
  's/98577s02.dat': [{ ...setJoint('technicball', [0, 0, 0], [0, 0, 1], 2 * TECHNIC_BALL_RADIUS), throughBall: true }],
  '53585.dat': [setJoint('technicball', [0, 0, 0], [0, 1, 0], 2 * TECHNIC_BALL_RADIUS)],
  '54821.dat': [ball16([0, 0, 0], [0, -1, 0])],
  '99948.dat': [ball18([0, 0, 0], [0, -1, 0])],
  '52629.dat': [ball19([0, 0, 0], [0, -1, 0])],
};
