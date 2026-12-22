/**
 * A model's picture for the gallery and the lists of models: the whole
 * model, from the angle the building instructions use, on white, drawn the
 * way their pages are.
 */
import { DEFAULT_VIEW_DIRECTION } from '../core/instructions/camera';
import type { SceneSettings } from '../core/io/modelFile';
import type { Brick } from '../core/model/types';
import type { PartLookup } from '../core/parts/types';
import { InstructionRenderer } from './instructionRenderer';
import type { MeshSource } from './meshStore';

export const THUMBNAIL_WIDTH = 480;
export const THUMBNAIL_HEIGHT = 360;

export interface ModelThumbnail {
  /** A JPEG data URL. */
  readonly url: string;
  /** The parts drawn as plain boxes, as their shapes could not be loaded. */
  readonly missing: readonly string[];
}

/** Draws the model; throws when WebGL cannot. */
export async function renderModelThumbnail(
  bricks: readonly Brick[],
  settings: SceneSettings,
  lookup: PartLookup,
  meshes: MeshSource | null,
): Promise<ModelThumbnail> {
  const renderer = new InstructionRenderer(lookup, { baseplate: settings, highlight: false, meshes });
  try {
    const missing = await renderer.preload(new Set(bricks.map((brick) => brick.partId)));
    renderer.setView(bricks, DEFAULT_VIEW_DIRECTION, settings.baseplateSize > 0);
    return { url: renderer.renderStep([], bricks, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT), missing };
  } finally {
    renderer.dispose();
  }
}
