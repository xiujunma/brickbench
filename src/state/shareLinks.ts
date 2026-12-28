/**
 * File › Copy share link and Copy build-along link, and opening the links:
 * the model travels in the link itself (src/core/io/shareLink.ts and
 * buildLink.ts), so no server keeps it.
 */
import { DEFAULT_VIEW_DIRECTION } from '../core/instructions/camera';
import { DEFAULT_STEP_OPTIONS } from '../core/instructions/steps';
import { buildFragment, isBuildLink, type BuildOptions } from '../core/io/buildLink';
import { serializeDocument, type ModelDocument } from '../core/io/modelFile';
import { MAX_LINK_LENGTH, readShareFragment, shareFragment } from '../core/io/shareLink';
import { desktopApi } from '../desktop/protocol';
import { getEngine } from '../editor/engineRegistry';
import { copyWhenMade } from './clipboard';
import { parseModelText, showDocument } from './commands';
import { editorStore } from './editorStore';
import { leaveOpenModel } from './leaveModel';
import type { ToastTone } from './types';

/** Where share links point: this page, on the web. The desktop app has no address anyone else can open. */
export function shareBase(): string | null {
  if (desktopApi() !== null || typeof location === 'undefined') return null;
  return `${location.origin}${location.pathname}`;
}

/** A kind of link, and what to say about it. */
interface LinkKind {
  readonly fragment: (doc: ModelDocument) => Promise<string>;
  readonly copied: string;
  /** What to send instead of a model that does not fit. */
  readonly tooBig: string;
}

/** Says how copying went. */
type Tell = (message: string, tone: ToastTone) => void;

const inToast: Tell = (message, tone) => editorStore.getState().toast(message, tone);

class LinkTooLong extends Error {
  constructor(readonly characters: number) {
    super('The link is too long.');
  }
}

/** Copies a link that carries the model, unless it is empty or too big for a link. Nothing may be waited for before the copying starts (see ./clipboard.ts). */
async function copyLink({ fragment, copied, tooBig }: LinkKind, tell: Tell): Promise<void> {
  const { name, history, settings } = editorStore.getState();
  const base = shareBase();
  if (base === null) {
    tell('Share links come from BrickBench on the web. To send this model, save it to a file.', 'info');
    return;
  }
  if (history.present.bricks.size === 0) {
    tell('The model is empty: build something to share first.', 'info');
    return;
  }
  const link = fragment({ name, model: history.present, settings }).then((made) => {
    const characters = base.length + made.length;
    if (characters > MAX_LINK_LENGTH) throw new LinkTooLong(characters);
    return `${base}${made}`;
  });
  try {
    await copyWhenMade(link);
    tell(copied, 'success');
  } catch (error: unknown) {
    if (error instanceof LinkTooLong) tell(`This model is too big for a link (${error.characters.toLocaleString('en')} characters). ${tooBig}`, 'info');
    else tell('The link could not be copied: the browser did not allow it.', 'error');
  }
}

/** Copies a link that opens a copy of the model in the editor. */
export function copyShareLink(): Promise<void> {
  const kind: LinkKind = {
    fragment: (doc) => shareFragment(serializeDocument(doc)),
    copied: 'Link copied. Anyone who opens it gets their own copy of this model.',
    tooBig: 'Send its file instead: File › Save to file.',
  };
  return copyLink(kind, inToast);
}

/**
 * Copies a link to build the model along with, step by step (src/buildAlong):
 * its steps as chosen, or the user's own if there are any, and seen the way
 * the model is seen now.
 */
export function copyBuildLink(steps?: Pick<BuildOptions, 'order' | 'partsPerStep'>, tell: Tell = inToast): Promise<void> {
  const kind: LinkKind = {
    fragment: ({ model, ...doc }) => {
      const { order, partsPerStep } = steps ?? { ...DEFAULT_STEP_OPTIONS, ...(model.plan ? { order: 'custom' as const } : {}) };
      // steps of the user's own that the link does not follow stay out of it
      const carried = order === 'custom' ? model : { bricks: model.bricks };
      const view = getEngine()?.viewDirection() ?? DEFAULT_VIEW_DIRECTION;
      return buildFragment(serializeDocument({ ...doc, model: carried }), { order, partsPerStep, view });
    },
    copied: 'Build-along link copied. It opens your model step by step, on a phone too.',
    tooBig: 'Send its building instructions as a PDF instead.',
  };
  return copyLink(kind, tell);
}

/** Opens the model a share link in the address carries, then takes the link out, so a reload keeps the model as edited. */
export async function openSharedModel(): Promise<void> {
  const read = await readShareFragment(location.hash);
  if (read === null) return;
  window.history.replaceState(null, '', `${location.pathname}${location.search}`);
  const { toast } = editorStore.getState();
  if (!read.ok) {
    toast(read.error, 'error');
    return;
  }
  const result = await parseModelText(read.value);
  if (!result.ok) {
    toast(`The shared model could not be opened: ${result.error}`, 'error');
    return;
  }
  if (!(await leaveOpenModel(`Open the shared model “${result.value.doc.name}”?`))) return;
  showDocument(result.value, `Opened the shared model “${result.value.doc.name}”.`);
}

/** A build-along link has a page of its own: once the open model is saved, this one starts again to show it (see src/main.tsx). */
async function leaveForBuildAlong(): Promise<void> {
  if (await leaveOpenModel('Leave the editor for this build-along link?', true)) window.location.reload();
  else window.history.replaceState(null, '', `${location.pathname}${location.search}`);
}

/** Opens a share link the page starts with, done once it has been tried, and any link pasted into the address bar later. */
export function startShareLinks(target: Pick<Window, 'addEventListener'>): Promise<void> {
  target.addEventListener('hashchange', () => void (isBuildLink(location.hash) ? leaveForBuildAlong() : openSharedModel()));
  return openSharedModel();
}
