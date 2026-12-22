/**
 * Saves the model as it is built, in two places: the autosave, which a page
 * can still write as it closes and the next start opens again, and the saved
 * models (./savedModels.ts), where every model stays. Without the second,
 * where the browser will not keep them, the autosave carries on alone.
 */
import type { StoreApi } from 'zustand/vanilla';
import { serializeDocument } from '../core/io/modelFile';
import { autosaveText, isAutosaveOf, readAutosave, rescueAutosave } from './autosaveText';
import { ONLINE_COPY_KEY } from './onlineCopy';
import { anotherModel, contentOf, isSaved, isSettled, openModelStore, sameContent, settleOpenModel, startsAnotherModel, type ModelContent, type OpenModel } from './openModel';
import { keepCopy, keepModel, pageMarks, type Marks, type ModelStorage, type SavedModel, type SaveMark } from './savedModels';
import type { EditorState } from './types';

export const AUTOSAVE_KEY = 'brickbench:autosave:v1';
/** Where an autosave goes when restoring it would lose bricks, so it is never silently overwritten. */
export const AUTOSAVE_BACKUP_KEY = 'brickbench:autosave:backup:v1';
/** In session storage, which each tab has to itself: the model this tab has open, so a reload keeps it. */
export const TAB_MODEL_KEY = 'brickbench:open-model:v1';
const AUTOSAVE_DELAY_MS = 600;

/** While set, autosave leaves the stored session alone (see sessionBackup). */
let paused = false;

/** Stops autosave from overwriting the stored session, e.g. one that could not be restored or copied. */
export function pauseAutosave(): void {
  paused = true;
}

export function resumeAutosave(): void {
  paused = false;
}

export function isAutosavePaused(): boolean {
  return paused;
}

export type SavedText =
  | { readonly status: 'empty' }
  | { readonly status: 'found'; readonly text: string }
  | { readonly status: 'failed'; readonly reason: string };

/** The raw text of the last autosave in this browser, if there is one. */
export function readAutosaveText(): SavedText {
  try {
    const text = window.localStorage.getItem(AUTOSAVE_KEY);
    return text ? { status: 'found', text } : { status: 'empty' };
  } catch (error: unknown) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Storage is unavailable' };
  }
}

/** What to say when a model another tab has saved over since goes on as a copy. */
export function copiedNotice(name: string, copy: SavedModel): string {
  return `“${name}” was changed in another tab too, so this one is now “${copy.name}”. Both are in File › Your models.`;
}

export interface AutosaveOptions {
  /** Where the saved models are; without it there is only the autosave. */
  readonly storage?: ModelStorage | null;
  readonly open?: StoreApi<OpenModel>;
  readonly marks?: Marks;
}

export interface Autosave {
  /** Saves the open model now if it has changed; whether it can be left, being among the saved models or still where it came from. What changes meanwhile is saved as it is left. */
  keep(): Promise<boolean>;
  /** Deletes a saved model. If it is the open one, a new model takes its place. */
  remove(id: string): Promise<void>;
  stop(): void;
}

/** One time a model is opened or started. Its id is not enough to know it by: a model can be opened again before its last save is through. */
interface Opening {
  /** Once another tab turned out to have its place: the copy it goes on as, and the name it had. */
  moved: { readonly to: SavedModel; readonly from: string } | null;
}

/** This page's autosave, once it has started. */
let running: Autosave | null = null;

export function keepOpenModel(): Promise<boolean> {
  return running ? running.keep() : Promise.resolve(false);
}

export function removeSavedModel(id: string): Promise<void> {
  return running ? running.remove(id) : Promise.reject(new Error('Nothing is saved yet'));
}

/**
 * Saves the model shortly after every change, when another takes its place,
 * and when the page is hidden. Only this tab's own edits trigger a write, so
 * closing an idle tab never overwrites work saved by another tab.
 */
