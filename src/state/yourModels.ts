/**
 * File › Your models, as its dialog uses it: the models saved in this
 * browser, with their pictures, and opening, duplicating and deleting them.
 */
import { getPart } from '../core/parts/catalog';
import { parseModelText, showDocument } from './commands';
import { editorStore } from './editorStore';
import { leaveOpenModel } from './leaveModel';
import { partLibrary } from './library';
import { modelStorage } from './modelStorage';
import { openModelStore, settleOpenModel } from './openModel';
import { keepOpenModel, removeSavedModel } from './persistence';
import { duplicateModel, pageMarks, type SavedModel } from './savedModels';
import { createSavedPictures } from './savedPictures';
import { bricksOf } from './selectors';
import type { ToastTone } from './types';

function toast(message: string, tone: ToastTone): void {
  editorStore.getState().toast(message, tone);
}

/** The saved models, the open one as it is now among them; rejects where the browser will not keep them. */
export async function listSavedModels(): Promise<readonly SavedModel[]> {
  await keepOpenModel();
  return modelStorage.list();
}

/** A picture of a model's file; null when it has nothing to show, or not all of it can be drawn. */
async function draw(file: string): Promise<string | null> {
  const parsed = await parseModelText(file);
  if (!parsed.ok || parsed.value.skippedBricks > 0) return null;
  const { model, settings } = parsed.value.doc;
  if (model.bricks.size === 0) return null;
  const { renderModelThumbnail } = await import('../engine/modelThumbnail');
  const { url, missing } = await renderModelThumbnail(bricksOf(model), settings, getPart, partLibrary.meshes);
  return missing.length === 0 ? url : null;
}

export const savedPictures = createSavedPictures(modelStorage, draw);

/** Opens a saved model, to go on with it. */
export async function openSavedModel({ id, name }: SavedModel): Promise<boolean> {
  try {
    if (!(await leaveOpenModel(`Open “${name}”?`, true))) return false;
    const found = await modelStorage.read(id);
    if (!found) {
      toast(`“${name}” is not there any more: it was deleted in another tab.`, 'error');
      return false;
    }
    const parsed = await parseModelText(found.text);
    if (!parsed.ok) {
      toast(`“${name}” could not be opened: ${parsed.error}`, 'error');
      return false;
    }
    showDocument(parsed.value, `Opened “${name}”.`);
    if (parsed.value.skippedBricks > 0) {
      // a model of its own, or it would be saved over the whole one
      toast(`Only part of “${name}” could be opened. All of it is still in File › Your models.`, 'error');
    } else {
      openModelStore.setState({ id, follows: found.model.mark, online: found.model.online });
      settleOpenModel(editorStore);
    }
    return true;
  } catch {
    toast(`“${name}” could not be opened: the browser did not read it.`, 'error');
    return false;
  }
}

export async function duplicateSavedModel({ id, name }: SavedModel): Promise<void> {
  try {
    const copy = await duplicateModel(modelStorage, id, pageMarks.next());
    if (copy) toast(`Made “${copy.name}”.`, 'success');
    else toast(`“${name}” is not there any more: it was deleted in another tab.`, 'error');
  } catch {
    toast(`“${name}” could not be duplicated: the browser is out of room, or did not save it.`, 'error');
  }
}

export async function deleteSavedModel({ id, name }: SavedModel): Promise<boolean> {
  const which = openModelStore.getState().id === id ? `“${name}”, the model you have open` : `“${name}”`;
  if (!window.confirm(`Delete ${which}? This cannot be undone. Copies in files or online stay.`)) return false;
  try {
    await removeSavedModel(id);
    toast(`Deleted “${name}”.`, 'success');
    return true;
  } catch {
    toast(`“${name}” could not be deleted: the browser did not change it.`, 'error');
    return false;
  }
}
