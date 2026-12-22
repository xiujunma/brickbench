import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { toPartDef } from '../core/ldraw/catalogIndex';
import { DEFAULT_SCENE, serializeDocument } from '../core/io/modelFile';
import { modelFromBricks } from '../core/model/model';
import type { Brick } from '../core/model/types';
import { getPart } from '../core/parts/catalog';
import type { PartDef, PartLookup } from '../core/parts/types';
import { autosaveText, readAutosave, type AutosavePlace } from './autosaveText';
import { ONLINE_COPY_KEY } from './onlineCopy';
import { contentOf, createOpenModel, isSaved, isSettled } from './openModel';
import { AUTOSAVE_BACKUP_KEY, AUTOSAVE_KEY, isAutosavePaused, TAB_MODEL_KEY } from './persistence';
import { createMarks, keepModel, type ModelSave } from './savedModels';
import { restoreSession } from './session';
import { backupStore, discardBackup, keepBackup, readBackup } from './sessionBackup';
import { createEditorStore } from './store';
import { stubGlobal, unstubAllGlobals } from '../testing/helpers';
import { memoryModels, type MemoryModels } from '../testing/memoryModels';

const LIBRARY_BRICK = toPartDef({ id: '3001', name: 'Brick 2 × 4', category: 'Brick', w: 4, d: 2, h: 3, origin: [0, 1.2, 0], snug: true });

function savedModel(bricks: readonly Omit<Brick, 'id'>[], name = 'Saved'): string {
  const model = modelFromBricks(bricks.map((b, i) => ({ ...b, id: `b${i}` })));
  return serializeDocument({ name, model, settings: DEFAULT_SCENE });
}

const BUILT_IN = { partId: 'brick-2x4', colorId: 4, x: 0, y: 0, z: 0, r: 0 } as const;
const FROM_LIBRARY = { partId: 'ldraw:3001', colorId: 1, x: 0, y: 3, z: 0, r: 0 } as const;

let storage: Map<string, string>;
/** The tab's own storage. */
let session: Map<string, string>;
/** Most characters storage will hold, like a browser quota. */
let quota = Infinity;

beforeEach(() => {
  storage = new Map();
  session = new Map();
  quota = Infinity;
  backupStore.setState({ available: false });
  stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        const used = [...storage].reduce((sum, [k, v]) => sum + (k === key ? 0 : v.length), 0);
        if (used + value.length > quota) throw new DOMException('full', 'QuotaExceededError');
        storage.set(key, value);
      },
      removeItem: (key: string) => void storage.delete(key),
    },
    sessionStorage: { getItem: (key: string) => session.get(key) ?? null },
  });
});

afterEach(() => {
  unstubAllGlobals();
});

/** A lookup that only knows the library brick once `known` is set, like the real catalogue. */
function setup(libraryPart: PartDef = LIBRARY_BRICK) {
  const known = { library: false };
  const lookup: PartLookup = (id) => (id === libraryPart.id ? (known.library ? libraryPart : undefined) : getPart(id));
  let n = 0;
  const store = createEditorStore({ lookup, nextId: () => `id${n++}` });
  const loadLibrary = vi.fn(async () => {
    known.library = true;
  });
  const deps = { store, lookup, nextId: () => `r${n++}`, loadLibrary, usesLibrary: (t: string) => t.includes('"ldraw:') };
  return { store, deps, loadLibrary, known };
}

function partsOf(store: ReturnType<typeof setup>['store']): string[] {
  return [...store.getState().history.present.bricks.values()].map((b) => b.partId).sort();
}

const lastToast = (store: ReturnType<typeof setup>['store']) => store.getState().toasts.at(-1);

