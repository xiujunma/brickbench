/**
 * Checks how far past each end of a bar or an axle the build lets a part
 * on it hang off it (pastEnds in bare.ts), on parts of the real library:
 * off a free end as far as any part does, off no end its part holds or
 * goes on past, a handle's post, an axle's stop or a pin's collar.
 *
 * Opt-in because it needs the library on disk:
 *   LDRAW_DIR=/path/to/ldraw bun test verify
 */
import { describe, expect, it } from 'bun:test';
import { connectionsOf } from './libraryShapes.verify.ts';

const LDRAW_DIR = process.env['LDRAW_DIR'];

/** How far past each end of each bar or axle of a file's part a part may hang off it, in LDU to a hundredth: past the end its axis points from, then past the other. */
const pastOf = (file: string, kind: 'bar' | 'axle'): (readonly number[] | undefined)[] =>
  connectionsOf(file)
    .filter((c) => c.kind === kind)
    .map((c) => c.overhang?.map((v) => Math.round(v * 100) / 100 + 0));

describe.skipIf(!LDRAW_DIR)('how far past the ends of its bars and axles a part may hang off them', () => {
  it('lets a clip hang off a handle’s free ends as far as any clip does, and off neither end of a stretch its posts hold', () => {
    // a plate with a handle on two posts, the handle free past them, its stretches drawn along -x: the one at +x has its free end where its
    // axis points from, the one at -x where it points to
    expect(pastOf('2540.dat', 'bar')).toEqual([
      [12, 0],
      [0, 0],
      [0, 12],
    ]);
    // a plate with a handle held at both ends; a bar 3 long, free at both; an antenna on its base, free at its top only
    expect(pastOf('48336.dat', 'bar')).toEqual([[0, 0]]);
    expect(pastOf('87994.dat', 'bar')).toEqual([[12, 12]]);
    expect(pastOf('3957.dat', 'bar')).toEqual([[12, 0]]);
  });

  it('lets a clip hang off a rounded tip no wider than the bar, as a minifigure handlebar’s grips end', () => {
    const [left, middle, right] = pastOf('30031.dat', 'bar');
    expect([left?.[0], right?.[0]]).toEqual([12, 12]);
    expect(middle).toEqual([0, 0]);
  });

  it('lets a part hang off an axle’s free end as far as two studs, and off no end its stop, its stud or its pin holds', () => {
    expect(pastOf('3704.dat', 'axle')).toEqual([[40, 40]]);
    // an axle 3 with a stud, an axle 4 with a stop at its end, an axle pin
    expect(pastOf('6587.dat', 'axle')).toEqual([[40, 0]]);
    expect(pastOf('87083.dat', 'axle')).toEqual([[40, 0]]);
    expect(pastOf('3749.dat', 'axle')).toEqual([[40, 0]]);
    // an axle 5.5 with a stop between its two stretches: each free at its own end only
    expect(pastOf('32209.dat', 'axle')).toEqual([
      [40, 0],
      [0, 40],
    ]);
  });
});
