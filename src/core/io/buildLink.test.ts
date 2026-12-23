import { afterEach, describe, expect, it } from 'bun:test';
import { stubGlobal, unstubAllGlobals } from '../../testing/helpers';
import { DEFAULT_VIEW_DIRECTION, drawableDirection } from '../instructions/camera';
import { BUILD_FRAGMENT, buildFragment, isBuildLink, readBuildFragment, type BuildOptions } from './buildLink';
import { shareFragment } from './shareLink';

const MODEL = JSON.stringify({ format: 'brickbench.model', version: 1, name: 'Tower “one” ✓', bricks: [{ part: 'brick-2x4', color: 4, x: 0, y: 0, z: 0, r: 0 }] });
const OPTIONS: BuildOptions = { order: 'layers', partsPerStep: 6, view: DEFAULT_VIEW_DIRECTION };
const BROKEN = { ok: false as const, error: expect.stringContaining('This link is broken') as string };

afterEach(unstubAllGlobals);

describe('build-along links', () => {
  it('carry a model and how it is built', async () => {
    for (const order of ['layers', 'build-order', 'custom'] as const) {
      for (const partsPerStep of [3, 40]) {
        const fragment = await buildFragment(MODEL, { ...OPTIONS, order, partsPerStep });
        expect(isBuildLink(fragment)).toBe(true);
        expect(await readBuildFragment(fragment)).toEqual({ ok: true, value: { text: MODEL, order, partsPerStep, view: expect.anything() as never } });
      }
    }
  });

  it('go on opening once sent: these were copied in December 2026', async () => {
    const packed = 'RY3BCsIwEAV_Rd55lRp72qsf4MGjeEjqqsE2KZsgtaH_LqSglzkMA1NwjzrYDIZT372chO65G-JNehDeosnHAN4Tgh0EjFOQTS1BSJKzD48ELnA2ydjbLGc_C_hg6K-OsY8KNgutkwS-FIxWf9utmVoQujVsCRO4IXwq50oFN8t1-QI';
    const settings = { baseplateSize: 32, baseplateColor: 2 };
    const text = JSON.stringify({ format: 'brickbench.model', version: 1, name: 'One brick', settings, bricks: [{ part: 'brick-2x4', color: 4, x: 0, y: 0, z: 0, r: 0 }] });
    const sent = { '218.36.6b': ['layers', 6, DEFAULT_VIEW_DIRECTION], '0.45.10a': ['build-order', 10, { x: 0, y: -1, z: 1 }], '90.0.40c': ['custom', 40, { x: 1, y: 0, z: 0 }] } as const;
    for (const [end, [order, partsPerStep, view]] of Object.entries(sent)) {
      const read = await readBuildFragment(`#build=1.${packed}.${end}`);
      expect(read).toMatchObject({ ok: true, value: { text, order, partsPerStep } });
      const [seen, wanted] = [read?.ok ? read.value.view : null, drawableDirection(view)];
      for (const axis of ['x', 'y', 'z'] as const) expect(seen?.[axis]).toBeCloseTo(wanted?.[axis] ?? Number.NaN, 1);
    }
  });

  it('are first seen the way the maker saw the model, to the degree', async () => {
    for (const view of [DEFAULT_VIEW_DIRECTION, { x: 0.7, y: -0.2, z: 0.1 }, { x: -1, y: -0.02, z: 0 }, { x: 0, y: -1, z: -1 }, { x: -0.001, y: -0.5, z: 1 }]) {
      const read = await readBuildFragment(await buildFragment(MODEL, { ...OPTIONS, view }));
      const seen = read?.ok ? read.value.view : null;
      const wanted = drawableDirection(view);
      if (!seen || !wanted) throw new Error('no view');
      const dot = seen.x * wanted.x + seen.y * wanted.y + seen.z * wanted.z;
      expect(Math.acos(Math.min(1, dot)) * (180 / Math.PI)).toBeLessThan(0.75);
    }
  });

  it('keep to views a picture can be drawn from', async () => {
    // straight down, from below, and nowhere at all
    for (const view of [{ x: 0, y: -1, z: 0 }, { x: 0.01, y: -1, z: 0.01 }, { x: 0.6, y: 0.8, z: 0 }, { x: Number.NaN, y: 0, z: 0 }]) {
      const read = await readBuildFragment(await buildFragment(MODEL, { ...OPTIONS, view }));
      if (!read?.ok) throw new Error('not read');
      expect(drawableDirection(read.value.view)).not.toBeNull();
      expect(read.value.view.y).toBeLessThanOrEqual(0);
    }
    const straightDown = (await buildFragment(MODEL, OPTIONS)).replace(/\.\d+\.\d+\.6b$/, '.0.90.6b');
    expect(await readBuildFragment(straightDown)).toMatchObject({ ok: true });
  });

  it('are plain letters and digits to the end, so no app takes punctuation off it', async () => {
    const fragment = await buildFragment(MODEL, OPTIONS);
    expect(fragment).toMatch(/^#build=1\.[A-Za-z0-9_-]+\.\d{1,3}\.\d{1,2}\.6b$/);
  });

  it('leave other fragments alone, share links among them', async () => {
    for (const fragment of ['', '#parts', '#build=2.abc', await shareFragment(MODEL)]) {
      expect(isBuildLink(fragment)).toBe(false);
      expect(await readBuildFragment(fragment)).toBeNull();
    }
  });

  it('are broken wherever they are cut short', async () => {
    const fragment = await buildFragment(MODEL, OPTIONS);
    for (let length = BUILD_FRAGMENT.length; length < fragment.length; length++) {
      expect(await readBuildFragment(fragment.slice(0, length))).toEqual(BROKEN);
    }
  });

  it('are broken when mangled', async () => {
    const fragment = await buildFragment(MODEL, OPTIONS);
    for (const mangled of [fragment.replace(/6b$/, '0b'), fragment.replace(/6b$/, '6z'), fragment.replace('=1.', '=1.!'), `${fragment}.`, `${BUILD_FRAGMENT}bm90IGRlZmxhdGVk.38.36.6b`]) {
      expect(await readBuildFragment(mangled)).toEqual(BROKEN);
    }
  });

  it('refuse a model that unpacks to more than a tab should hold', async () => {
    const fragment = await buildFragment('x'.repeat(100_000), OPTIONS);
    expect(await readBuildFragment(fragment, 10_000)).toEqual({ ok: false, error: 'The model in this link is too big to open.' });
  });

  it('do not blame the link where the browser is too old to unpack it', async () => {
    const fragment = await buildFragment(MODEL, OPTIONS);
    stubGlobal('DecompressionStream', class {
      constructor() {
        throw new TypeError("Unsupported compression format: 'deflate-raw'");
      }
    });
    expect(await readBuildFragment(fragment)).toEqual({ ok: false, error: expect.stringContaining('too old') as string });
    stubGlobal('DecompressionStream', undefined);
    expect(await readBuildFragment(fragment)).toEqual({ ok: false, error: expect.stringContaining('too old') as string });
  });

  it('keep the parts per step within what a link can say', async () => {
    const parts = async (partsPerStep: number): Promise<number | null> => {
      const read = await readBuildFragment(await buildFragment(MODEL, { ...OPTIONS, partsPerStep }));
      return read?.ok ? read.value.partsPerStep : null;
    };
    expect([await parts(0), await parts(2.9), await parts(500)]).toEqual([1, 2, 99]);
  });
});
