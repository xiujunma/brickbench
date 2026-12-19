/**
 * Checks the hinges set by hand on parts LDraw draws with plain shapes
 * (hingeJoints.ts) that pair with nothing but their own kind: hinge plates
 * whose fingers are not the older plates' or a click hinge's, an
 * articulated joint, a plate that links into a chain, and the rods of
 * digger arms and the seats that go on them; and the older plates' fingers
 * where forklift rails are drawn with them. library.verify.test.ts checks
 * that every hand-set hinge is where its part's round surfaces are centred.
 *
 * Opt-in because it needs the library on disk:
 *   LDRAW_DIR=/path/to/ldraw bun test verify
 */
import { describe, expect, it } from 'bun:test';
import type { FlatConnector } from './connectors.ts';
import { flattener, freeOf, joinsOf, rodAt, together, trianglesOf, wallAt, withModel } from './libraryShapes.verify.ts';

const LDRAW_DIR = process.env['LDRAW_DIR'];

/** Where along a joint's line, from its middle, a part is drawn with a rod a bar's radius round it ('+') or not ('.'), at -8, -4, 0, 4 and 8 LDU. */
const rodsAlong = (file: string, joint: FlatConnector | undefined): string => {
  if (!joint) throw new Error(`${file}: no joint`);
  return [-8, -4, 0, 4, 8].map((s) => (rodAt(file, joint, s) ? '+' : '.')).join('');
};
const round = (v: number): number => Math.round(v * 100) / 100 + 0;
/** Two parts drawn together, the second where `placed` (an LDraw reference's position and matrix) puts it: their joints. */
const pair = (first: string, placed: string, second: string): FlatConnector[] =>
  joinsOf('pair.ldr', withModel('pair.ldr', `1 16 0 0 0 1 0 0 0 1 0 0 0 1 ${first}\n1 16 ${placed} ${second}`));

