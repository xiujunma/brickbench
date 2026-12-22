/**
 * Which model kept online a model here is, so saving it online again saves
 * over that one, following on from the revision opened or last saved. Each
 * saved model keeps its own (./savedModels.ts); the open one's is in
 * ./openModel.ts.
 */
import { z } from 'zod';

export interface OnlineCopy {
  readonly id: string;
  /** The revision the model here follows on from. */
  readonly revision: number;
  /** The account it belongs to: saving over it is only for them. */
  readonly owner: string;
}

export const onlineCopySchema: z.ZodType<OnlineCopy> = z.object({ id: z.string(), revision: z.number().int().positive(), owner: z.string() });

/** Where the open model's was kept before there were several saved models; now it goes with the autosave itself. */
export const ONLINE_COPY_KEY = 'brickbench:online-copy:v1';

/** The online copy an autosave from then goes with; null when there is none, or it cannot be read. */
export function readOnlineCopy(storage: Pick<Storage, 'getItem'>): OnlineCopy | null {
  try {
    return onlineCopySchema.safeParse(JSON.parse(storage.getItem(ONLINE_COPY_KEY) ?? 'null')).data ?? null;
  } catch {
    return null;
  }
}
