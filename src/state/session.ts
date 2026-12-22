import type { StoreApi } from 'zustand/vanilla';
import { parseDocument } from '../core/io/modelFile';
import type { IdFactory } from '../core/model/ids';
import type { PartLookup } from '../core/parts/types';
import { autosaveText, readAutosave, rescueAutosave, type PlacedAutosave } from './autosaveText';
import { readOnlineCopy } from './onlineCopy';
import { anotherModel, contentOf, openModelStore, type OpenModel } from './openModel';
import { AUTOSAVE_KEY, copiedNotice, readAutosaveText, TAB_MODEL_KEY } from './persistence';
import { randomId } from './randomId';
import { pageMarks, type Marks, type ModelStorage, type SavedFile } from './savedModels';
import { checkForBackup, keepBackup } from './sessionBackup';
import type { EditorState } from './types';

/** How long startup waits for the parts library before opening the model without it. */
export const LIBRARY_WAIT_MS = 15_000;

export interface SessionDeps {
  readonly store: StoreApi<EditorState>;
  readonly lookup: PartLookup;
  readonly nextId: IdFactory;
  /** Loads the LDraw library; only called when the saved model uses it. */
  readonly loadLibrary: () => Promise<unknown>;
  readonly usesLibrary: (text: string) => boolean;
  readonly waitMs?: number;
  /** Where the saved models are; without it, only the autosave is opened again. */
  readonly storage?: ModelStorage | null;
  readonly open?: StoreApi<OpenModel>;
  readonly marks?: Marks;
}

function withTimeout(work: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    work.then(
      () => resolve(),
      () => resolve(),
    ).finally(() => clearTimeout(timer));
  });
}

/** The model to open again, and its place among the saved ones. */
interface LastModel extends Pick<OpenModel, 'id' | 'follows' | 'online'> {
  readonly text: string;
  /** The name to say it is under File › Your models by; null when it is not there. */
  readonly savedAs: string | null;
  /** Whether it needs no saving until it changes. */
  readonly settled: boolean;
}

function localStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The model this tab had open before it was reloaded; null in a new tab. */
function modelOfTab(): string | null {
  try {
    return window.sessionStorage.getItem(TAB_MODEL_KEY);
  } catch {
    return null;
  }
}

/** An autosave taken apart, with a place to save it at if it is from before there were several saved models; null when it is damaged. */
function readPlaced(text: string, marks: Marks): PlacedAutosave | null {
  const autosaved = readAutosave(text);
  if (!autosaved) return null;
  const local = localStorage();
  const place = autosaved.place ?? { id: randomId(), mark: marks.next(), follows: null, online: local && readOnlineCopy(local) };
  return { ...autosaved, place };
}

/**
 * Gives the autosave the place its model has now that it is saved. Left as
 * it was, it would be saved again when it is written over, or at the next
 * start, though its model may have gone on since.
 */
function placeAutosave(autosaved: string, { model, text }: SavedFile): void {
  const place = { id: model.id, mark: null, follows: model.mark, online: model.online };
  const local = localStorage();
  // another tab may have written its own since
  if (local?.getItem(AUTOSAVE_KEY) !== autosaved) return;
  try {
    local?.setItem(AUTOSAVE_KEY, autosaveText(text, place));
  } catch {
    local?.setItem(AUTOSAVE_KEY, autosaveText(null, place));
  }
}

/** Finds the model to open again among the saved ones: this tab's own, or the last one autosaved in any tab. */
async function findSaved(store: SessionDeps['store'], storage: ModelStorage, text: string | null, autosaved: PlacedAutosave | null): Promise<LastModel | null> {
  try {
    // whatever is opened, the last page may have closed before the model in its autosave was saved
    const rescued = autosaved && (await rescueAutosave(storage, autosaved));
    const last = rescued && (await storage.read(rescued.id));
    if (last && text !== null && autosaved.place.mark !== null) placeAutosave(text, last);
    const ofTab = modelOfTab();
    // when the autosave is this tab's own, that is as it was last, and may have become a copy just now
    const own = ofTab === null || ofTab === autosaved?.place.id ? null : await storage.read(ofTab);
    if (!own && autosaved && rescued?.copy) store.getState().toast(copiedNotice(autosaved.name, rescued.copy), 'info');
    const found = own ?? last;
    return found && { text: found.text, id: found.model.id, follows: found.model.mark, online: found.model.online, savedAs: found.model.name, settled: true };
  } catch (error: unknown) {
    // the browser is not letting them be read: the autosave has the last one too, unless it was too big
    if (autosaved?.file === null) throw error;
    return null;
  }
}

