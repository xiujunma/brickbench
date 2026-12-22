import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { getPart } from '../core/parts/catalog';
import { parseDocument } from '../core/io/modelFile';
import { cottageSample } from '../samples/cottage';
import { autosaveText, readAutosave } from './autosaveText';
import { ONLINE_COPY_KEY } from './onlineCopy';
import { createOpenModel, settleOpenModel } from './openModel';
import { AUTOSAVE_KEY, keepOpenModel, pauseAutosave, readAutosaveText, removeSavedModel, resumeAutosave, startAutosave, TAB_MODEL_KEY } from './persistence';
import { createMarks } from './savedModels';
import { createEditorStore } from './store';
import { stubGlobal, unstubAllGlobals } from '../testing/helpers';
import { memoryModels, type MemoryModels } from '../testing/memoryModels';

type Listener = () => void;

function fakeWindow() {
  const storage = new Map<string, string>();
  const session = new Map<string, string>();
  const listeners = new Map<string, Set<Listener>>();
  /** Most characters an entry may have, as when storage is nearly full. */
  const room = { characters: Infinity };
  return {
    storage,
    session,
    room,
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (value.length > room.characters) throw new DOMException('full', 'QuotaExceededError');
        storage.set(key, value);
      },
      removeItem: (key: string) => void storage.delete(key),
    },
    sessionStorage: { setItem: (key: string, value: string) => void session.set(key, value) },
    addEventListener: (type: string, listener: Listener) => {
      const set = listeners.get(type) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, listener: Listener) => void listeners.get(type)?.delete(listener),
    dispatch: (type: string) => listeners.get(type)?.forEach((listener) => listener()),
  };
}

function newStore() {
  let n = 0;
  return createEditorStore({ lookup: getPart, nextId: () => `id${n++}` });
}

let win: ReturnType<typeof fakeWindow>;

beforeEach(() => {
  vi.useFakeTimers();
  win = fakeWindow();
  stubGlobal('window', win);
});

afterEach(() => {
  vi.useRealTimers();
  unstubAllGlobals();
});

