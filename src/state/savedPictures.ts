/**
 * The pictures of the saved models, for their list. Each is drawn when it
 * is first shown, and again once the model has been saved since, then kept
 * with it.
 */
import { sameMark, type ModelStorage, type SavedModel } from './savedModels';

export interface SavedPictures {
  /**
   * Shows a saved model's picture: the one kept, though an earlier save's,
   * then the one drawn if it is out of date. Nothing more is drawn or shown
   * once `signal` aborts.
   */
  show(model: SavedModel, onPicture: (url: string) => void, signal: AbortSignal): Promise<void>;
}

/** `draw` makes a picture of a model's file; null when it cannot be drawn as it is. */
export function createSavedPictures(storage: ModelStorage, draw: (file: string) => Promise<string | null>): SavedPictures {
  /** Drawing keeps the page busy, so it is one at a time, in the order asked. */
  let drawing: Promise<void> = Promise.resolve();

  const drawAnew = async (id: string, onPicture: (url: string) => void, signal: AbortSignal): Promise<void> => {
    if (signal.aborted) return;
    const found = await storage.read(id);
    const url = found && (await draw(found.text));
    if (!url) return;
    if (!signal.aborted) onPicture(url);
    await storage.keepPicture(id, { url, mark: found.model.mark });
  };

  return {
    show: async (model, onPicture, signal) => {
      try {
        const kept = await storage.picture(model.id);
        if (kept && !signal.aborted) onPicture(kept.url);
        if (kept && sameMark(kept.mark, model.mark)) return;
      } catch {
        // it can still be drawn
      }
      // a model without its picture is still listed, and can be opened
      drawing = drawing.then(() => drawAnew(model.id, onPicture, signal)).catch(() => undefined);
      await drawing;
    },
  };
}
