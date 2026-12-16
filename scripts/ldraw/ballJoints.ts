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
 * its middle. ballJoints.verify.test.ts checks each against its part's
 * faces: a ball there meets them, goes no further in, and has a clear way
 * straight out of the mouth, the way most ways out of the socket lead.
 */
import { TECHNIC_BALL_RADIUS, TOWBALL_RADIUS } from './balls.ts';
import { setJoint, type FlatConnector } from './connectors.ts';
import type { V3 } from './parse.ts';

/** A towball's socket, or a ball joint's of the same size, there, its mouth facing `out`. */
const towSocket = (at: V3, out: V3): FlatConnector => setJoint('towsocket', at, out, 2 * TOWBALL_RADIUS);
/** A Technic ball joint's socket, there, its mouth facing `out`. */
const technicSocket = (at: V3, out: V3): FlatConnector => setJoint('technicsocket', at, out, 2 * TECHNIC_BALL_RADIUS);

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
  '67695.dat': [technicSocket([0, 0, -20], [0, 0, -1])],
  '93571.dat': [technicSocket([0, 0, -20.1], [0, 0, -1])],
  // Constraction feet, open above
  '41668.dat': [technicSocket([0, 0, -2], [0, -1, 0])],
  '32475.dat': [technicSocket([0, 0, 0], [0, -1, 0])],
  '62386.dat': [technicSocket([0, 0, 0], [0, -1, 0])],
};
