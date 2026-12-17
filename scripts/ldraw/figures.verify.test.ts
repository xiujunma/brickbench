/**
 * Checks that figures go together where LDraw's own assembled ones put
 * their parts: minifigures, their arms, legs and torsos of other moulds,
 * heads of other moulds, and Friends figures.
 *
 * Opt-in because it needs the library on disk:
 *   LDRAW_DIR=/path/to/ldraw bun test verify
 */
import { describe, expect, it } from 'bun:test';
import { Flattener } from './flatten.ts';
import { freeOf, joinsOf, library, together, withModel } from './libraryShapes.verify.ts';

const LDRAW_DIR = process.env['LDRAW_DIR'];

describe.skipIf(!LDRAW_DIR)('joining figures in the real LDraw library', () => {
  it('joins minifigures where LDraw’s own assembled minifigures put their parts', () => {
    // a torso with arms and hands: both shoulders hold an arm, both wrists a hand
    const torsoWithArms = joinsOf('76382.dat');
    expect(together(torsoWithArms, 'shoulder', 'arm')).toBe(2);
    expect(together(torsoWithArms, 'wrist', 'hand')).toBe(2);
    // hips with legs: the legs on the hips' axle (both legs' joints are one place, so kept once)
    expect(together(joinsOf('73200b-f1.dat'), 'hip', 'leg')).toBe(1);
    // a head sitting on the torso's shoulders, its neck in it, and the hips under the torso by their two studs
    const figure = ['1 16 0 0 0 1 0 0 0 1 0 0 0 1 973.dat', '1 16 0 -24 0 1 0 0 0 1 0 0 0 1 3626b.dat', '1 16 0 32 0 1 0 0 0 1 0 0 0 1 3815b.dat'].join('\n');
    const whole = joinsOf('figure.ldr', withModel('figure.ldr', figure));
    expect(together(whole, 'neck', 'head')).toBe(1);
    expect(together(whole, 'waist', 'hips')).toBe(2);
    // the head's joint is at its underside, which rests on the torso's top
    const head = new Flattener(library).flatten('3626b.dat');
    expect(Math.max(...head.triangles.flatMap((t) => [t.a[1], t.b[1], t.c[1]]))).toBeCloseTo(joinsOf('3626b.dat')[0]?.at[1] ?? NaN, 1);
    // printed variants carry their part's joints: a printed torso, a head with the other hollow stud, a right leg
    expect(joinsOf('973p01.dat').map((j) => j.kind)).toEqual(['neck', 'waist', 'waist', 'shoulder', 'shoulder']);
    // (its hollow stud holds a bar)
    expect(joinsOf('3626c.dat').map((j) => j.kind)).toEqual(['head', 'barhole']);
    expect(joinsOf('3816c.dat').map((j) => j.kind)).toEqual(['leg']);
  });

  it('joins minifigures’ dual-moulded arms and legs where LDraw puts the classic ones', () => {
    // a torso with dual-moulded arms and hands: both shoulders hold an arm, both wrists a hand
    const torsoWithArms = joinsOf('16360.dat');
    expect(together(torsoWithArms, 'shoulder', 'arm')).toBe(2);
    expect(together(torsoWithArms, 'wrist', 'hand')).toBe(2);
    // hips with dual-moulded legs on their axle
    expect(together(joinsOf('21019b.dat'), 'hip', 'leg')).toBe(1);
    // each arm and leg, printed or not, has its joints once
    for (const file of ['16000p00.dat', '16001p04.dat', '16000pdg8.dat', '16001pdg6.dat']) expect(`${file} ${joinsOf(file).map((j) => j.kind)}`).toBe(`${file} arm,wrist`);
    for (const file of ['20460bp0e.dat', '20461bp0e.dat', '20460bpx2.dat', '20460bpdg3.dat']) expect(`${file} ${joinsOf(file).map((j) => j.kind)}`).toBe(`${file} leg`);
  });

  it('joins minifigures’ other arms, legs and torsos where LDraw’s own assembled minifigures put them', () => {
    // arms at a torso's shoulders, and hands at the wrists of those that hold them: long arms; bird wings; flippers; a robot arm and a
    // robotic blaster arm, each with a classic arm and its hand; bat wings and pterodactyl wings, with hands at their tips; arms with
    // integral hands, on the torso whose notches lock them; dual-moulded arms on a short torso
    for (const [file, arms, hands] of [
      ['87858.dat', 2, 2],
      ['11938.dat', 2, 0],
      ['24319.dat', 2, 0],
      ['63208.dat', 2, 1],
      ['34412.dat', 2, 1],
      ['10677.dat', 2, 2],
      ['u9090.dat', 2, 2],
      ['43418-f1.dat', 2, 0],
      ['34777pd7f.dat', 2, 2],
    ] as const) {
      const joins = joinsOf(file);
      expect(`${file} ${together(joins, 'shoulder', 'arm')} ${together(joins, 'wrist', 'hand')}`).toBe(`${file} ${arms} ${hands}`);
    }
    // what is left free of a torso with its arms: the neck, the waist where it has hips, and the hands' grips
    expect(freeOf('87858.dat')).toBe('neck waist waist clip clip');
    expect(freeOf('34777pd7f.dat')).toBe('neck clip clip');
    // legs on the hips' axle: long legs, with a closed hole and an open one; medium legs; a faun's; spring prosthetics; a robotic leg and a
    // wooden one, each beside a classic leg
    for (const file of ['87857.dat', '99131.dat', '37364p01.dat', '24323.dat', '105191.dat', '10679b.dat', '84637bp01.dat']) {
      expect(`${file} ${together(joinsOf(file), 'hip', 'leg')}`).toBe(`${file} 1`);
    }
    // each with its joint once, where its body is drawn from, printed or not
    for (const file of ['87775pk1.dat', '87776.dat', '99100p01.dat', '37365pdg2.dat', '37366.dat', '24082.dat', '80690p01.dat', '2532.dat']) {
      expect(`${file} ${joinsOf(file).map((j) => `${j.kind} ${j.at.map((v) => Math.round(v))}`)}`).toBe(`${file} leg 0,0,0`);
    }
  });

  it('joins heads moulded other than the classic one at the open end of the hole the neck goes up into, their underside', () => {
    // one head of each mould
    const heads = ['3626a.dat', '3626bpsr.dat', '6947.dat', '98384p01.dat', '28621p0b.dat', '19729p02.dat', '23766.dat', '29272.dat', '29030p01.dat'];
    const more = ['79435.dat', '67902.dat', '67649p01.dat', '67650.dat', '15527p01.dat', '27956px1.dat', '28948.dat', '30480ps1.dat', '41880.dat'];
    for (const file of [...heads, ...more, '42109.dat', '43745p01.dat', '64808.dat', '24629p03.dat', '87570p02.dat']) {
      const joints = joinsOf(file).filter((j) => j.kind === 'head');
      const mesh = new Flattener(library).flatten(file);
      const underside = Math.max(...mesh.triangles.flatMap((t) => [t.a[1], t.b[1], t.c[1]]));
      expect(`${file} ${joints.map((j) => `${Math.round(j.at[0])},${Math.round(j.at[2])} ${Math.abs(j.axis[1])}`)}`).toBe(`${file} 0,0 1`);
      expect(`${file} ${Math.abs((joints[0]?.at[1] ?? NaN) - underside) < 0.6}`).toBe(`${file} true`);
    }
  });

  it('joins Friends figures where LDraw’s own assembled figures put their parts', () => {
    // torsos with their arms, of each mould: girl, boy, woman and man, and the dual-moulded ones; both shoulders hold an arm
    // (and a torso with an arm stump at one shoulder)
    for (const file of ['92456.dat', '11408.dat', '92815.dat', '73141.dat', '73161.dat', '73152.dat', '73441.dat', '100811.dat']) {
      expect(`${file} ${together(joinsOf(file), 'dollshoulder', 'dollarm')}`).toBe(`${file} 2`);
    }
    // whole figures, girls', a boy's and men's: the head on the neck, the torso on the hips, the arms at the shoulders
    for (const file of ['92198p04c01.dat', '92198p02c01.dat', '92198p09c01.dat', '92240c01.dat', '92240p01c01.dat']) {
      const joins = joinsOf(file);
      const pairs = [together(joins, 'dollneck', 'dollhead'), together(joins, 'dollwaist', 'dollhips'), together(joins, 'dollshoulder', 'dollarm')];
      expect(`${file} ${pairs}`).toBe(`${file} 1,1,2`);
    }
    // the hips with thin hinges too, as the hips with thick ones: their peg where the other's is, but for the thin hinge's place
    const thin = joinsOf('1015152.dat')[0];
    const thick = joinsOf('92248.dat')[0];
    expect([thin?.kind, thin?.at[1]]).toEqual(['dollhips', thick?.at[1]]);
    // a torso keeps its neck, its waist and its shoulders; a torso with its arms on the neck and waist, and its hands' grips; hips with
    // their legs the peg a torso goes on; the neck is the head's, not a bar for a clip
    expect(freeOf('92241.dat')).toBe('dollneck dollshoulder dollshoulder dollwaist');
    expect(freeOf('1011355.dat')).toBe('dollneck dollshoulder dollshoulder dollwaist');
    expect(freeOf('92456.dat')).toBe('clip clip dollneck dollwaist');
    expect(freeOf('92819.dat')).toBe('dollhips');
    // arms, heads and hips have theirs, printed or not
    for (const file of ['92244.dat', '92245.dat', '92246p01.dat', '92247.dat']) expect(`${file} ${freeOf(file)}`).toBe(`${file} clip dollarm`);
    // a skeleton LDraw assembles itself: the head on the neck, both arms at the shoulders; the legs already go on by their clips
    const skeleton = joinsOf('6260c01.dat');
    expect(together(skeleton, 'neck', 'head')).toBe(1);
    expect(together(skeleton, 'shoulder', 'arm')).toBe(2);
    expect(together(skeleton, 'bar', 'clip')).toBe(2);
    // heads with no neck hole to find: the joint at the underside
    for (const file of ['30483.dat', '54872.dat', '92743.dat', '30371.dat']) {
      const [head] = joinsOf(file).filter((j) => j.kind === 'head');
      const mesh = new Flattener(library).flatten(file);
      const underside = Math.max(...mesh.triangles.flatMap((t) => [t.a[1], t.b[1], t.c[1]]));
      expect(`${file} ${head ? Math.abs(head.at[1] - underside) < 0.6 : false}`).toBe(`${file} true`);
    }
    // a Friends baby: the top of the hole in the head, and the top of the peg on the body (printed or not), once
    const babyHead = joinsOf('6569.dat').filter((j) => j.kind === 'dollhead');
    expect(babyHead.map((j) => j.at.map((v) => Math.round(v * 10) / 10).join(','))).toEqual(['0,-7.3,0']);
    for (const file of ['111388.dat', '111388p01.dat']) {
      const necks = joinsOf(file).filter((j) => j.kind === 'dollneck');
      expect(`${file} ${necks.map((j) => j.at.map((v) => Math.round(v * 10) / 10).join(','))}`).toBe(`${file} 0,-32.5,1`);
    }
    for (const file of ['92198.dat', '92198p04.dat', '92240.dat']) expect(`${file} ${freeOf(file)}`).toBe(`${file} barhole dollhead`);
  });
});