describe('autosave', () => {
  it('leaves another tab’s save alone when this tab closes without changes', () => {
    win.storage.set(AUTOSAVE_KEY, 'saved by another tab');
    const { stop } = startAutosave(newStore(), { open: createOpenModel() });
    win.dispatch('pagehide');
    vi.advanceTimersByTime(5000);
    expect(win.storage.get(AUTOSAVE_KEY)).toBe('saved by another tab');
    stop();
  });

  it('saves shortly after a change', () => {
    const store = newStore();
    const { stop } = startAutosave(store, { open: createOpenModel() });
    store.getState().placePayload({ x: 0, y: 0, z: 0 });
    expect(win.storage.has(AUTOSAVE_KEY)).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(JSON.parse(win.storage.get(AUTOSAVE_KEY) ?? '{}').bricks).toHaveLength(1);
    expect(store.getState().lastSavedAt).not.toBeNull();
    stop();
  });

  it('flushes a pending change when the page is hidden', () => {
    const store = newStore();
    const { stop } = startAutosave(store, { open: createOpenModel() });
    store.getState().placePayload({ x: 0, y: 0, z: 0 });
    win.dispatch('pagehide');
    expect(JSON.parse(win.storage.get(AUTOSAVE_KEY) ?? '{}').bricks).toHaveLength(1);
    stop();
  });

  it('reads back what it saved', () => {
    expect(readAutosaveText().status).toBe('empty');
    const store = newStore();
    const { stop } = startAutosave(store, { open: createOpenModel() });
    store.getState().placePayload({ x: 0, y: 0, z: 0 });
    vi.advanceTimersByTime(1000);
    stop();
    const saved = readAutosaveText();
    if (saved.status !== 'found') throw new Error('nothing was saved');
    const parsed = parseDocument(saved.text, getPart, () => 'x');
    expect(parsed.ok && parsed.value.doc.model.bricks.size).toBe(1);
  });

  it('leaves the stored session alone while paused, then carries on', () => {
    win.storage.set(AUTOSAVE_KEY, 'protected');
    const store = newStore();
    const { stop } = startAutosave(store, { open: createOpenModel() });
    pauseAutosave();
    store.getState().placePayload({ x: 0, y: 0, z: 0 });
    vi.advanceTimersByTime(1000);
    win.dispatch('pagehide');
    expect(win.storage.get(AUTOSAVE_KEY)).toBe('protected');
    resumeAutosave();
    store.getState().placePayload({ x: 4, y: 0, z: 0 });
    vi.advanceTimersByTime(1000);
    expect(JSON.parse(win.storage.get(AUTOSAVE_KEY) ?? '{}').bricks).toHaveLength(2);
    stop();
  });

  it('reports storage it cannot read', () => {
    stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('Access denied');
        },
      },
    });
    expect(readAutosaveText()).toEqual({ status: 'failed', reason: 'Access denied' });
  });

  it('keeps which model online this is in the autosave itself, and not where it was kept before', () => {
    win.storage.set(ONLINE_COPY_KEY, JSON.stringify({ id: 'anothermodel0000', revision: 9, owner: 'ownerownerowner1' }));
    const store = newStore();
    const open = createOpenModel();
    const { stop } = startAutosave(store, { open });
    open.setState({ online: ONLINE });
    vi.advanceTimersByTime(1000);
    expect(autosaved()?.place?.online).toEqual(ONLINE);
    expect(win.storage.has(ONLINE_COPY_KEY)).toBe(false);
    open.setState({ online: null });
    vi.advanceTimersByTime(1000);
    expect(autosaved()?.place?.online).toBeNull();
    stop();
  });

  it('lets go of the model online when another is opened, or a new one started', () => {
    const store = newStore();
    const open = createOpenModel();
    const { stop } = startAutosave(store, { open });
    store.getState().placePayload({ x: 0, y: 0, z: 0 });
    open.setState({ online: ONLINE });
    store.getState().undo();
    store.getState().setName('Renamed');
    expect(open.getState().online).toEqual(ONLINE);
    store.getState().loadDocument(cottage());
    expect(open.getState().online).toBeNull();
    open.setState({ online: ONLINE });
    store.getState().newModel();
    expect(open.getState().online).toBeNull();
    stop();
  });
});

const ONLINE = { id: 'abcdefghjkmnpqrs', revision: 3, owner: 'ownerownerowner1' };
const cottage = () => cottageSample(() => crypto.randomUUID());
const autosaved = () => readAutosave(win.storage.get(AUTOSAVE_KEY) ?? '');

/** A tab with BrickBench open: tabs share the window's storage and the saved models, as a browser's do. */
function openTab(storage: MemoryModels, page: string) {
  const store = newStore();
  const open = createOpenModel();
  const autosave = startAutosave(store, { storage, open, marks: createMarks(page) });
  /** Places bricks side by side, each tab in a row of its own so that none is in another's way. */
  const build = (bricks: number, from = 0): void => {
    const before = store.getState().history.present.bricks.size;
    for (let i = 0; i < bricks; i++) store.getState().placePayload({ x: (from + i) * 4 - 16, y: 0, z: (page.charCodeAt(0) - 98) * 4 });
    expect(store.getState().history.present.bricks.size).toBe(before + bricks);
  };
  /** Opens a saved model, as File › Your models does. */
  const openSaved = async (id: string): Promise<void> => {
    const found = await storage.read(id);
    const parsed = found && parseDocument(found.text, getPart, () => crypto.randomUUID());
    if (!found || !parsed?.ok) throw new Error('there is no such model to open');
    store.getState().loadDocument(parsed.value.doc);
    open.setState({ id, follows: found.model.mark, online: found.model.online });
    settleOpenModel(store, open);
  };
  return { store, open, build, openSaved, ...autosave, name: () => store.getState().name, toasts: () => store.getState().toasts.map((t) => t.message) };
}

