/**
 * Build-along links: a model in the address, as in a share link
 * (./shareLink.ts), with how its building steps are planned and the way it
 * is first seen. Whoever opens one follows the steps in 3D (src/buildAlong).
 *
 *   #build=1.<model>.<heading>.<tilt>.<parts per step><order>
 *
 * The 1 is the format, for links that come later. The order's letter comes
 * last: a link cut short on the way never passes for a whole one, and an app
 * that leaves punctuation off the end of a link finds none there.
 */
import type { Vec3 } from '../grid';
import { DEFAULT_VIEW_DIRECTION, drawableDirection } from '../instructions/camera';
import type { BookletOrder } from '../instructions/planView';
import type { Result } from './modelFile';
import { MAX_SHARED_BYTES, packText, unpackText, type Unpacked } from './shareLink';

/** What starts a build-along link's fragment. */
export const BUILD_FRAGMENT = '#build=1.';

export interface BuildOptions {
  readonly order: BookletOrder;
  /** For steps planned automatically, and for bricks the maker's own steps leave out. */
  readonly partsPerStep: number;
  /** The direction the model is seen along, wherever a step has no view of its own. */
  readonly view: Vec3;
}

/** What a build-along link holds: the model's file text, and how it is built. */
export interface BuildLink extends BuildOptions {
  readonly text: string;
}

const LETTERS: Readonly<Record<BookletOrder, string>> = { layers: 'b', 'build-order': 'a', custom: 'c' };
const ORDERS: ReadonlyMap<string, BookletOrder> = new Map(Object.entries(LETTERS).map(([order, letter]) => [letter, order as BookletOrder]));
/** The model, the way it is seen in whole degrees, the parts per step and the order's letter. */
const PARTS = /^([\w-]+)\.(\d{1,3})\.(\d{1,2})\.([1-9]\d?)([a-z])$/;
const MAX_PARTS_PER_STEP = 99;
const DEGREES = 180 / Math.PI;

const PROBLEMS: Readonly<Record<Exclude<Unpacked, { readonly ok: true }>['reason'], string>> = {
  broken: 'This link is broken, most likely cut short on the way. Ask for it to be sent again.',
  'too big': 'The model in this link is too big to open.',
  'old browser': 'This browser is too old to open this link. Update it, or open the link in another one.',
};

export function isBuildLink(fragment: string): boolean {
  return fragment.startsWith(BUILD_FRAGMENT);
}

/** A direction as whole degrees: its heading, from +Z round towards +X, and how far it looks down. */
function toDegrees(view: Vec3): { readonly heading: number; readonly tilt: number } {
  const { x, y, z } = drawableDirection(view) ?? DEFAULT_VIEW_DIRECTION;
  const heading = Math.round(Math.atan2(x, z) * DEGREES);
  const tilt = Math.round(Math.asin(-y / Math.hypot(x, y, z)) * DEGREES);
  return { heading: (heading + 360) % 360, tilt: Math.max(0, tilt) };
}

function fromDegrees(heading: number, tilt: number): Vec3 {
  const across = Math.cos(tilt / DEGREES);
  return drawableDirection({ x: Math.sin(heading / DEGREES) * across, y: -Math.sin(tilt / DEGREES), z: Math.cos(heading / DEGREES) * across }) ?? DEFAULT_VIEW_DIRECTION;
}

/** The fragment that carries a saved model (its file text) and how it is built. */
export async function buildFragment(modelText: string, options: BuildOptions): Promise<string> {
  const { heading, tilt } = toDegrees(options.view);
  const partsPerStep = Math.min(MAX_PARTS_PER_STEP, Math.max(1, Math.floor(options.partsPerStep)));
  return `${BUILD_FRAGMENT}${await packText(modelText)}.${heading}.${tilt}.${partsPerStep}${LETTERS[options.order]}`;
}

/** What a fragment's build-along link holds; null when it is no such link, and an error when it is one that cannot be read. */
export async function readBuildFragment(fragment: string, limit = MAX_SHARED_BYTES): Promise<Result<BuildLink> | null> {
  if (!isBuildLink(fragment)) return null;
  const [, packed, heading, tilt, partsPerStep, letter = ''] = PARTS.exec(fragment.slice(BUILD_FRAGMENT.length)) ?? [];
  const order = ORDERS.get(letter);
  if (packed === undefined || order === undefined) return { ok: false, error: PROBLEMS.broken };
  const unpacked = await unpackText(packed, limit);
  if (!unpacked.ok) return { ok: false, error: PROBLEMS[unpacked.reason] };
  return { ok: true, value: { text: unpacked.value, order, partsPerStep: Number(partsPerStep), view: fromDegrees(Number(heading), Number(tilt)) } };
}