describe('restoring the last session', () => {
  it('does nothing without a save', async () => {
    const { store, deps, loadLibrary } = setup();
    expect(await restoreSession(deps)).toBe('none');
    expect(store.getState().history.present.bricks.size).toBe(0);
    expect(loadLibrary).not.toHaveBeenCalled();
  });

  it('opens a model of built-in parts without waiting for the library', async () => {
    const { store, deps, loadLibrary } = setup();
    storage.set(AUTOSAVE_KEY, savedModel([BUILT_IN]));
    expect(await restoreSession(deps)).toBe('whole');
    expect(partsOf(store)).toEqual(['brick-2x4']);
    expect(loadLibrary).not.toHaveBeenCalled();
  });

  it('loads the library before opening a model that uses it', async () => {
    const { store, deps, loadLibrary } = setup();
    storage.set(AUTOSAVE_KEY, savedModel([BUILT_IN, FROM_LIBRARY]));
    await restoreSession(deps);
    expect(loadLibrary).toHaveBeenCalledTimes(1);
    expect(partsOf(store)).toEqual(['brick-2x4', 'ldraw:3001']);
    expect(storage.has(AUTOSAVE_BACKUP_KEY)).toBe(false);
    expect(backupStore.getState().available).toBe(false);
  });

  it('keeps a full copy to recover when library parts could not be loaded', async () => {
    const { store, deps } = setup();
    const text = savedModel([BUILT_IN, FROM_LIBRARY]);
    storage.set(AUTOSAVE_KEY, text);
    // back only in part, so it must not save over its copy online
    expect(await restoreSession({ ...deps, loadLibrary: () => Promise.reject(new Error('offline')) })).toBe('partly');
    expect(partsOf(store)).toEqual(['brick-2x4']);
    expect(storage.get(AUTOSAVE_BACKUP_KEY)).toBe(text);
    expect(backupStore.getState().available).toBe(true);
    expect(store.getState().toasts.map((t) => t.message).join(' ')).toMatch(/1 brick from your last session could not be restored.*Recover earlier session/);
  });

  it('keeps a copy when a library part changed size and now overlaps', async () => {
    // saved when the part was 2 × 2; the library now makes it 4 × 2, so it runs into its neighbour
    const grown = { ...LIBRARY_BRICK, w: 4, solids: [{ x0: 0, y0: 0, z0: 0, x1: 4, y1: 3, z1: 2 }] };
    const { store, deps } = setup(grown);
    const text = savedModel([{ ...FROM_LIBRARY, y: 0 }, { ...BUILT_IN, x: 2 }]);
    storage.set(AUTOSAVE_KEY, text);
    await restoreSession(deps);
    expect(store.getState().history.present.bricks.size).toBe(1);
    expect(storage.get(AUTOSAVE_BACKUP_KEY)).toBe(text);
  });

  it('holds the copy and pauses autosave when storage has no room for it', async () => {
    const { store, deps } = setup();
    const text = savedModel([BUILT_IN, FROM_LIBRARY]);
    storage.set(AUTOSAVE_KEY, text);
    quota = text.length + 10;
    await restoreSession({ ...deps, loadLibrary: () => Promise.reject(new Error('offline')) });
    // the stored session is untouched and nothing will overwrite it
    expect(storage.get(AUTOSAVE_KEY)).toBe(text);
    expect(storage.has(AUTOSAVE_BACKUP_KEY)).toBe(false);
    expect(isAutosavePaused()).toBe(true);
    expect(readBackup()).toBe(text);
    expect(store.getState().toasts.map((t) => t.message).join(' ')).toMatch(/autosave is paused/);
    discardBackup();
    expect(isAutosavePaused()).toBe(false);
    expect(readBackup()).toBeNull();
  });

  it('stops waiting for a library that never answers', async () => {
    vi.useFakeTimers();
    try {
      const { store, deps } = setup();
      storage.set(AUTOSAVE_KEY, savedModel([BUILT_IN, FROM_LIBRARY]));
      const restoring = restoreSession({ ...deps, loadLibrary: () => new Promise<void>(() => undefined), waitMs: 1000 });
      vi.advanceTimersByTime(1000);
      await restoring;
      expect(partsOf(store)).toEqual(['brick-2x4']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts fresh from a save it cannot read', async () => {
    const { store, deps } = setup();
    storage.set(AUTOSAVE_KEY, '{broken');
    await restoreSession(deps);
    expect(store.getState().history.present.bricks.size).toBe(0);
    expect(lastToast(store)?.tone).toBe('error');
  });

  it('keeps a copy if opening the model fails unexpectedly', async () => {
    const { store, deps } = setup();
    const text = savedModel([BUILT_IN]);
    storage.set(AUTOSAVE_KEY, text);
    store.setState({
      loadDocument: () => {
        throw new Error('boom');
      },
    });
    await restoreSession(deps);
    expect(storage.get(AUTOSAVE_BACKUP_KEY)).toBe(text);
  });

  it('notices a copy kept by an earlier visit, and forgets it once discarded', async () => {
    const { deps } = setup();
    storage.set(AUTOSAVE_BACKUP_KEY, 'earlier');
    await restoreSession(deps);
    expect(backupStore.getState().available).toBe(true);
    expect(readBackup()).toBe('earlier');
    discardBackup();
    expect(backupStore.getState().available).toBe(false);
    expect(keepBackup('again')).toBe('stored');
    expect(backupStore.getState().available).toBe(true);
  });
});

describe('restoring the last session with the saved models', () => {
  const ONLINE = { id: 'abcdefghjkmnpqrs', revision: 3, owner: 'ownerownerowner1' };
  let models: MemoryModels;
  /** Bricks in a row, none in another's way. */
  const row = (bricks: number) => Array.from({ length: bricks }, (_, i) => ({ ...BUILT_IN, x: i * 4 - 16 }));
  const listed = async () => (await models.list()).map(({ name, bricks }) => `${name}: ${bricks}`).sort();

  /** Saves a model as a page did before. */
  async function saveModel(id: string, name: string, bricks: readonly Omit<Brick, 'id'>[], save: Partial<ModelSave> = {}): Promise<void> {
    expect(await keepModel(models, { id, name, bricks: bricks.length, text: savedModel(bricks, name), online: null, mark: { page: 'before', count: 1 }, follows: null, ...save })).toBe('saved');
  }

  function autosave(name: string, bricks: readonly Omit<Brick, 'id'>[], place: Partial<AutosavePlace> & Pick<AutosavePlace, 'id'>): void {
    storage.set(AUTOSAVE_KEY, autosaveText(savedModel(bricks, name), { mark: { page: 'before', count: 1 }, follows: null, online: null, ...place }));
  }

  /** Starts BrickBench: a page of its own each time. */
  function start(page: string) {
    const { store, deps } = setup();
    const open = createOpenModel();
    const content = () => contentOf(store.getState(), open.getState().online);
    return {
      store,
      restore: (over: Partial<Parameters<typeof restoreSession>[0]> = {}) => restoreSession({ ...deps, storage: models, open, marks: createMarks(page), ...over }),
      open: () => open.getState(),
      settled: () => isSettled(open.getState(), content()),
      saved: () => isSaved(open.getState(), content()),
      shows: () => `${store.getState().name}: ${store.getState().history.present.bricks.size}`,
      said: () => store.getState().toasts.map((t) => t.message).join(' '),
    };
  }

  beforeEach(() => {
    models = memoryModels();
  });

  it('opens the last model autosaved, to go on saving over it', async () => {
    await saveModel('castle', 'Castle', row(3), { online: ONLINE });
    autosave('Castle', row(3), { id: 'castle', online: ONLINE });
    const page = start('now');
    expect(await page.restore()).toBe('whole');
    expect(page.shows()).toBe('Castle: 3');
    expect(page.open()).toMatchObject({ id: 'castle', follows: { page: 'before', count: 1 }, online: ONLINE });
    expect(page.saved()).toBe(true);
    expect(models.saves()).toBe(1);
  });

  it('opens the model this tab had open, whichever another tab autosaved last', async () => {
    await saveModel('castle', 'Castle', row(3));
    await saveModel('boat', 'Boat', row(2));
    autosave('Boat', row(2), { id: 'boat' });
    session.set(TAB_MODEL_KEY, 'castle');
    const page = start('now');
    await page.restore();
    expect(page.shows()).toBe('Castle: 3');
    expect(page.open().id).toBe('castle');
    // one deleted since, or never saved, is no use
    session.set(TAB_MODEL_KEY, 'gone');
    const other = start('later');
    await other.restore();
    expect(other.shows()).toBe('Boat: 2');
  });

  it('saves the last change of a page that closed before it could', async () => {
    await saveModel('castle', 'Castle', row(3));
    autosave('Castle', row(4), { id: 'castle', mark: { page: 'before', count: 2 } });
    session.set(TAB_MODEL_KEY, 'castle');
    const page = start('now');
    await page.restore();
    expect(page.shows()).toBe('Castle: 4');
    expect(page.saved()).toBe(true);
    expect(await listed()).toEqual(['Castle: 4']);
  });

  it('has done with the autosave then, which would be an old version once the model goes on', async () => {
    await saveModel('castle', 'Castle', row(3));
    autosave('Castle', row(4), { id: 'castle', mark: { page: 'before', count: 2 } });
    await start('now').restore();
    const left = readAutosave(storage.get(AUTOSAVE_KEY) ?? '');
    expect(left).toMatchObject({ name: 'Castle', bricks: 4, place: { id: 'castle', mark: null, follows: { page: 'before', count: 2 } } });
  });

  it('leaves the autosave alone that another tab wrote meanwhile', async () => {
    await saveModel('castle', 'Castle', row(3));
    autosave('Castle', row(4), { id: 'castle', mark: { page: 'before', count: 2 } });
    const release = models.hold();
    const restored = start('now').restore();
    autosave('Boat', row(2), { id: 'boat', mark: { page: 'other', count: 1 } });
    const written = storage.get(AUTOSAVE_KEY);
    release();
    await restored;
    expect(storage.get(AUTOSAVE_KEY)).toBe(written);
  });

  it('saves it even when this tab opens another', async () => {
    await saveModel('castle', 'Castle', row(3));
    await saveModel('boat', 'Boat', row(2));
    autosave('Boat', row(5), { id: 'boat', mark: { page: 'before', count: 2 } });
    session.set(TAB_MODEL_KEY, 'castle');
    const page = start('now');
    await page.restore();
    expect(page.shows()).toBe('Castle: 3');
    expect(await listed()).toEqual(['Boat: 5', 'Castle: 3']);
  });

  it('puts an autosave from before there were several among them, once', async () => {
    storage.set(AUTOSAVE_KEY, savedModel(row(3), 'Castle'));
    storage.set(ONLINE_COPY_KEY, JSON.stringify(ONLINE));
    const page = start('now');
    expect(await page.restore()).toBe('whole');
    expect(page.open().online).toEqual(ONLINE);
    expect(page.saved()).toBe(true);
    expect(await models.list()).toMatchObject([{ id: page.open().id, name: 'Castle', bricks: 3, online: ONLINE }]);
    const again = start('later');
    await again.restore();
    expect(again.open().id).toBe(page.open().id);
    expect(models.saves()).toBe(1);
  });

  it('has nothing to save in an empty autosave, nor in one that can be opened from elsewhere', async () => {
    storage.set(AUTOSAVE_KEY, savedModel([], 'Nothing yet'));
    const empty = start('now');
    expect(await empty.restore()).toBe('whole');
    expect(empty.shows()).toBe('Nothing yet: 0');
    autosave('Sample cottage', row(2), { id: 'sample', mark: null });
    const page = start('later');
    await page.restore();
    expect(page.shows()).toBe('Sample cottage: 2');
    expect(page.settled()).toBe(true);
    expect(page.saved()).toBe(false);
    expect(await listed()).toEqual([]);
  });

  it('keeps both when another tab changed the model too, and goes on with the copy', async () => {
    await saveModel('castle', 'Castle', row(6), { mark: { page: 'other', count: 4 } });
    autosave('Castle', row(4), { id: 'castle', mark: { page: 'before', count: 9 }, follows: { page: 'other', count: 3 }, online: ONLINE });
    session.set(TAB_MODEL_KEY, 'castle');
    const page = start('now');
    await page.restore();
    expect(page.shows()).toBe('Castle copy: 4');
    expect(page.said()).toMatch(/“Castle” was changed in another tab too, so this one is now “Castle copy”/);
    expect(page.open().online).toBeNull();
    expect(await listed()).toEqual(['Castle copy: 4', 'Castle: 6']);
    // the tab remembers that one from here on, and there are no more copies
    session.set(TAB_MODEL_KEY, page.open().id);
    const again = start('later');
    await again.restore();
    expect(again.shows()).toBe('Castle copy: 4');
    expect(again.said()).toBe('');
    expect(await listed()).toEqual(['Castle copy: 4', 'Castle: 6']);
  });

  it('leaves the whole of a model back only in part where it is, and goes on as another', async () => {
    const text = savedModel([BUILT_IN, FROM_LIBRARY], 'Castle');
    await saveModel('castle', 'Castle', [BUILT_IN, FROM_LIBRARY], { online: ONLINE });
    storage.set(AUTOSAVE_KEY, autosaveText(text, { id: 'castle', mark: { page: 'before', count: 1 }, follows: null, online: ONLINE }));
    const page = start('now');
    expect(await page.restore({ loadLibrary: () => Promise.reject(new Error('offline')) })).toBe('partly');
    expect(page.shows()).toBe('Castle: 1');
    expect(page.open()).toMatchObject({ follows: null, online: null });
    expect(page.open().id).not.toBe('castle');
    // the part of it needs no saving
    expect(page.settled()).toBe(true);
    expect((await models.read('castle'))?.text).toBe(text);
    expect(storage.has(AUTOSAVE_BACKUP_KEY)).toBe(false);
    expect(page.said()).toMatch(/1 brick from your last session could not be restored\. All of “Castle” is still in File › Your models/);
  });

  it('says where a model is that it cannot open, as one saved by a newer BrickBench, and leaves it alone', async () => {
    const text = savedModel(row(3), 'Castle').replace('"version":1', '"version":99');
    await saveModel('castle', 'Castle', row(3), { text });
    autosave('Castle', row(3), { id: 'castle' });
    const page = start('now');
    expect(await page.restore()).toBe('partly');
    expect(page.shows()).toBe('Untitled model: 0');
    expect(page.open()).toMatchObject({ follows: null, online: null });
    expect(page.open().id).not.toBe('castle');
    expect(page.said()).toMatch(/could not be restored. All of “Castle” is still in File › Your models/);
    expect(models.files.get('castle')?.text).toBe(text);
    // it is not the autosave that has to be kept safe
    expect(storage.has(AUTOSAVE_BACKUP_KEY)).toBe(false);
  });

  it('opens a model too big for the autosave, which only says which it is', async () => {
    await saveModel('castle', 'Castle', row(3));
    storage.set(AUTOSAVE_KEY, autosaveText(null, { id: 'castle', mark: null, follows: { page: 'before', count: 1 }, online: null }));
    const page = start('now');
    expect(await page.restore()).toBe('whole');
    expect(page.shows()).toBe('Castle: 3');
    // there is no other copy of it to open
    models.failing = true;
    const blocked = start('later');
    expect(await blocked.restore()).toBe('partly');
    expect(blocked.said()).toMatch(/could not be restored, so a fresh model was started/);
    // but once it is deleted, there is nothing to say
    models.failing = false;
    await models.remove('castle');
    expect(await start('last').restore()).toBe('none');
  });

  it('says where an autosave’s model is even when there is no room for all of it', async () => {
    const text = savedModel(row(3), 'Castle');
    storage.set(AUTOSAVE_KEY, text);
    quota = text.length;
    const page = start('now');
    await page.restore();
    expect(readAutosave(storage.get(AUTOSAVE_KEY) ?? '')).toMatchObject({ file: null, place: { id: page.open().id } });
    expect(await listed()).toEqual(['Castle: 3']);
  });

  it('opens the autosave where the browser will not keep them, to be saved once it does', async () => {
    models.failing = true;
    autosave('Castle', row(3), { id: 'castle', mark: { page: 'before', count: 2 }, online: ONLINE });
    const page = start('now');
    expect(await page.restore()).toBe('whole');
    expect(page.shows()).toBe('Castle: 3');
    expect(page.open()).toMatchObject({ id: 'castle', follows: { page: 'before', count: 2 }, online: ONLINE });
    expect(page.settled()).toBe(false);
  });

  it('reads the autosave alone where the tab has no storage of its own', async () => {
    stubGlobal('window', {
      localStorage: { getItem: (key: string) => storage.get(key) ?? null },
      get sessionStorage(): Storage {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    await saveModel('castle', 'Castle', row(3));
    autosave('Castle', row(3), { id: 'castle' });
    const page = start('now');
    await page.restore();
    expect(page.open().id).toBe('castle');
  });
});