export function startAutosave(store: StoreApi<EditorState>, { storage = null, open = openModelStore, marks = pageMarks }: AutosaveOptions = {}): Autosave {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let warned = false;
  /** The saves under way: one after another, so that a model's go in in order. */
  let saving: Promise<unknown> = Promise.resolve();
  /** The autosave as this page last wrote it, or saw to it that its model is saved: any other is another tab's. */
  let seen: string | null = null;
  /** What the autosave holds of this tab's: nothing is written until that changes. Null to write it whatever it holds. */
  let autosaved: { readonly id: string; readonly content: ModelContent } | null = null;
  let opening: Opening = { moved: null };

  const current = (): ModelContent => contentOf(store.getState(), open.getState().online);

  const warn = (): void => {
    if (warned) return;
    warned = true;
    store.getState().toast('Autosave failed because browser storage is full or blocked. Save to a file to keep your work.', 'error');
  };

  /** Another tab may have closed before the model in its autosave was saved: it is saved now, before that is written over or the saved ones are read. */
  const rescue = (models: ModelStorage): void => {
    const last = readAutosaveText();
    if (last.status !== 'found' || last.text === seen) return;
    seen = last.text;
    saving = saving
      .then(async () => {
        const other = readAutosave(last.text);
        if (other?.place) await rescueAutosave(models, { ...other, place: other.place });
      })
      .catch(() => undefined);
  };

  const writeAutosave = (file: string | null, { id, follows, online }: OpenModel, mark: SaveMark | null, content: ModelContent): boolean => {
    if (storage) rescue(storage);
    try {
      const local = window.localStorage;
      const text = autosaveText(file, { id, mark, follows, online });
      local.setItem(AUTOSAVE_KEY, text);
      seen = text;
      // it goes with the autosave now; left behind, an older BrickBench would take it for this model's
      local.removeItem(ONLINE_COPY_KEY);
    } catch {
      return false;
    }
    autosaved = { id, content };
    store.getState().markSaved(Date.now());
    return true;
  };

  /** With no room for the model itself, the autosave only says which of the saved ones it is, for the next start to open. */
  const pointAutosave = (): void => {
    const model = open.getState();
    const content = current();
    if (isSaved(model, content)) writeAutosave(null, model, null, content);
  };

  /** Notes how a model stands, if it is still open. */
  const note = (opened: Opening, next: Partial<OpenModel>): boolean => {
    if (opened !== opening) return false;
    open.setState(next);
    store.getState().markSaved(Date.now());
    return true;
  };

  /** Saves a model among the saved ones, after any save still under way; whether it got there. */
  const save = (models: ModelStorage, model: OpenModel, content: ModelContent, mark: SaveMark, text: string): Promise<boolean> => {
    const opened = opening;
    const job = saving.then(async (): Promise<boolean> => {
      try {
        // a save before this one may have made it a copy, below: then this one goes over that
        const moved = opened.moved?.to.id === model.id ? null : opened.moved;
        const kept = moved ? { ...content, name: content.name === moved.from ? moved.to.name : content.name, online: null } : content;
        const file = { name: kept.name, bricks: kept.model.bricks.size, text: moved ? serializeDocument(kept) : text };
        const { id, follows } = moved ? { id: moved.to.id, follows: moved.to.mark } : model;
        const outcome = await keepModel(models, { ...file, id, follows, mark, online: kept.online });
        if (outcome === 'saved') note(opened, { follows: mark, settled: kept });
        else if (outcome === 'empty') note(opened, { settled: kept });
        else {
          // another tab has its place: both are kept, and this one goes on as a copy
          const next = await keepCopy(models, file, mark);
          opened.moved = { to: next, from: kept.name };
          const { name, toast, setName } = store.getState();
          const isOpen = note(opened, { id: next.id, follows: mark, online: null, settled: { ...kept, name: next.name, online: null } });
          // unless it was given another name just now
          if (isOpen && name === kept.name) setName(next.name);
          toast(copiedNotice(kept.name, next), 'info');
        }
        return true;
      } catch {
        return false;
      }
    });
    saving = job;
    return job;
  };

  /**
   * Saves the open model wherever it is not saved as it stands; whether it
   * can be left then. The autosave is written at once, before anything is
   * waited for, as the page may be closing.
   */
  const write = async (): Promise<boolean> => {
    clearTimeout(timer);
    const model = open.getState();
    const content = current();
    const settled = isSettled(model, content);
    const changed = autosaved === null || autosaved.id !== model.id || !sameContent(autosaved.content, content);
    if (paused || (!changed && (settled || storage === null))) return settled;
    const text = serializeDocument(content);
    const mark = marks.next();
    const written = !changed || writeAutosave(text, model, settled ? null : mark, content);
    const kept = settled || (storage !== null && (await save(storage, model, content, mark, text)));
    if (!written) {
      if (kept) pointAutosave();
      else warn();
    }
    return kept;
  };

  /** Another model takes the open one's place: that one is saved as it was left, and the next is a model of its own. */
  const letGo = (previous: EditorState): void => {
    const model = open.getState();
    const content = contentOf(previous, model.online);
    if (storage && !paused && !isSettled(model, content)) void save(storage, model, content, marks.next(), serializeDocument(content));
    opening = { moved: null };
    open.setState(anotherModel(), true);
  };

  const schedule = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void write(), AUTOSAVE_DELAY_MS);
  };

  const rememberInTab = (id: string): void => {
    try {
      window.sessionStorage.setItem(TAB_MODEL_KEY, id);
    } catch {
      // a reload then opens the last model autosaved in any tab
    }
  };

  autosaved = { id: open.getState().id, content: current() };
  rememberInTab(open.getState().id);

  const unsubscribe = store.subscribe((state, previous) => {
    if (startsAnotherModel(state.history, previous.history)) letGo(previous);
    if (state.history.present !== previous.history.present || state.name !== previous.name || state.settings !== previous.settings) schedule();
  });
  const unsubscribeOpen = open.subscribe((state, previous) => {
    if (state.id !== previous.id) rememberInTab(state.id);
    // saved online, or opened from there: this tab's doing too
    if (state.id !== previous.id || state.online !== previous.online) schedule();
  });
  const writeNow = (): void => void write();
  window.addEventListener('pagehide', writeNow);

  const autosave: Autosave = {
    keep: async () => {
      if (storage) rescue(storage);
      const kept = write();
      // with any other still under way, for whoever reads the saved ones next
      await saving;
      return kept;
    },
    remove: async (id) => {
      if (!storage) throw new Error('This browser keeps no saved models');
      const isOpen = (): boolean => open.getState().id === id;
      await saving;
      const { settled } = open.getState();
      // nothing more of it is to be saved
      if (isOpen()) settleOpenModel(store, open);
      try {
        await storage.remove(id);
      } catch (error: unknown) {
        // it stays after all, and so does what was yet to be saved of it
        if (isOpen()) open.setState({ settled });
        throw error;
      }
      if (isOpen()) {
        // nor anything an agent built on it meanwhile
        settleOpenModel(store, open);
        store.getState().newModel();
      }
      // an autosave of it would bring it back: at the next start, or as soon as it is written over (see rescue)
      const last = readAutosaveText();
      if (last.status === 'found' && isAutosaveOf(last.text, id)) {
        window.localStorage.removeItem(AUTOSAVE_KEY);
        autosaved = null;
      }
      void write();
    },
    stop: () => {
      unsubscribe();
      unsubscribeOpen();
      window.removeEventListener('pagehide', writeNow);
      clearTimeout(timer);
      if (running === autosave) running = null;
    },
  };
  running = autosave;
  return autosave;
}
