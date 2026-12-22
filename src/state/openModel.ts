/**
 * Which model the open one is: among the models saved in this browser, so
 * saving it goes over that one, and online, so saving it online does too.
 * Opening or starting another model lets go of both (./persistence.ts).
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { History } from '../core/history';
import type { ModelDocument } from '../core/io/modelFile';
import type { Model } from '../core/model/types';
import type { OnlineCopy } from './onlineCopy';
import { randomId } from './randomId';
import type { SaveMark } from './savedModels';
import type { EditorState } from './types';

/** A model as it is saved: what its file holds, and which model online it is. */
export interface ModelContent extends ModelDocument {
  readonly online: OnlineCopy | null;
}

export interface OpenModel {
  /** Its id among the saved models. A new model has one from the start, and is saved once it has bricks. */
  readonly id: string;
  /** The save it goes on from: the one opened, or this page's last. Null while it is not among the saved models. */
  readonly follows: SaveMark | null;
  readonly online: OnlineCopy | null;
  /** The model as it last needed no saving: as saved, or as opened from somewhere that still has it. Null when it never was. */
  readonly settled: ModelContent | null;
}

/** A model that is not among the saved ones, nor online. */
export function anotherModel(): OpenModel {
  return { id: randomId(), follows: null, online: null, settled: null };
}

export function createOpenModel(): StoreApi<OpenModel> {
  return createStore<OpenModel>(anotherModel);
}

export const openModelStore = createOpenModel();

export function onlineCopy(): OnlineCopy | null {
  return openModelStore.getState().online;
}

export function setOnlineCopy(online: OnlineCopy | null): void {
  openModelStore.setState({ online });
}

export function contentOf({ name, history, settings }: Pick<EditorState, 'name' | 'history' | 'settings'>, online: OnlineCopy | null): ModelContent {
  return { name, model: history.present, settings, online };
}

/** Models never change in place, so comparing what they are made of by identity is enough. */
export function sameContent(a: ModelContent, b: ModelContent): boolean {
  return a.model === b.model && a.name === b.name && a.settings === b.settings && a.online === b.online;
}

/** Whether the open model, as it stands, needs no saving: nothing changed since it was settled, or nothing is built yet. */
export function isSettled(open: OpenModel, content: ModelContent): boolean {
  if (open.follows === null && content.model.bricks.size === 0) return true;
  return open.settled !== null && sameContent(open.settled, content);
}

/** Whether the open model is among the saved ones just as it stands. */
export function isSaved(open: OpenModel, content: ModelContent): boolean {
  return open.follows !== null && isSettled(open, content);
}

/** The model just opened still has a home elsewhere, so it is saved here only once it changes. */
export function settleOpenModel(editor: StoreApi<EditorState>, open: StoreApi<OpenModel> = openModelStore): void {
  open.setState(({ online }) => ({ settled: contentOf(editor.getState(), online) }));
}

/** Whether `next` starts another model rather than going on with `previous`: opening and new models start histories afresh. */
export function startsAnotherModel(next: History<Model>, previous: History<Model>): boolean {
  return next !== previous && next.past.length === 0 && next.future.length === 0 && next.present !== previous.present;
}
