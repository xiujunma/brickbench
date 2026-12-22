import type { ModelStorage, SavedFile, SavedModel, SavedPicture } from '../state/savedModels';

/** The saved models in memory, where bun has no IndexedDB; they can be made to fail as a browser's do. */
export interface MemoryModels extends ModelStorage {
  readonly files: Map<string, SavedFile>;
  readonly pictures: Map<string, SavedPicture>;
  /** Set for a browser that will not keep them. */
  failing: boolean;
  /** Holds every answer back until the function it returns is called, as a slow disk does: only then can saves queue up. */
  hold(): () => void;
  /** How many saves went in. */
  saves(): number;
}

export function memoryModels(): MemoryModels {
  const files = new Map<string, SavedFile>();
  const pictures = new Map<string, SavedPicture>();
  let saves = 0;
  let ready = Promise.resolve();
  const ask = async <T>(answer: () => T): Promise<T> => {
    // a database never answers at once
    await ready;
    if (storage.failing) throw new DOMException('Storage is blocked', 'UnknownError');
    return answer();
  };
  const storage: MemoryModels = {
    files,
    pictures,
    failing: false,
    hold: () => {
      const { promise, resolve } = Promise.withResolvers<void>();
      ready = promise;
      return resolve;
    },
    saves: () => saves,
    list: () => ask(() => [...files.values()].map((file) => file.model).sort((a, b) => b.savedAt - a.savedAt)),
    read: (id) => ask(() => files.get(id) ?? null),
    change: (id, change: (current: SavedModel | null) => SavedFile | null) =>
      ask(() => {
        const next = change(files.get(id)?.model ?? null);
        if (!next) return;
        saves += 1;
        files.set(id, next);
      }),
    remove: (id) =>
      ask(() => {
        files.delete(id);
        pictures.delete(id);
      }),
    picture: (id) => ask(() => pictures.get(id) ?? null),
    keepPicture: (id, picture) =>
      ask(() => {
        if (files.has(id)) pictures.set(id, picture);
      }),
  };
  return storage;
}
