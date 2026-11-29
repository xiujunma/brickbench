/** The attribute on the page's root while the top bar is the window's title bar. */
export const TITLE_BAR_ATTRIBUTE = 'data-title-bar';

/**
 * What the page uses of navigator.windowControlsOverlay, which TypeScript's
 * DOM types leave out: whether the window's own buttons are over the page.
 */
export interface TitleBarOverlay extends EventTarget {
  readonly visible: boolean;
}

type Root = { toggleAttribute(name: string, force: boolean): unknown };

/**
 * In the desktop app on a Mac, the window's buttons sit over the page's top
 * bar (see electron/windowFrame.ts). While they do, marks the page's root,
 * so the top bar leaves room for them and moves the window when dragged;
 * full screen hides them, and the mark goes until they are back. Browsers,
 * and windows with the system's title bar, have no buttons over the page,
 * so their page stays as it is. Returns how to stop following.
 */
export function followTitleBar(overlay: TitleBarOverlay | undefined, root: Root): () => void {
  if (!overlay) return () => undefined;
  const follow = (): void => void root.toggleAttribute(TITLE_BAR_ATTRIBUTE, overlay.visible);
  follow();
  overlay.addEventListener('geometrychange', follow);
  return () => overlay.removeEventListener('geometrychange', follow);
}

/** The page's own navigator.windowControlsOverlay, where the browser has one. */
export function windowControlsOverlay(): TitleBarOverlay | undefined {
  return (navigator as Navigator & { readonly windowControlsOverlay?: TitleBarOverlay }).windowControlsOverlay;
}
