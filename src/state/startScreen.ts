/**
 * The start screen: with no model to come back to, it asks what someone
 * came for. It goes as soon as they begin, whether they choose there or
 * just build beside it, and stays away until the page is opened again.
 */
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { EditorData, EditorState } from './types';

export interface StartScreen {
  readonly open: boolean;
  /** The names of the files being opened, the latest last. */
  readonly opening: readonly string[];
}

/** What changes once someone has begun: the model, or what they build it with. */
const BEGUN_BY: readonly (keyof EditorData)[] = ['history', 'name', 'settings', 'tool', 'activePartId', 'activeColorId', 'buildRotation'];

function hasBegun(now: EditorState, before: EditorState): boolean {
  return BEGUN_BY.some((key) => now[key] !== before[key]);
}

export function createStartScreen(): StoreApi<StartScreen> {
  return createStore<StartScreen>(() => ({ open: false, opening: [] }));
}

export const startScreenStore = createStartScreen();

export function useStartScreen<T>(selector: (state: StartScreen) => T): T {
  return useStore(startScreenStore, selector);
}

/** Asks, unless there is a model already, until something is begun. */
export function showStartScreen(editor: StoreApi<EditorState>, screen: StoreApi<StartScreen> = startScreenStore): void {
  if (editor.getState().history.present.bricks.size > 0) return;
  screen.setState({ open: true });
  const stopWatching = editor.subscribe((now, before) => {
    if (hasBegun(now, before)) closeStartScreen(screen);
  });
  const stopWaiting = screen.subscribe(({ open }) => {
    if (open) return;
    stopWatching();
    stopWaiting();
  });
}

/** Asks once a link to a model has been tried, if nothing came of it and nothing was begun meanwhile. */
export async function showAfterLink(tried: Promise<void>, editor: StoreApi<EditorState>, screen: StoreApi<StartScreen> = startScreenStore): Promise<void> {
  const before = editor.getState();
  try {
    await tried;
  } finally {
    if (!hasBegun(editor.getState(), before)) showStartScreen(editor, screen);
  }
}

export function closeStartScreen(screen: StoreApi<StartScreen> = startScreenStore): void {
  if (screen.getState().open) screen.setState({ open: false });
}

/** Opens the file with this name as `open` does, with the start screen, if it is there, saying so meanwhile. */
export async function whileOpening<T>(name: string, open: () => Promise<T>, screen: StoreApi<StartScreen> = startScreenStore): Promise<T> {
  screen.setState(({ opening }) => ({ opening: [...opening, name] }));
  try {
    return await open();
  } finally {
    screen.setState(({ opening }) => {
      // only this one: the same file may have been dropped twice
      const done = opening.indexOf(name);
      return { opening: opening.filter((_, index) => index !== done) };
    });
  }
}
