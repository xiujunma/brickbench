/**
 * How far along each build is, kept in this browser under a number that
 * stands for its link: opening the link again offers to go on from there,
 * and a page that starts again in the middle of a build, as phones make
 * pages do when they run short of memory, comes back to the same step.
 */

export const PROGRESS_KEY = 'brickbench:build-along:v1';
/** In session storage, which each tab has to itself: the build this tab is in the middle of. */
export const OPEN_BUILD_KEY = 'brickbench:open-build:v1';
/** How many builds are remembered, the latest first. */
export const MAX_REMEMBERED = 50;

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** A build's id and the step it was left at, from 1. */
type Entry = readonly [id: string, step: number];

export interface Progress {
  /** The step a build was left at, from 1; null when it was not begun, or was finished. */
  leftAt(id: string): number | null;
  /** Whether this tab was in the middle of the build when its page last closed. */
  wasOpen(id: string): boolean;
  /** At a step of the build now. */
  reach(id: string, step: number): void;
  /** Away from its steps, which stay remembered. */
  pause(): void;
  /** Finished, or to be started over. */
  forget(id: string): void;
}

/** What stands for a link: 32-bit FNV-1a, so that nothing of the model itself is kept. */
export function linkId(fragment: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < fragment.length; i++) hash = Math.imul(hash ^ fragment.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36);
}

function isEntry(value: unknown): value is Entry {
  return Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && Number.isInteger(value[1]) && value[1] > 0;
}

export function createProgress(storage: Storage | null, tab: Storage | null): Progress {
  /** What is remembered while the page is open, where the browser stores nothing. */
  let entries: readonly Entry[] = [];

  const load = (): readonly Entry[] => {
    try {
      // another tab may have gone on with another build since
      const stored: unknown = JSON.parse(storage?.getItem(PROGRESS_KEY) ?? 'null');
      if (Array.isArray(stored)) entries = stored.filter(isEntry);
    } catch {
      // blocked storage, or text that is not JSON: what this page remembers will do
    }
    return entries;
  };

  const save = (next: readonly Entry[]): void => {
    entries = next.slice(0, MAX_REMEMBERED);
    try {
      storage?.setItem(PROGRESS_KEY, JSON.stringify(entries));
    } catch {
      // full or blocked storage: remembered until the page closes
    }
  };

  const others = (id: string): readonly Entry[] => load().filter(([other]) => other !== id);

  const pause = (): void => {
    try {
      tab?.removeItem(OPEN_BUILD_KEY);
    } catch {
      // blocked storage held nothing either
    }
  };

  return {
    leftAt: (id) => load().find(([other]) => other === id)?.[1] ?? null,
    wasOpen: (id) => {
      try {
        return tab?.getItem(OPEN_BUILD_KEY) === id;
      } catch {
        return false;
      }
    },
    reach: (id, step) => {
      save([[id, step], ...others(id)]);
      try {
        tab?.setItem(OPEN_BUILD_KEY, id);
      } catch {
        // the page then starts at the cover, which offers to go on
      }
    },
    pause,
    forget: (id) => {
      save(others(id));
      pause();
    },
  };
}

function browserStorage(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window[kind];
  } catch {
    return null;
  }
}

export const progress = createProgress(browserStorage('localStorage'), browserStorage('sessionStorage'));
