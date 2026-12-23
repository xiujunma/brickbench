/** Opens a build-along link: reads the model it carries, and lays out how it is built, page by page. */
import type { Vec3 } from '../core/grid';
import { booklet, bookletPlan, type Booklet } from '../core/instructions/planView';
import { readBuildFragment } from '../core/io/buildLink';
import { parseDocument, type SceneSettings } from '../core/io/modelFile';
import { buildPartsList, type PartsListRow } from '../core/io/partsList';
import { createIdFactory } from '../core/model/ids';
import { allBricks } from '../core/model/model';
import type { Brick } from '../core/model/types';
import { getPart } from '../core/parts/catalog';
import { partLibrary, usesLibraryParts, type PartLibrary } from '../state/library';
import { linkId } from './progress';

/** A model to build along with. */
export interface Build {
  /** Stands for its link in what this browser remembers of it (see ./progress.ts). */
  readonly id: string;
  readonly name: string;
  readonly settings: SceneSettings;
  readonly bricks: readonly Brick[];
  /** Every part it takes. */
  readonly parts: readonly PartsListRow[];
  readonly steps: Booklet;
  /** The direction it is seen along, wherever a step has no view of its own. */
  readonly view: Vec3;
  /** The model's file text, to open it in the editor. */
  readonly text: string;
  /** What of the model could not be shown. */
  readonly warnings: readonly string[];
}

export type OpenedBuild =
  | { readonly ok: true; readonly build: Build }
  /** `retry`: whether it may go better another time, as when the connection was down. */
  | { readonly ok: false; readonly error: string; readonly retry: boolean };

const cannot = (error: string, retry = false): OpenedBuild => ({ ok: false, error, retry });

/** Loads the parts library if the model uses it: without it the model would come with parts missing. Null once it is there, else why it is not. */
async function needParts(text: string, library: Pick<PartLibrary, 'load'>): Promise<OpenedBuild | null> {
  if (!usesLibraryParts(text)) return null;
  const { status, error } = await library.load();
  if (status === 'ready') return null;
  if (status === 'missing') return cannot('This model uses LDraw library parts, and this copy of BrickBench was built without the library.');
  return cannot(error ?? 'The parts library could not be loaded.', true);
}

/** Opens the build-along link in an address's fragment. */
export async function openBuild(fragment: string, library: Pick<PartLibrary, 'load'> = partLibrary): Promise<OpenedBuild> {
  const read = await readBuildFragment(fragment);
  if (read === null) return cannot('This is not a build-along link.');
  if (!read.ok) return cannot(read.error);
  const { text, view, order, partsPerStep } = read.value;
  const problem = await needParts(text, library);
  if (problem) return problem;
  const parsed = parseDocument(text, getPart, createIdFactory());
  if (!parsed.ok) return cannot(`The model in this link could not be opened: ${parsed.error}`);
  const { doc, warnings } = parsed.value;
  const bricks = allBricks(doc.model);
  if (bricks.length === 0) return cannot('There is nothing to build in this link.');
  return {
    ok: true,
    build: {
      id: linkId(fragment),
      name: doc.name.trim() || 'Untitled model',
      settings: doc.settings,
      bricks,
      parts: buildPartsList(bricks, getPart),
      steps: booklet(bookletPlan(doc.model.bricks, doc.model.plan, { order, partsPerStep }, getPart), doc.model.bricks),
      view,
      text,
      warnings,
    },
  };
}
