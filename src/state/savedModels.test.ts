import { describe, expect, it } from 'bun:test';
import { memoryModels } from '../testing/memoryModels';
import { copyName, createMarks, duplicateModel, keepCopy, keepModel, readSavedModel, readSavedPicture, type ModelSave } from './savedModels';

const FILE = JSON.stringify({ format: 'brickbench.model', version: 1, name: 'Castle', bricks: [] });
const ONLINE = { id: 'abcdefghjkmnpqrs', revision: 3, owner: 'ownerownerowner1' };

const castle = (over: Partial<ModelSave>): ModelSave => ({ id: 'castle', name: 'Castle', bricks: 3, text: FILE, online: null, mark: { page: 'a', count: 1 }, follows: null, ...over });

describe('saving a model among the saved ones', () => {
  it('adds a new one, then saves over it from the same page', async () => {
    const storage = memoryModels();
    const page = createMarks('a');
    expect(await keepModel(storage, castle({ mark: page.next(), online: ONLINE }))).toBe('saved');
    expect(await keepModel(storage, castle({ mark: page.next(), bricks: 4 }))).toBe('saved');
    expect(await storage.list()).toMatchObject([{ id: 'castle', name: 'Castle', bricks: 4, online: null, mark: { page: 'a', count: 2 } }]);
  });

  it('saves over the one a page opened, however many saves that had', async () => {
    const storage = memoryModels();
    await keepModel(storage, castle({ mark: { page: 'a', count: 7 } }));
    expect(await keepModel(storage, castle({ mark: { page: 'b', count: 1 }, follows: { page: 'a', count: 7 }, bricks: 9 }))).toBe('saved');
    expect((await storage.read('castle'))?.model.bricks).toBe(9);
  });

  it('writes nothing over what another tab saved since', async () => {
    const storage = memoryModels();
    const opened = { page: 'a', count: 1 };
    await keepModel(storage, castle({ mark: opened }));
    // both tabs opened the same save; the first to save has the place
    expect(await keepModel(storage, castle({ mark: { page: 'b', count: 1 }, follows: opened, bricks: 10 }))).toBe('saved');
    expect(await keepModel(storage, castle({ mark: { page: 'c', count: 1 }, follows: opened, bricks: 20 }))).toBe('taken');
    // nor when the tab it was opened from went on with it
    expect(await keepModel(storage, castle({ mark: { page: 'b', count: 2 }, bricks: 11 }))).toBe('saved');
    expect(await keepModel(storage, castle({ mark: { page: 'c', count: 2 }, follows: { page: 'b', count: 1 }, bricks: 20 }))).toBe('taken');
    // nor without knowing which it goes on from
    expect(await keepModel(storage, castle({ mark: { page: 'c', count: 3 }, bricks: 20 }))).toBe('taken');
    expect((await storage.read('castle'))?.model.bricks).toBe(11);
  });

  it('leaves a save alone that is there already, or that the same page has gone past', async () => {
    const storage = memoryModels();
    await keepModel(storage, castle({ mark: { page: 'a', count: 5 }, bricks: 50 }));
    expect(await keepModel(storage, castle({ mark: { page: 'a', count: 5 }, bricks: 50 }))).toBe('saved');
    expect(await keepModel(storage, castle({ mark: { page: 'a', count: 4 }, bricks: 40 }))).toBe('saved');
    expect(storage.saves()).toBe(1);
    expect((await storage.read('castle'))?.model.bricks).toBe(50);
  });

  it('has no place for a new model without bricks, but keeps one that lost its bricks', async () => {
    const storage = memoryModels();
    expect(await keepModel(storage, castle({ bricks: 0 }))).toBe('empty');
    expect(await storage.list()).toEqual([]);
    await keepModel(storage, castle({ bricks: 2 }));
    expect(await keepModel(storage, castle({ mark: { page: 'a', count: 2 }, bricks: 0 }))).toBe('saved');
    expect(await storage.list()).toMatchObject([{ bricks: 0 }]);
  });
});

