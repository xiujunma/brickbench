import { describe, expect, it, vi } from 'bun:test';
import { DEFAULT_VIEW_DIRECTION } from '../core/instructions/camera';
import type { InstructionPlan } from '../core/instructions/plan';
import { buildFragment, type BuildOptions } from '../core/io/buildLink';
import { DEFAULT_SCENE, serializeDocument } from '../core/io/modelFile';
import { modelFromBricks } from '../core/model/model';
import type { Brick } from '../core/model/types';
import type { LibraryState } from '../state/library';
import { openBuild } from './openBuild';

const brick = (id: string, x: number, y = 0, partId = 'brick-2x4'): Brick => ({ id, partId, colorId: 4, x, y, z: 0, r: 0 });
const OPTIONS: BuildOptions = { order: 'layers', partsPerStep: 2, view: DEFAULT_VIEW_DIRECTION };

function link(bricks: readonly Brick[], options: Partial<BuildOptions> = {}, plan?: InstructionPlan, name = 'Wall'): Promise<string> {
  const model = { ...modelFromBricks(bricks), ...(plan ? { plan } : {}) };
  return buildFragment(serializeDocument({ name, model, settings: DEFAULT_SCENE }), { ...OPTIONS, ...options });
}

const library = (state: Partial<LibraryState>) => ({ load: vi.fn(() => Promise.resolve({ status: 'ready', entries: [], aliases: new Map(), categories: [], error: null, ...state } as LibraryState)) });
const unused = library({ status: 'failed', error: 'not needed' });
const WALL = [brick('top', 0, 3), brick('a', 0), brick('b', 4), brick('c', 8)];
const at = (bricks: readonly Brick[] | undefined) => bricks?.map((b) => [b.x, b.y]);

describe('opening a build-along link', () => {
  it('lays the model out step by step, planned as the link says', async () => {
    const opened = await openBuild(await link(WALL), unused);
    if (!opened.ok) throw new Error(opened.error);
    const { build } = opened;
    expect(build).toMatchObject({ name: 'Wall', settings: DEFAULT_SCENE, warnings: [] });
    expect(build.bricks).toHaveLength(4);
    expect(build.parts).toMatchObject([{ partId: 'brick-2x4', quantity: 4 }]);
    // bottom up, two parts a step
    expect(build.steps.count).toBe(2);
    expect(at(build.steps.at(0)?.added)).toEqual([[0, 0], [4, 0]]);
    expect(at(build.steps.at(1)?.built)).toEqual([[0, 0], [4, 0]]);
    expect(unused.load).not.toHaveBeenCalled();

    const asBuilt = await openBuild(await link(WALL, { order: 'build-order', partsPerStep: 3 }), unused);
    expect(asBuilt.ok && at(asBuilt.build.steps.at(0)?.added)).toEqual([[0, 3], [0, 0], [4, 0]]);
  });

  it('follows the maker’s own steps, sub-assemblies and all', async () => {
    const plan: InstructionPlan = {
      steps: [{ bricks: ['c'] }, { bricks: ['b'], assembly: 'roof', view: { x: 1, y: 0, z: 0 } }],
      assemblies: [{ id: 'roof', name: 'Roof', steps: [{ bricks: ['top'] }] }],
    };
    const opened = await openBuild(await link(WALL, { order: 'custom' }, plan), unused);
    if (!opened.ok) throw new Error(opened.error);
    const { steps } = opened.build;
    // the brick the steps leave out comes after them
    expect(Array.from({ length: steps.count }, (_, i) => [at(steps.at(i)?.added), steps.at(i)?.assembly ?? null])).toEqual([
      [[[8, 0]], null],
      [[[0, 3]], { name: 'Roof', adds: false }],
      [[[0, 3], [4, 0]], { name: 'Roof', adds: true }],
      [[[0, 0]], null],
    ]);
    expect(steps.at(2)?.view).toEqual({ x: 1, y: 0, z: 0 });
  });

  it('gives each link an id of its own, and a model without a name one', async () => {
    const [one, other, same] = await Promise.all([link(WALL), link(WALL, { partsPerStep: 3 }), link(WALL)].map(async (made) => openBuild(await made, unused)));
    if (!one?.ok || !other?.ok || !same?.ok) throw new Error('not opened');
    expect(one.build.id).not.toBe(other.build.id);
    expect(one.build.id).toBe(same.build.id);
    const nameless = await openBuild(await link(WALL, {}, undefined, ' '), unused);
    expect(nameless.ok && nameless.build.name).toBe('Untitled model');
  });

  it('waits for the parts library a model needs, and opens nothing without it', async () => {
    const fragment = await link([brick('a', 0, 0, 'ldraw:no-such-part'), brick('b', 4)]);
    const failed = library({ status: 'failed', error: 'The parts library could not be reached.' });
    expect(await openBuild(fragment, failed)).toEqual({ ok: false, error: 'The parts library could not be reached.', retry: true });
    const missing = await openBuild(fragment, library({ status: 'missing' }));
    expect(missing).toMatchObject({ ok: false, retry: false, error: expect.stringContaining('built without the library') as string });
    // there, but without this part: the rest can be built, and says what is left out
    const without = await openBuild(fragment, library({}));
    if (!without.ok) throw new Error(without.error);
    expect(without.build.bricks).toHaveLength(1);
    expect(without.build.warnings).toEqual([expect.stringContaining('ldraw:no-such-part') as string]);
  });

  it('says what is wrong with a link it cannot open', async () => {
    const fragment = await link(WALL);
    expect(await openBuild(fragment.slice(0, -4))).toMatchObject({ ok: false, retry: false, error: expect.stringContaining('broken') as string });
    expect(await openBuild(await buildFragment('{"format":"something else"}', OPTIONS))).toMatchObject({ ok: false, error: expect.stringContaining('could not be opened') as string });
    expect(await openBuild(await link([]))).toEqual({ ok: false, retry: false, error: 'There is nothing to build in this link.' });
    expect(await openBuild('#model=1.abc')).toMatchObject({ ok: false });
  });
});
