/**
 * Where the saved models are kept: an IndexedDB database, which has room for
 * far more than local storage's few megabytes. What the list shows, the
 * files and the pictures are apart, so that listing many models is quick.
 */
import { readSavedModel, readSavedPicture, type ModelStorage } from './savedModels';

const DATABASE = 'brickbench';
const VERSION = 1;
const STORES = ['models', 'files', 'pictures'] as const;
type StoreName = (typeof STORES)[number];
/** A browser that has not opened the database by now is taken not to keep the models, rather than hold up the editor. */
const OPEN_WAIT_MS = 4_000;

/** The saved models in the browser's database; `factory` gives its IndexedDB, which some browsers block even reading. */
export function createModelStorage(factory: () => IDBFactory | undefined): ModelStorage {
  /** The connection every call shares. */
  let opening: Promise<IDBDatabase> | null = null;
  const forget = (): void => {
    opening = null;
  };

  const open = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      const databases = factory();
      if (!databases) throw new Error('This browser has no IndexedDB');
      const request = databases.open(DATABASE, VERSION);
      // from here on every call fails at once, until the browser answers after all
      const timer = setTimeout(() => reject(new Error('The browser did not open its storage')), OPEN_WAIT_MS);
      request.onupgradeneeded = () => {
        for (const name of STORES) request.result.createObjectStore(name, { keyPath: 'id' });
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        const database = request.result;
        // closed by the browser, as when the site's data is cleared, or to let a newer BrickBench in another tab change it
        database.onclose = forget;
        database.onversionchange = () => {
          database.close();
          forget();
        };
        opening = Promise.resolve(database);
        resolve(database);
      };
      request.onerror = () => {
        clearTimeout(timer);
        forget();
        reject(request.error ?? new Error('The browser would not open its storage'));
      };
    });

  /** Runs `work` in a transaction. Resolves, with what the function it returns finds, once everything in it is done. */
  const run = async <T>(names: readonly StoreName[], mode: IDBTransactionMode, work: (store: (name: StoreName) => IDBObjectStore) => () => T): Promise<T> => {
    opening ??= open();
    const database = await opening;
    return new Promise<T>((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = database.transaction(names, mode);
      } catch (error: unknown) {
        // the connection was lost without a word: the next call makes another
        forget();
        throw error;
      }
      const result = work((name) => transaction.objectStore(name));
      transaction.oncomplete = () => resolve(result());
      transaction.onabort = () => reject(transaction.error ?? new Error('The browser did not save the change'));
    });
  };
  const nothing = (): void => undefined;

  return {
    list: () =>
      run(['models'], 'readonly', (store) => {
        const all = store('models').getAll();
        return () => all.result.flatMap((stored: unknown) => readSavedModel(stored) ?? []).sort((a, b) => b.savedAt - a.savedAt);
      }),

    read: (id) =>
      run(['models', 'files'], 'readonly', (store) => {
        const stored = store('models').get(id);
        const file = store('files').get(id);
        return () => {
          const model = readSavedModel(stored.result);
          const text = (file.result as { readonly text?: unknown } | undefined)?.text;
          return model && typeof text === 'string' ? { model, text } : null;
        };
      }),

    change: (id, change) =>
      run(['models', 'files'], 'readwrite', (store) => {
        const stored = store('models').get(id);
        // still in the transaction, so no other tab can save between the reading and the writing
        stored.onsuccess = () => {
          const next = change(readSavedModel(stored.result));
          if (!next) return;
          store('models').put(next.model);
          store('files').put({ id, text: next.text });
        };
        return nothing;
      }),

    remove: (id) =>
      run(STORES, 'readwrite', (store) => {
        for (const name of STORES) store(name).delete(id);
        return nothing;
      }),

    picture: (id) =>
      run(['pictures'], 'readonly', (store) => {
        const stored = store('pictures').get(id);
        return () => readSavedPicture(stored.result);
      }),

    keepPicture: (id, { url, mark }) =>
      run(['models', 'pictures'], 'readwrite', (store) => {
        const model = store('models').getKey(id);
        model.onsuccess = () => {
          if (model.result !== undefined) store('pictures').put({ id, url, mark });
        };
        return nothing;
      }),
  };
}

export const modelStorage = createModelStorage(() => globalThis.indexedDB as IDBFactory | undefined);
