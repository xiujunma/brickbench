/** What keeps a screen on: the browser's Screen Wake Lock, with what tests need to stand in for it. */
interface Lock {
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
}
interface Locks {
  request(type: 'screen'): Promise<Lock>;
}
type Page = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;

export interface KeepAwake {
  /** Keeps the screen on from now, asking the browser again if it said no before. */
  on(): void;
  /** Lets the screen turn off again. */
  off(): void;
  dispose(): void;
}

/**
 * Keeps the screen on while both hands are full of bricks. Browsers that
 * cannot leave it as it is, and one that will not now (a low battery, or no
 * tap on the page yet) is asked again at the next step. A page out of sight
 * loses its lock, and asks for it back once it shows again.
 */
export function createKeepAwake(locks: Locks | undefined, page: Page): KeepAwake {
  let wanted = false;
  let asking = false;
  let held: Lock | null = null;

  const letGo = (): void => {
    const lock = held;
    held = null;
    void lock?.release().catch(() => undefined);
  };

  const ask = async (): Promise<void> => {
    if (!locks || !wanted || asking || held || page.visibilityState !== 'visible') return;
    asking = true;
    try {
      const lock = await locks.request('screen');
      held = lock;
      lock.addEventListener('release', () => {
        if (held === lock) held = null;
      });
      // no longer wanted by the time it came
      if (!wanted) letGo();
    } catch {
      // not now
    } finally {
      asking = false;
    }
  };

  const onShown = (): void => void ask();
  page.addEventListener('visibilitychange', onShown);

  const off = (): void => {
    wanted = false;
    letGo();
  };

  return {
    on: () => {
      wanted = true;
      void ask();
    },
    off,
    dispose: () => {
      page.removeEventListener('visibilitychange', onShown);
      off();
    },
  };
}
