/**
 * Checks the clips of half a turn and of odd shapes set by hand on parts
 * LDraw draws with plain shapes (clipJoints.ts): those LDraw's own
 * assemblies show something in (a wheelbarrow's axle, a Fabuland ladder's
 * pivots in its support, a winch drum's axle in its base's bearings), and
 * those any bar goes into (a bar with two clips, an old door's, the doors
 * of containers, a trailer's ramp and the axle seats under a trailer's
 * base). And what two parts named with a clip hold instead: a fishing
 * rod's slit ring takes a bar through it, as a hole does, and a hair
 * piece's clip is a hair clip. library.verify.test.ts checks that each
 * clip set by hand is drawn as one from end to end, and each bar as a rod.
 *
 * Opt-in because it needs the library on disk:
 *   LDRAW_DIR=/path/to/ldraw bun test verify
 */
import { describe, expect, it } from 'bun:test';
import type { FlatConnector } from './connectors.ts';
import { connectionsOf, freeClips, freeOf, joinsOf } from './libraryShapes.verify.ts';

const LDRAW_DIR = process.env['LDRAW_DIR'];

const round = (v: number): number => Math.round(v * 100) / 100 + 0;
/** A joint in a part's LDraw frame: where its middle is, the way its line runs (either way along it) and how long it is. */
const placed = (joint: FlatConnector): string => `${joint.at.map(round)} along ${joint.axis.map((v) => Math.abs(Math.round(v))).join('')} ${round(joint.length)} long`;
/** Where a file's part has its free clips, or its free joints of another kind. */
const freeAt = (file: string, kind: FlatConnector['kind'] = 'clip'): string[] =>
  connectionsOf(file)
    .filter((j) => j.kind === kind)
    .map(placed)
    .sort();
/** How many of the joints a file is drawn with are of a kind, its own parts' among them. */
const drawn = (file: string, kind: FlatConnector['kind']): number => joinsOf(file).filter((j) => j.kind === kind).length;

describe.skipIf(!LDRAW_DIR)('the clips of half a turn and of odd shapes LDraw draws with plain shapes', () => {
  it('holds a bar in each of the two clips of a bar with two clips, open upwards side by side', () => {
    expect(freeAt('48457.dat')).toEqual(['-10,-46.25,0 along 100 7.5 long', '10,-46.25,0 along 100 7.5 long']);
    expect(freeOf('48457.dat')).toBe('clip clip');
  });

  it('clips a wheelbarrow’s axle under it, as LDraw’s wheelbarrow with its wheels has it', () => {
    // a half-round seat each side, under the tray, where the axle goes through the wheelbarrow's sides
    expect(freeAt('276.dat')).toEqual(['-33.5,10,0 along 100 4 long', '33.5,10,0 along 100 4 long']);
    // with its wheels, the axle fills both, and is free still between them; the handles and the legs are bars as before
    expect(drawn('276c01.dat', 'clip')).toBe(2);
    expect(freeClips('276c01.dat')).toEqual([]);
    expect(freeOf('276c01.dat')).toBe('bar bar bar bar bar');
  });

  it('seats a Fabuland ladder’s pivots in its support, as LDraw’s ladder lowered on its support has them', () => {
    expect(freeAt('3999.dat')).toEqual(['16,-52,-18 along 001 4 long', '16,-52,18 along 001 4 long']);
    // the ladder's pivots, short closed cylinders either side of its foot, are bars as long
    expect(freeAt('4000.dat', 'bar')).toEqual(['0,0,-18.5 along 001 4 long', '0,0,18.5 along 001 4 long']);
    // on its support, each pivot fills its seat: nothing is left free
    expect(drawn('4000c01.dat', 'clip')).toBe(2);
    expect(drawn('4000c01.dat', 'bar')).toBe(2);
    expect(freeOf('4000c01.dat')).toBe('');
  });

  it('holds a winch drum’s axle in its base’s four bearings, as LDraw’s winch with its drum has it', () => {
    // half-round bearings in the base's outer and inner walls, either side; its hollow studs take bars as before
    expect(freeAt('3750c01.dat')).toEqual([
      '-22,18,0 along 100 4 long',
      '-38,18,0 along 100 4 long',
      '22,18,0 along 100 4 long',
      '38,18,0 along 100 4 long',
    ]);
    expect(freeOf('3750c01.dat')).toBe('clip clip clip clip barhole barhole barhole barhole');
    // with its drum, the drum's axle fills all four
    expect(drawn('73037.dat', 'clip')).toBe(4);
    expect(freeClips('73037.dat')).toEqual([]);
  });

  it('hangs an old door and the doors of containers on an upright bar by their clips', () => {
    // a 1 × 9 × 11 door: two clips up its edge, drawn from one file
    expect(freeAt('2596.dat')).toEqual(['0,180,0 along 010 8 long', '0,244,0 along 010 8 long']);
    // the front of an arcade game cabinet and the back of a container box: two bar holder clips each, drawn from one file
    expect(freeAt('65067.dat')).toEqual(['70,109.5,54 along 010 7 long', '70,50.5,54 along 010 7 long']);
    expect(freeAt('64454.dat')).toEqual(['-90,109.5,0 along 010 7 long', '-90,50.5,0 along 010 7 long']);
  });

  it('clips a trailer’s ramp onto a bar, and seats an axle under a trailer’s base', () => {
    expect(freeAt('727.dat')).toEqual(['-34,0,0 along 100 4 long', '34,0,0 along 100 4 long']);
    expect(freeAt('968.dat')).toEqual(['-18,8,-30 along 100 4 long', '18,8,-30 along 100 4 long']);
  });

  it('leaves a fishing rod’s slit ring a hole for a bar, and a hair piece’s clip a hair clip', () => {
    // the ring by the rod's handle goes nearly all the way round a bar: a bar goes through it, as through the hole beside it
    expect(freeOf('93222.dat')).toBe('bar barhole');
    expect(freeAt('93222.dat', 'barhole')).toEqual(['6,-24,-16 along 100 4 long']);
    // the clip on the side of a long wavy hair piece is a hair clip, moulded on and printed on its printed version: it holds nothing
    expect(freeOf('68508.dat')).toBe('');
    expect(freeOf('68508p01.dat')).toBe('');
  });
});
