/**
 * What the autosave holds: the open model's file, with one member more that
 * says which of the saved models it is. They are one text because tabs share
 * the autosave: kept apart, one tab's model could end up with another's
 * place, and be saved over it. Anything else that reads model files passes
 * the extra member over.
 */
import { z } from 'zod';
import { onlineCopySchema, type OnlineCopy } from './onlineCopy';
import { keepCopy, keepModel, saveMarkSchema, type ModelStorage, type SavedModel, type SaveMark } from './savedModels';

/** An autosave's place among the saved models. */
export interface AutosavePlace {
  readonly id: string;
  /** The save this text is, or was to be: a page may close before that one goes in. Null when it needed no saving. */
  readonly mark: SaveMark | null;
  /** The save it goes on from (see ModelSave.follows). */
  readonly follows: SaveMark | null;
  readonly online: OnlineCopy | null;
}

const placeSchema: z.ZodType<AutosavePlace> = z.object({
  id: z.string().min(1),
  mark: saveMarkSchema.nullable(),
  follows: saveMarkSchema.nullable(),
  online: onlineCopySchema.nullable().catch(null),
});

const opening = (id: string): string => `{"saved":{"id":${JSON.stringify(id)},`;

/** An autosave of a model's file; without the file, one that only says which saved model was open, for want of room. */
export function autosaveText(file: string | null, { id, mark, follows, online }: AutosavePlace): string {
  // the place comes first, with its id first, for isAutosaveOf
  const place = `${opening(id)}${JSON.stringify({ mark, follows, online }).slice(1)}`;
  return file === null ? `${place}}` : `${place},${file.slice(1)}`;
}

/** Whether an autosave is of the saved model with this id, without reading all of it. */
export function isAutosaveOf(text: string, id: string): boolean {
  return text.startsWith(opening(id));
}

export interface Autosaved {
  /** The model's file; null when there was no room for it (see autosaveText). */
  readonly file: string | null;
  readonly name: string;
  readonly bricks: number;
  /** Null in an autosave from before there were several saved models. */
  readonly place: AutosavePlace | null;
}

/** An autosave taken apart; null when it is damaged. */
export function readAutosave(text: string): Autosaved | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const { saved, ...file } = raw as Record<string, unknown>;
  const place = placeSchema.safeParse(saved).data ?? null;
  if (!Array.isArray(file['bricks'])) return place && { file: null, name: '', bricks: 0, place };
  const name = typeof file['name'] === 'string' ? file['name'].trim() : '';
  return { file: JSON.stringify(file), name: name || 'Untitled model', bricks: file['bricks'].length, place };
}

/** An autosave that says which saved model it is, or is to be. */
export interface PlacedAutosave extends Autosaved {
  readonly place: AutosavePlace;
}

/** Where an autosave's model is now: its id among the saved models, and the copy it became if another tab had its place. */
export interface Rescued {
  readonly id: string;
  readonly copy: SavedModel | null;
}

/**
 * Sees that an autosave's model is among the saved ones, as a page that
 * closed right after a change had no time to put it there. Null when it is
 * a new model with nothing in it.
 */
export async function rescueAutosave(storage: ModelStorage, { file, name, bricks, place }: PlacedAutosave): Promise<Rescued | null> {
  const { id, mark, follows, online } = place;
  if (mark === null || file === null) return { id, copy: null };
  const save = { id, name, bricks, text: file, online, mark, follows };
  const outcome = await keepModel(storage, save);
  if (outcome === 'empty') return null;
  if (outcome === 'saved') return { id, copy: null };
  const copy = await keepCopy(storage, save, mark);
  return { id: copy.id, copy };
}