describe('the saved models', () => {
  let models: MemoryModels;
  const listed = async () => (await models.list()).map(({ name, bricks }) => `${name}: ${bricks}`).sort();

  /** Two tabs with the same model open, of 3 bricks since the first changed it, and still of 2 in the second. */
  async function openInTwoTabs() {
    const [one, two] = [openTab(models, 'a'), openTab(models, 'b')];
    one.build(2);
    one.store.getState().setName('Castle');
    await one.keep();
    const castle = one.open.getState().id;
    await two.openSaved(castle);
    one.build(1, 2);
    await one.keep();
    return { one, two, castle };
  }

  beforeEach(() => {
    models = memoryModels();
  });

  it('have every model, each as it was when another took its place', async () => {
    const tab = openTab(models, 'a');
    tab.build(1);
    tab.store.getState().setName('Castle');
    vi.advanceTimersByTime(1000);
    // right before the next one: no autosave has seen this brick
    tab.build(1, 1);
    tab.store.getState().newModel();
    tab.build(3);
    tab.store.getState().setName('Boat');
    expect(await tab.keep()).toBe(true);
    expect(await listed()).toEqual(['Boat: 3', 'Castle: 2']);
    tab.stop();
  });

  it('are saved over as a model goes on, and opened again to go on with', async () => {
    const tab = openTab(models, 'a');
    tab.build(2);
    tab.store.getState().setName('Castle');
    await tab.keep();
    const castle = tab.open.getState().id;
    tab.store.getState().newModel();
    tab.build(1);
    await tab.keep();
    await tab.openSaved(castle);
    expect(await tab.keep()).toBe(true);
    // opening it was no change to save
    expect(models.saves()).toBe(2);
    tab.build(1, 2);
    await tab.keep();
    expect(await listed()).toEqual(['Castle: 3', 'Untitled model: 1']);
    expect(tab.open.getState().id).toBe(castle);
    tab.stop();
  });

  it('leave out an empty model, and one still as it can be opened from elsewhere', async () => {
    const tab = openTab(models, 'a');
    tab.store.getState().setName('Nothing yet');
    expect(await tab.keep()).toBe(true);
    tab.store.getState().loadDocument(cottage());
    settleOpenModel(tab.store, tab.open);
    vi.advanceTimersByTime(1000);
    expect(await tab.keep()).toBe(true);
    expect(await listed()).toEqual([]);
    // the next start still opens it, and still has nothing to save
    expect(autosaved()).toMatchObject({ bricks: 78, place: { id: tab.open.getState().id, mark: null } });
    tab.store.getState().setName('My cottage');
    await tab.keep();
    expect(await listed()).toEqual(['My cottage: 78']);
    tab.stop();
  });

  it('each keep the model online they are', async () => {
    const tab = openTab(models, 'a');
    tab.build(1);
    tab.open.setState({ online: ONLINE });
    await tab.keep();
    const first = tab.open.getState().id;
    tab.store.getState().newModel();
    tab.build(2);
    await tab.keep();
    expect((await models.list()).map((model) => model.online)).toEqual(expect.arrayContaining([ONLINE, null]));
    await tab.openSaved(first);
    expect(tab.open.getState().online).toEqual(ONLINE);
    // saved online again: its next revision goes with it
    tab.open.setState({ online: { ...ONLINE, revision: 4 } });
    await tab.keep();
    expect((await models.read(first))?.model.online?.revision).toBe(4);
    tab.stop();
  });

  it('keep the models of two tabs apart', async () => {
    const [one, two] = [openTab(models, 'a'), openTab(models, 'b')];
    one.build(4);
    one.store.getState().setName('Castle');
    vi.advanceTimersByTime(1000);
    two.build(2);
    two.store.getState().setName('Spaceship');
    vi.advanceTimersByTime(1000);
    one.build(1, 4);
    vi.advanceTimersByTime(1000);
    await one.keep();
    await two.keep();
    expect(await listed()).toEqual(['Castle: 5', 'Spaceship: 2']);
    one.stop();
    two.stop();
  });

  it('keep both when two tabs change the same model, the later as a copy that goes on by itself', async () => {
    const [one, two] = [openTab(models, 'a'), openTab(models, 'b')];
    one.build(2);
    one.store.getState().setName('Castle');
    one.open.setState({ online: ONLINE });
    await one.keep();
    const castle = one.open.getState().id;
    await two.openSaved(castle);
    two.build(1);
    one.build(1, 2);
    await one.keep();
    // saved once by the tick, and again before that save is done: one copy all the same
    const release = models.hold();
    vi.advanceTimersByTime(1000);
    const kept = two.keep();
    release();
    expect(await kept).toBe(true);
    expect(await listed()).toEqual(['Castle copy: 3', 'Castle: 3']);
    expect(one.name()).toBe('Castle');
    expect(two.name()).toBe('Castle copy');
    expect(two.toasts()).toEqual(['“Castle” was changed in another tab too, so this one is now “Castle copy”. Both are in File › Your models.']);
    // only one of them can go on saving over the model online
    expect([one.open.getState().online, two.open.getState().online]).toEqual([ONLINE, null]);
    two.build(1, 1);
    one.build(2, 3);
    await one.keep();
    await two.keep();
    expect(await listed()).toEqual(['Castle copy: 4', 'Castle: 5']);
    one.stop();
    two.stop();
  });

  it('make one copy of a model left while its save was finding another tab’s there', async () => {
    const { one, two } = await openInTwoTabs();
    const release = models.hold();
    two.build(1);
    vi.advanceTimersByTime(1000);
    two.build(1, 1);
    two.store.getState().newModel();
    release();
    await two.keep();
    // with the brick placed since that save began
    expect(await listed()).toEqual(['Castle copy: 4', 'Castle: 3']);
    expect(two.name()).toBe('Untitled model');
    one.stop();
    two.stop();
  });

  it('go on with the original, opened again where a copy was made of it', async () => {
    const { one, two, castle } = await openInTwoTabs();
    two.build(4);
    await two.keep();
    expect(await listed()).toEqual(['Castle copy: 6', 'Castle: 3']);
    await two.openSaved(castle);
    two.build(1);
    await two.keep();
    expect(await listed()).toEqual(['Castle copy: 6', 'Castle: 4']);
    expect(two.name()).toBe('Castle');
    one.stop();
    two.stop();
  });

  it('leave the original alone when it is opened again before the copy of it is made', async () => {
    const { one, two, castle } = await openInTwoTabs();
    two.build(4);
    const release = models.hold();
    two.store.getState().newModel();
    const opened = two.openSaved(castle);
    release();
    await opened;
    await two.keep();
    expect(two.name()).toBe('Castle');
    expect(two.open.getState().id).toBe(castle);
    two.build(1);
    await two.keep();
    expect(await listed()).toEqual(['Castle copy: 6', 'Castle: 4']);
    one.stop();
    two.stop();
  });

  it('keep a new name given to a copy', async () => {
    const { one, two } = await openInTwoTabs();
    two.build(1);
    await two.keep();
    two.store.getState().setName('Fort');
    two.open.setState({ online: ONLINE });
    await two.keep();
    expect(await listed()).toEqual(['Castle: 3', 'Fort: 3']);
    expect(two.open.getState().online).toEqual(ONLINE);
    one.stop();
    two.stop();
  });

  it('keep a new name given just as a model becomes a copy', async () => {
    const { one, two } = await openInTwoTabs();
    two.build(1);
    const release = models.hold();
    void two.keep();
    two.store.getState().setName('Fort');
    void two.keep();
    release();
    await two.keep();
    expect(two.name()).toBe('Fort');
    expect(await listed()).toEqual(['Castle: 3', 'Fort: 3']);
    one.stop();
    two.stop();
  });

  it('get the last change of a tab that closed, though the same model is open in another', async () => {
    const [one, two] = [openTab(models, 'a'), openTab(models, 'b')];
    one.build(2);
    one.store.getState().setName('Castle');
    await one.keep();
    const castle = one.open.getState().id;
    await two.openSaved(castle);
    // with nothing of its own to save after this
    await two.keep();
    one.build(1, 2);
    // closed before it was among the saved models: only the autosave has it
    models.failing = true;
    expect(await one.keep()).toBe(false);
    one.stop();
    models.failing = false;
    expect(await listed()).toEqual(['Castle: 2']);
    // the other tab lists the models, and opens it again as it was left
    expect(await two.keep()).toBe(true);
    expect(await listed()).toEqual(['Castle: 3']);
    await two.openSaved(castle);
    two.build(1);
    await two.keep();
    expect(await listed()).toEqual(['Castle: 4']);
    two.stop();
  });

  it('let a model be left while an agent still builds on it, with all it built', async () => {
    const tab = openTab(models, 'a');
    tab.build(1);
    const release = models.hold();
    const kept = tab.keep();
    tab.build(1, 1);
    release();
    expect(await kept).toBe(true);
    tab.build(1, 2);
    tab.store.getState().newModel();
    await tab.keep();
    expect(await listed()).toEqual(['Untitled model: 3']);
    tab.stop();
  });

  it('are left alone by a page where nothing is built', async () => {
    const asked = vi.spyOn(models, 'change');
    const tab = openTab(models, 'a');
    win.dispatch('pagehide');
    tab.store.getState().setName('Nothing yet');
    tab.store.getState().newModel();
    vi.advanceTimersByTime(1000);
    expect(await tab.keep()).toBe(true);
    expect(asked).not.toHaveBeenCalled();
    tab.stop();
  });

  it('get the last change of a tab that closed before it could be saved', async () => {
    const [one, two] = [openTab(models, 'a'), openTab(models, 'b')];
    one.build(3);
    one.store.getState().setName('Castle');
    await one.keep();
    one.build(1, 3);
    // the page goes as soon as it has written the autosave
    models.failing = true;
    win.dispatch('pagehide');
    one.stop();
    await one.keep();
    models.failing = false;
    expect(await listed()).toEqual(['Castle: 3']);
    two.build(1);
    vi.advanceTimersByTime(1000);
    await two.keep();
    expect(await listed()).toEqual(['Castle: 4', 'Untitled model: 1']);
    two.stop();
  });

  it('missing, leave the autosave to carry on, and a model that cannot be left without asking', async () => {
    models.failing = true;
    const tab = openTab(models, 'a');
    tab.build(2);
    vi.advanceTimersByTime(1000);
    expect(await tab.keep()).toBe(false);
    expect(autosaved()?.bricks).toBe(2);
    expect(tab.toasts()).toEqual([]);
    // and as soon as they are back, so is the model
    models.failing = false;
    expect(await tab.keep()).toBe(true);
    expect(await listed()).toEqual(['Untitled model: 2']);
    tab.stop();
  });

  it('take a model too big for the autosave, which then says which to open', async () => {
    const tab = openTab(models, 'a');
    win.room.characters = 400;
    tab.build(8);
    vi.advanceTimersByTime(1000);
    await tab.keep();
    expect(await listed()).toEqual(['Untitled model: 8']);
    expect(autosaved()).toMatchObject({ file: null, place: { id: tab.open.getState().id } });
    expect(tab.store.getState().lastSavedAt).not.toBeNull();
    expect(tab.toasts()).toEqual([]);
    tab.stop();
  });

  it('bring no warning for one too big for the autosave that needs no saving', async () => {
    const tab = openTab(models, 'a');
    tab.build(8);
    await tab.keep();
    const big = tab.open.getState().id;
    tab.store.getState().newModel();
    await tab.keep();
    win.room.characters = 400;
    await tab.openSaved(big);
    vi.advanceTimersByTime(1000);
    expect(autosaved()).toMatchObject({ file: null, place: { id: big } });
    // the sample is not among them, so there is nothing to point to; it can still be opened again
    tab.store.getState().loadDocument(cottage());
    settleOpenModel(tab.store, tab.open);
    vi.advanceTimersByTime(1000);
    expect(await tab.keep()).toBe(true);
    expect(tab.toasts()).toEqual([]);
    tab.stop();
  });

  it('full or blocked along with the autosave, bring one warning', async () => {
    const tab = openTab(models, 'a');
    win.room.characters = 0;
    models.failing = true;
    for (let i = 0; i < 3; i++) {
      tab.build(1, i);
      vi.advanceTimersByTime(1000);
      expect(await tab.keep()).toBe(false);
    }
    expect(tab.toasts()).toEqual(['Autosave failed because browser storage is full or blocked. Save to a file to keep your work.']);
    tab.stop();
  });

  it('lose the open one when it is deleted, for good, leaving a new model', async () => {
    const tab = openTab(models, 'a');
    tab.build(3);
    await tab.keep();
    tab.build(1, 3);
    await tab.remove(tab.open.getState().id);
    expect(tab.store.getState().history.present.bricks.size).toBe(0);
    vi.advanceTimersByTime(1000);
    await tab.keep();
    expect(await listed()).toEqual([]);
    expect(autosaved()?.bricks).toBe(0);
    tab.stop();
  });

  it('do not get a deleted model back from an agent that was still building on it', async () => {
    const tab = openTab(models, 'a');
    tab.build(2);
    await tab.keep();
    const deleting = vi.spyOn(models, 'remove');
    const release = models.hold();
    const deleted = tab.remove(tab.open.getState().id);
    while (deleting.mock.calls.length === 0) await Promise.resolve();
    tab.build(1, 2);
    release();
    await deleted;
    await tab.keep();
    expect(await listed()).toEqual([]);
    expect(tab.store.getState().history.present.bricks.size).toBe(0);
    tab.stop();
  });

  it('still have a model that could not be deleted, open with every change', async () => {
    const tab = openTab(models, 'a');
    tab.build(3);
    await tab.keep();
    tab.build(1, 3);
    models.failing = true;
    await expect(tab.remove(tab.open.getState().id)).rejects.toThrow('Storage is blocked');
    models.failing = false;
    expect(await tab.keep()).toBe(true);
    expect(await listed()).toEqual(['Untitled model: 4']);
    expect(tab.store.getState().history.present.bricks.size).toBe(4);
    tab.stop();
  });

  it('do not get a deleted model back from an autosave that another tab left', async () => {
    const [one, two] = [openTab(models, 'a'), openTab(models, 'b')];
    one.build(3);
    await one.keep();
    two.build(1);
    await two.keep();
    const last = two.open.getState().id;
    two.stop();
    expect(autosaved()?.place?.id).toBe(last);
    await one.remove(last);
    expect(await listed()).toEqual(['Untitled model: 3']);
    expect(autosaved()).toMatchObject({ bricks: 3, place: { id: one.open.getState().id } });
    one.stop();
  });

  it('are what the page’s commands save to, while the autosave runs', async () => {
    expect(await keepOpenModel()).toBe(false);
    await expect(removeSavedModel('any')).rejects.toThrow('Nothing is saved yet');
    const tab = openTab(models, 'a');
    tab.build(1);
    expect(await keepOpenModel()).toBe(true);
    await removeSavedModel(tab.open.getState().id);
    expect(await listed()).toEqual([]);
    tab.stop();
    expect(await keepOpenModel()).toBe(false);
  });

  it('let each tab remember the model it has open', async () => {
    const tab = openTab(models, 'a');
    expect(win.session.get(TAB_MODEL_KEY)).toBe(tab.open.getState().id);
    const first = tab.open.getState().id;
    tab.build(1);
    tab.store.getState().newModel();
    expect(tab.open.getState().id).not.toBe(first);
    expect(win.session.get(TAB_MODEL_KEY)).toBe(tab.open.getState().id);
    tab.stop();
  });
});

describe('the autosave’s text', () => {
  const place = { id: 'castle', mark: { page: 'a', count: 2 }, follows: null, online: ONLINE };
  const file = JSON.stringify({ format: 'brickbench.model', version: 1, name: 'Castle', bricks: [{ part: 'brick-2x4', color: 4, x: 0, y: 0, z: 0, r: 0 }] });

  it('is still a model file, for a BrickBench from before there were several saved models', () => {
    const parsed = parseDocument(autosaveText(file, place), getPart, () => 'x');
    expect(parsed.ok && parsed.value.doc.model.bricks.size).toBe(1);
  });

  it('gives the file and its place back', () => {
    expect(readAutosave(autosaveText(file, place))).toEqual({ file, name: 'Castle', bricks: 1, place });
    expect(readAutosave(autosaveText(null, place))).toEqual({ file: null, name: '', bricks: 0, place });
    expect(readAutosave(file)).toEqual({ file, name: 'Castle', bricks: 1, place: null });
  });

  it('counts as damaged when there is nothing of a model in it', () => {
    for (const damaged of ['', '{', '[]', 'null', '{"name":"Castle"}', '{"saved":{"id":""}}']) expect(readAutosave(damaged)).toBeNull();
  });
});
