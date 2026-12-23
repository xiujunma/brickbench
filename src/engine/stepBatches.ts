import { isOpaqueColor } from '../core/colors';
import { buildSpatialIndex } from '../core/model/spatial';
import { visibleStuds } from '../core/model/studs';
import type { Brick } from '../core/model/types';
import type { PartLookup } from '../core/parts/types';
import type { BrickBatches } from './brickBatches';

/** The two batches a building step is drawn with, each in a look of its own. */
export interface StepBatches {
  /** What stands already. */
  readonly built: BrickBatches;
  /** What the step adds. */
  readonly added: BrickBatches;
}

/** Draws a building step: what stands already and what the step adds, each brick with the studs nothing at the step covers. */
export function updateStepBatches(batches: StepBatches, built: readonly Brick[], added: readonly Brick[], lookup: PartLookup): void {
  const all = [...built, ...added];
  const index = buildSpatialIndex(all, lookup);
  const colors = new Map(all.map((b) => [b.id, b.colorId]));
  const isOpaque = (id: string): boolean => isOpaqueColor(colors.get(id) ?? -1);
  batches.built.update(built, visibleStuds(built, index, lookup, isOpaque));
  batches.added.update(added, visibleStuds(added, index, lookup, isOpaque));
}