describe.skipIf(!LDRAW_DIR)('the hinges LDraw draws with plain shapes', () => {
  it('closes the octagonal canopy flush with the cockpit rim on two hinge bricks, as in set 6575', () => {
    const cockpit = '2618.dat';
    expect(joinsOf(cockpit).some((c) => c.kind === 'octoholder' || c.kind === 'hingebase')).toBe(false);
    expect(flattener.flatten(cockpit).topStuds.filter(([, , z]) => z === 90)).toEqual(
      expect.arrayContaining([-30, -10, 10, 30].map((x) => [x, 0, 90])),
    );
    const [base] = joinsOf('3937.dat');
    if (!base) throw new Error('missing hinge base');
    const rim = Math.min(...trianglesOf(cockpit).flatMap((t) => [t.a[1], t.b[1], t.c[1]]));
    // The ledge is one brick below the rim and a 3937 stands on the brick on it. Its pivot is 14 above its foot.
    const hinges = [-20, 20].map((x) => `1 16 ${x} -48 90 1 0 0 0 1 0 0 0 1 3937.dat`);
    for (const file of ['2598.dat', '2598ps1.dat', '2598ps2.dat']) {
      const lip = Math.max(...trianglesOf(file).flatMap((t) => [t.a[1], t.b[1], t.c[1]]));
      const closed = `1 16 0 ${rim - lip} 0 1 0 0 0 1 0 0 0 1 ${file}`;
      const model = withModel('cockpit.ldr', [...hinges, closed].join('\n'));
      expect(together(joinsOf('cockpit.ldr', model), 'hingebase', 'hingetop', true)).toBe(2);
      const tops = joinsOf(file).filter((c) => c.kind === 'hingetop');
      expect(tops).toHaveLength(2);
      for (const top of tops) {
        for (const s of [-18, 18]) {
          expect(rodAt(file, top, s)).toBe(true);
          expect(wallAt('3937.dat', base, s).inwards).toBeGreaterThan(0.65);
        }
        expect(rodAt(file, top, 0)).toBe(false);
      }
    }
  });

  it('finds a hinge plate’s wide finger, and the two at the edges of another that it goes between', () => {
    expect(freeOf('u1125.dat')).toBe('widefinger');
    expect(freeOf('u1126.dat')).toBe('edgefingers');
    const [wide] = joinsOf('u1125.dat');
    const [edges] = joinsOf('u1126.dat');
    // across each plate, 10 LDU beyond its end and half way up it, as the older hinge plates' fingers are
    for (const joint of [wide, edges]) expect(joint?.at.map(round)).toEqual([30, 4, 0]);
    // one finger 12 LDU wide in the middle; one at each edge, the 12 between them free
    expect(rodsAlong('u1125.dat', wide)).toBe('.+++.');
    expect(rodsAlong('u1126.dat', edges)).toBe('+...+');
  });

  it('finds the two hinge plates’ three fingers side by side at the foot of forklift rails, drawn as LDraw draws a hinge plate’s', () => {
    const rails = joinsOf('4518a.dat').filter((j) => j.kind === 'fingers3');
    expect(rails.map((j) => j.at.map(round))).toEqual([
      [-10, 0, 0],
      [10, 0, 0],
    ]);
    const [plate] = joinsOf('4275b.dat').filter((j) => j.kind === 'fingers3');
    for (const rail of rails) expect(rodsAlong('4518a.dat', rail)).toBe(rodsAlong('4275b.dat', plate));
    // the rails and their forks, complete, keep both: nothing of theirs is in them
    expect(freeOf('4518a.dat')).toBe('fingers3 fingers3');
    expect(freeOf('4518ac01.dat')).toBe('fingers3 fingers3');
  });

  it('puts an articulated joint’s female half on its male’s pin as sets have it: turned half round, in line', () => {
    expect(freeOf('3639.dat')).toBe('jointmale');
    expect(freeOf('3640.dat')).toBe('jointfemale');
    // the female's knuckles, over and under the male's, on its pin
    expect(together(pair('3639.dat', '0 0 -120 -1 0 0 0 1 0 0 0 -1', '3640.dat'), 'jointmale', 'jointfemale')).toBe(1);
  });

  it('links one 2 × 2 plate with hinges to the next: its hooks round the thin rod between the next one’s knuckles', () => {
    expect(freeOf('271.dat')).toBe('linkrod linkhook');
    expect(together(pair('271.dat', '0 0 40 1 0 0 0 1 0 0 0 1', '271.dat'), 'linkhook', 'linkrod')).toBe(1);
    // the knuckles at the ends and the middle, a bar's radius round; the hooks and the rod between, half that
    const [rod, hook] = joinsOf('271.dat');
    expect(rodsAlong('271.dat', rod)).toBe('..+..');
    if (!rod || !hook) throw new Error('271: no rod or hook');
    for (const s of [-8, 8]) expect(`${s} ${rodAt('271.dat', rod, s, 2)}`).toBe(`${s} true`);
  });

  it('seats a bucket on the rod of a digger’s arm where the arm’s note says to put it, and finds the rods and seats of the rest', () => {
    // 3314's own note: "Place Excavator Bucket 784 ... at {79.572 -38.97 0}"
    expect(together(pair('3314.dat', '79.572 -38.97 0 1 0 0 0 1 0 0 0 1', '784.dat'), 'hingerod', 'hingeseat')).toBe(1);
    // the rods of the arm and of a 2 × 4 hinge plate with a bucket holder, held in their middles; the seats of the 2 × 4 hinge plate
    // that goes on them, and of the buckets
    for (const [file, kind] of [
      ['3314.dat', 'hingerod'],
      ['3315.dat', 'hingerod'],
      ['3597.dat', 'hingeseat'],
      ['784.dat', 'hingeseat'],
      ['2347.dat', 'hingeseat'],
    ] as const) {
      expect(`${file} ${freeOf(file)}`).toBe(`${file} ${kind}`);
    }
    for (const file of ['3314.dat', '3315.dat']) expect(`${file} ${rodsAlong(file, joinsOf(file)[0])}`).toBe(`${file} ++.++`);
  });
});
