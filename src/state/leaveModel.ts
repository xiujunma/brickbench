import { editorStore } from './editorStore';
import { openModelStore } from './openModel';
import { keepOpenModel } from './persistence';

/**
 * Makes way for another model: the open one is saved first, and unless
 * `quietly`, a toast says where it went. Where it cannot be saved, asks
 * before it is replaced. True to go ahead.
 */
export async function leaveOpenModel(prompt: string, quietly = false): Promise<boolean> {
  const kept = await keepOpenModel();
  if (editorStore.getState().history.present.bricks.size === 0) return true;
  if (!kept) return window.confirm(`${prompt} The current model will be replaced (save it first if you want to keep it).`);
  // one that is not among the saved models needs no saving: it can be opened again from where it came
  const { name, toast } = editorStore.getState();
  if (!quietly && openModelStore.getState().follows !== null) toast(`“${name}” is saved in File › Your models.`, 'info');
  return true;
}