/** The model to open again as the autosave has it, for one that is not among the saved ones. */
function fromAutosave(text: string, autosaved: PlacedAutosave | null): LastModel | null {
  // damaged, as opening it will find
  if (!autosaved) return { ...anotherModel(), text, savedAs: null, settled: false };
  const { file, place } = autosaved;
  return file === null ? null : { text: file, id: place.id, follows: place.mark ?? place.follows, online: place.online, savedAs: null, settled: place.mark === null };
}

/** Tells the user part of their session is missing, and where the whole of it is. */
function sayWhereItIs(store: StoreApi<EditorState>, last: LastModel, problem: string): void {
  const next =
    last.savedAs !== null
      ? `All of “${last.savedAs}” is still in File › Your models: open it from there to try again.`
      : keepBackup(last.text) === 'stored'
        ? 'A full copy is kept: choose File › Recover earlier session to open it.'
        : 'Browser storage is too full to keep a copy, so autosave is paused to protect it. Choose File › Recover earlier session, or save to a file.';
  store.getState().toast(`${problem} ${next}`, 'error');
}

/**
 * How a restore went: the last model back whole, none to restore, or one
 * back only in part or not at all. Only a model back whole goes on as that
 * one: anything less would lose bricks if it were saved over it, here or
 * online.
 */
export type Restored = 'whole' | 'none' | 'partly';

function notRestored(store: StoreApi<EditorState>): Restored {
  store.getState().toast('Your last session could not be restored, so a fresh model was started.', 'error');
  return 'partly';
}

function restoreText(deps: SessionDeps, last: LastModel): Restored {
  const { store, open = openModelStore } = deps;
  const result = parseDocument(last.text, deps.lookup, deps.nextId);
  if (!result.ok) {
    if (last.savedAs === null) return notRestored(store);
    sayWhereItIs(store, last, 'Your last session could not be restored.');
    return 'partly';
  }
  const { doc, warnings, skippedBricks } = result.value;
  store.getState().loadDocument(doc);
  if (skippedBricks === 0) {
    const { id, follows, online } = last;
    open.setState({ id, follows, online, settled: last.settled ? contentOf(store.getState(), online) : null });
  } else {
    // a model of its own, saved only if it is built on
    open.setState({ ...anotherModel(), settled: contentOf(store.getState(), null) });
    const bricks = skippedBricks === 1 ? '1 brick' : `${skippedBricks} bricks`;
    sayWhereItIs(store, last, `${bricks} from your last session could not be restored.`);
  }
  for (const warning of warnings) store.getState().toast(warning, 'info');
  return skippedBricks > 0 ? 'partly' : 'whole';
}

/**
 * Reopens the model last open in this browser. When it uses LDraw library
 * parts the library is loaded first, since parts the editor does not know
 * are dropped. If bricks are lost anyway (the library is unreachable, or a
 * part changed size), the whole of it stays among the saved models, or is
 * kept for File › Recover where there are none.
 */
export async function restoreSession(deps: SessionDeps): Promise<Restored> {
  const { store, storage } = deps;
  checkForBackup();
  const saved = readAutosaveText();
  if (saved.status === 'failed') return notRestored(store);
  const text = saved.status === 'found' ? saved.text : null;
  const autosaved = text === null ? null : readPlaced(text, deps.marks ?? pageMarks);
  let last: LastModel | null = null;
  try {
    if (storage) last = await findSaved(store, storage, text, autosaved);
  } catch {
    return notRestored(store);
  }
  if (last === null && text !== null) last = fromAutosave(text, autosaved);
  if (last === null) return 'none';
  if (deps.usesLibrary(last.text)) await withTimeout(deps.loadLibrary(), deps.waitMs ?? LIBRARY_WAIT_MS);
  try {
    return restoreText(deps, last);
  } catch {
    sayWhereItIs(store, last, 'Your last session could not be restored.');
    return 'partly';
  }
}