describe('copies', () => {
  it('are named after the original, past the names taken', () => {
    expect(copyName('Castle', new Set())).toBe('Castle copy');
    expect(copyName('Castle', new Set(['Castle', 'Castle copy']))).toBe('Castle copy 2');
    expect(copyName('Castle copy', new Set(['Castle copy', 'Castle copy 2']))).toBe('Castle copy 3');
    expect(copyName('Castle copy 2', new Set(['Castle copy 2']))).toBe('Castle copy');
    expect(copyName('Photocopy', new Set())).toBe('Photocopy copy');
  });

  it('keep to the longest name a model may have', () => {
    const long = 'x'.repeat(120);
    const first = copyName(long, new Set());
    expect(first).toHaveLength(120);
    expect(first).toEndWith('x copy');
    expect(copyName(long, new Set([first]))).toEndWith('x copy 2');
  });

  it('are models of their own: another name in the file too, the same picture, and none online', async () => {
    const storage = memoryModels();
    const mark = { page: 'a', count: 1 };
    await keepModel(storage, castle({ mark, online: ONLINE }));
    await storage.keepPicture('castle', { url: 'data:image/jpeg;base64,AA', mark });
    const copy = await duplicateModel(storage, 'castle', { page: 'a', count: 2 });
    if (!copy) throw new Error('nothing was duplicated');
    expect(copy).toMatchObject({ name: 'Castle copy', bricks: 3, online: null });
    expect(copy.id).not.toBe('castle');
    expect(JSON.parse(storage.files.get(copy.id)?.text ?? '{}')).toEqual({ format: 'brickbench.model', version: 1, name: 'Castle copy', bricks: [] });
    expect(storage.pictures.get(copy.id)).toEqual({ url: 'data:image/jpeg;base64,AA', mark: copy.mark });
    expect((await storage.read('castle'))?.model).toMatchObject({ name: 'Castle', online: ONLINE });
  });

  it('are made once of a save, whichever tabs find it needs one', async () => {
    const models = memoryModels();
    const from = { name: 'Castle', bricks: 1, text: '{"name":"Castle","bricks":[1]}' };
    const mark = { page: 'a', count: 7 };
    const [one, two] = [await keepCopy(models, from, mark), await keepCopy(models, from, mark)];
    expect(two).toEqual(one);
    expect(await models.list()).toEqual([one]);
    expect((await keepCopy(models, from, { page: 'a', count: 8 })).name).toBe('Castle copy 2');
  });

  it('take no picture of an earlier save, and none are made of a model that is gone', async () => {
    const storage = memoryModels();
    await keepModel(storage, castle({ mark: { page: 'a', count: 2 } }));
    await storage.keepPicture('castle', { url: 'data:image/jpeg;base64,AA', mark: { page: 'a', count: 1 } });
    const copy = await duplicateModel(storage, 'castle', { page: 'a', count: 3 });
    expect(storage.pictures.has(copy?.id ?? '')).toBe(false);
    expect(await duplicateModel(storage, 'gone', { page: 'a', count: 4 })).toBeNull();
  });
});

describe('reading saved models back', () => {
  const stored = { id: 'castle', name: 'Castle', bricks: 3, savedAt: 1000, mark: { page: 'a', count: 1 }, online: ONLINE };

  it('gives them back as they were', () => {
    expect(readSavedModel(stored)).toEqual(stored);
    expect(readSavedModel({ ...stored, online: null })).toEqual({ ...stored, online: null });
  });

  it('still lists one that is damaged, as long as it can be opened', () => {
    expect(readSavedModel({ id: 'castle', name: 7, bricks: 'many', online: { id: 'a' } })).toEqual({ id: 'castle', name: 'Untitled model', bricks: 0, savedAt: 0, mark: { page: '', count: 0 }, online: null });
    for (const lost of [undefined, null, 'castle', {}, { ...stored, id: '' }]) expect(readSavedModel(lost)).toBeNull();
  });

  it('shows only pictures', () => {
    const picture = { url: 'data:image/jpeg;base64,AA', mark: { page: 'a', count: 1 } };
    expect(readSavedPicture({ id: 'castle', ...picture })).toEqual(picture);
    for (const not of [undefined, { ...picture, url: 'https://example.com/a.jpg' }, { url: picture.url }]) expect(readSavedPicture(not)).toBeNull();
  });
});
