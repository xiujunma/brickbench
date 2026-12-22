import { beforeEach, describe, expect, it } from 'bun:test';
import { memoryModels, type MemoryModels } from '../testing/memoryModels';
import { keepModel, type SavedModel } from './savedModels';
import { createSavedPictures } from './savedPictures';

const never = new AbortController().signal;

describe('the saved models’ pictures', () => {
  let models: MemoryModels;
  let drawn: string[];

  /** Saves a model for the nth time, and gives it as its list does. */
  async function save(id: string, count = 1): Promise<SavedModel> {
    await keepModel(models, { id, name: id, bricks: 1, text: `${id} ${count}`, online: null, mark: { page: 'a', count }, follows: null });
    const model = (await models.list()).find((m) => m.id === id);
    if (!model) throw new Error('it was not saved');
    return model;
  }

  const picturesOf = (draw?: (file: string) => Promise<string | null>) =>
    createSavedPictures(
      models,
      draw ??
        ((file) => {
          drawn.push(file);
          return Promise.resolve(`data:image/jpeg;base64,${btoa(file)}`);
        }),
    );

  /** What is shown for a model, first to last. */
  async function shown(pictures: ReturnType<typeof picturesOf>, model: SavedModel, signal = never): Promise<string[]> {
    const urls: string[] = [];
    await pictures.show(model, (url) => urls.push(atob(url.split(',')[1] ?? '')), signal);
    return urls;
  }

  beforeEach(() => {
    models = memoryModels();
    drawn = [];
  });

  it('are drawn once, then kept', async () => {
    const castle = await save('castle');
    expect(await shown(picturesOf(), castle)).toEqual(['castle 1']);
    expect(await shown(picturesOf(), castle)).toEqual(['castle 1']);
    expect(drawn).toEqual(['castle 1']);
  });

  it('show an earlier save’s until the latest is drawn', async () => {
    const pictures = picturesOf();
    await shown(pictures, await save('castle'));
    expect(await shown(pictures, await save('castle', 2))).toEqual(['castle 1', 'castle 2']);
    expect(models.pictures.get('castle')?.mark).toEqual({ page: 'a', count: 2 });
  });

  it('are drawn one at a time, in the order asked, and none once the list is closed', async () => {
    const saved = [await save('castle'), await save('boat'), await save('car')];
    let drawing = 0;
    const closed = new AbortController();
    const pictures = picturesOf(async (file) => {
      drawing += 1;
      expect(drawing).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 1));
      drawing -= 1;
      drawn.push(file);
      if (drawn.length === 2) closed.abort();
      return `data:image/jpeg;base64,${btoa(file)}`;
    });
    const all = await Promise.all(saved.map((model) => shown(pictures, model, closed.signal)));
    expect(drawn).toEqual(['castle 1', 'boat 1']);
    // the one being drawn as it closed is kept for next time, though not shown
    expect(all).toEqual([['castle 1'], [], []]);
    expect([...models.pictures.keys()]).toEqual(['castle', 'boat']);
  });

  it('are left out where a model cannot be drawn, without holding up the next', async () => {
    const [castle, boat, car] = [await save('castle'), await save('boat'), await save('car')];
    const pictures = picturesOf((file) => {
      if (file.startsWith('castle')) return Promise.reject(new Error('no WebGL'));
      return Promise.resolve(file.startsWith('boat') ? null : 'data:image/jpeg;base64,AA');
    });
    const all = await Promise.all([castle, boat, car].map((model) => shown(pictures, model)));
    expect(all.map((urls) => urls.length)).toEqual([0, 0, 1]);
    expect([...models.pictures.keys()]).toEqual(['car']);
    models.failing = true;
    expect(await shown(pictures, car)).toEqual([]);
  });

  it('are not kept for a model deleted while its picture was drawn', async () => {
    const castle = await save('castle');
    const pictures = picturesOf(async () => {
      await models.remove('castle');
      return 'data:image/jpeg;base64,AA';
    });
    await shown(pictures, castle);
    expect(models.pictures.size).toBe(0);
    expect(await shown(picturesOf(), castle)).toEqual([]);
  });
});
