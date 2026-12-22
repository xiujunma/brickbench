/**
 * The models saved in this browser (in the desktop app, on this computer),
 * as many as there is room for: File › Your models. A model with bricks in
 * it is saved there as it is built (./persistence.ts) and stays until it is
 * deleted. This says what a saved model is, and how a save goes in without
 * undoing another tab's; ./modelStorage.ts is where they are kept.
 */
import { z } from 'zod';
import { MAX_NAME_LENGTH } from '../core/io/modelFile';
import { onlineCopySchema, type OnlineCopy } from './onlineCopy';
import { randomId } from './randomId';

/**
 * Which save of a model this is: the page that made it, and how many that
 * page had made by then. Each time BrickBench opens is a page of its own, so
 * a page can tell its own saves, and the one it opened, from another tab's.
 */
export interface SaveMark {
  readonly page: string;
  readonly count: number;
}

/** A page's marks, each later than the last. */
export interface Marks {
  readonly page: string;
  next(): SaveMark;
}

export function createMarks(page = randomId()): Marks {
  let count = 0;
  return {
    page,
    next: () => {
      count += 1;
      return { page, count };
    },
  };
}

/** The marks of this page's own saves. */
export const pageMarks = createMarks();

/** A saved model, as the list of them shows it. */
export interface SavedModel {
  readonly id: string;
  readonly name: string;
  readonly bricks: number;
  readonly savedAt: number;
  readonly mark: SaveMark;
  /** Which model online it is, if any. */
  readonly online: OnlineCopy | null;
}

/** A saved model with its file. */
export interface SavedFile {
  readonly model: SavedModel;
  readonly text: string;
}

/** A saved model's picture, and the save it shows. */
export interface SavedPicture {
  readonly url: string;
  readonly mark: SaveMark;
}

/** Where the saved models are. Everything rejects where the browser will not keep them. */
export interface ModelStorage {
  /** Every saved model, the last saved first. */
  list(): Promise<SavedModel[]>;
  read(id: string): Promise<SavedFile | null>;
  /**
   * Saves what `change` makes of the model with this id (null when there is
   * none), or nothing when that is null. No other tab can save in between.
   */
  change(id: string, change: (current: SavedModel | null) => SavedFile | null): Promise<void>;
  /** Deletes a model, with its file and picture. */
  remove(id: string): Promise<void>;
  picture(id: string): Promise<SavedPicture | null>;
  /** Keeps a model's picture, unless the model was deleted in the meantime. */
  keepPicture(id: string, picture: SavedPicture): Promise<void>;
}

export const saveMarkSchema: z.ZodType<SaveMark> = z.object({ page: z.string(), count: z.number().int() });

/** Only the id is needed to list a model and open it: damage to anything else must not hide it. */
const savedModelSchema: z.ZodType<SavedModel> = z.object({
  id: z.string().min(1),
  name: z.string().catch('Untitled model'),
  bricks: z.number().int().min(0).catch(0),
  savedAt: z.number().catch(0),
  // no page's mark, so nothing takes it for its own to save over
  mark: saveMarkSchema.catch({ page: '', count: 0 }),
  online: onlineCopySchema.nullable().catch(null),
});
const savedPictureSchema: z.ZodType<SavedPicture> = z.object({ url: z.string().startsWith('data:image/'), mark: saveMarkSchema });

/** A saved model as storage gives it back; null when it is damaged past use. */
export function readSavedModel(stored: unknown): SavedModel | null {
  return savedModelSchema.safeParse(stored).data ?? null;
}

export function readSavedPicture(stored: unknown): SavedPicture | null {
  return savedPictureSchema.safeParse(stored).data ?? null;
}

export function sameMark(a: SaveMark, b: SaveMark): boolean {
  return a.page === b.page && a.count === b.count;
}

/** A model on its way to the saved ones. */
export interface ModelSave {
  readonly id: string;
  readonly name: string;
  readonly bricks: number;
  /** Its file. */
  readonly text: string;
  readonly online: OnlineCopy | null;
  readonly mark: SaveMark;
  /** The save it goes on from; null for a model not among the saved ones yet. */
  readonly follows: SaveMark | null;
}

/** Whether a save may take the place of the one there: 'there' when that one is this very save, or a later one of the same page's. */
function standing(save: ModelSave, there: SaveMark): 'next' | 'there' | 'taken' {
  if (there.page === save.mark.page) return there.count < save.mark.count ? 'next' : 'there';
  return save.follows !== null && there.page === save.follows.page && there.count <= save.follows.count ? 'next' : 'taken';
}

/**
 * Saves a model over the saved one with its id, or as a new one. A new one
 * with no bricks is 'empty', and not worth saving. 'taken' is when that one
 * was saved from another tab since this one went on from it: nothing is
 * written then, as it would undo what was done there (see keepCopy).
 */
export async function keepModel(storage: ModelStorage, save: ModelSave): Promise<'saved' | 'empty' | 'taken'> {
  let outcome: 'saved' | 'empty' | 'taken' = 'saved';
  await storage.change(save.id, (current) => {
    const place = current === null ? 'next' : standing(save, current.mark);
    if (current === null && save.bricks === 0) outcome = 'empty';
    else if (place === 'taken') outcome = 'taken';
    else outcome = 'saved';
    if (outcome !== 'saved' || place === 'there') return null;
    const { id, name, bricks, mark, online, text } = save;
    return { model: { id, name, bricks, savedAt: Date.now(), mark, online }, text };
  });
  return outcome;
}

/** What a copy of a model is called: “Castle copy”, then “Castle copy 2” and so on, past the names taken. */
export function copyName(name: string, taken: ReadonlySet<string>): string {
  const original = name.replace(/ copy( \d+)?$/, '');
  for (let n = 1; ; n++) {
    const ending = n === 1 ? ' copy' : ` copy ${n}`;
    const candidate = `${original.slice(0, MAX_NAME_LENGTH - ending.length).trimEnd()}${ending}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * Saves a model's file as a new model named as a copy: a model of its own,
 * so none online yet. Its id comes from its mark, so that two tabs that
 * find the same save in need of a copy make one between them.
 */
export async function keepCopy(storage: ModelStorage, from: Pick<ModelSave, 'name' | 'bricks' | 'text'>, mark: SaveMark): Promise<SavedModel> {
  const name = copyName(from.name, new Set((await storage.list()).map((model) => model.name)));
  const model: SavedModel = { id: `${mark.page}-${mark.count}`, name, bricks: from.bricks, savedAt: Date.now(), mark, online: null };
  const text = JSON.stringify({ ...(JSON.parse(from.text) as Record<string, unknown>), name });
  let copy = model;
  await storage.change(model.id, (current) => {
    copy = current ?? model;
    return current ? null : { model, text };
  });
  return copy;
}

/** Duplicates a saved model; null when it is not there any more. */
export async function duplicateModel(storage: ModelStorage, id: string, mark: SaveMark): Promise<SavedModel | null> {
  const found = await storage.read(id);
  if (!found) return null;
  const copy = await keepCopy(storage, { name: found.model.name, bricks: found.model.bricks, text: found.text }, mark);
  // the same bricks make the same picture
  const picture = await storage.picture(id);
  if (picture && sameMark(picture.mark, found.model.mark)) await storage.keepPicture(copy.id, { url: picture.url, mark });
  return copy;
}
