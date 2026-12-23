import { describe, expect, it, vi } from 'bun:test';
import { createKeepAwake } from './keepAwake';

/** A page that can be hidden, and locks that are given, refused, or taken back as pages are hidden. */
function browser() {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
  const live = new Set<EventTarget>();
  let refuses = false;
  const locks = {
    request: vi.fn(() => {
      if (refuses) return Promise.reject(new DOMException('low battery', 'NotAllowedError'));
      const lock = Object.assign(new EventTarget(), {
        release: () => {
          if (live.delete(lock)) lock.dispatchEvent(new Event('release'));
          return Promise.resolve();
        },
      });
      live.add(lock);
      return Promise.resolve(lock);
    }),
  };
  return {
    page: page as unknown as Document,
    locks,
    held: () => live.size,
    refuse: (on: boolean) => void (refuses = on),
    show: (visible: boolean) => {
      page.visibilityState = visible ? 'visible' : 'hidden';
      if (!visible) for (const lock of [...live]) void (lock as unknown as { release(): Promise<void> }).release();
      page.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('keeping the screen on', () => {
  it('lasts from step to step with one lock, until let go', async () => {
    const { locks, page, held } = browser();
    const awake = createKeepAwake(locks, page);
    expect(locks.request).not.toHaveBeenCalled();
    awake.on();
    awake.on();
    await settled();
    awake.on();
    await settled();
    expect(locks.request).toHaveBeenCalledTimes(1);
    expect(held()).toBe(1);
    awake.off();
    expect(held()).toBe(0);
  });

  it('comes back with the page', async () => {
    const { locks, page, held, show } = browser();
    const awake = createKeepAwake(locks, page);
    awake.on();
    await settled();
    show(false);
    expect(held()).toBe(0);
    show(true);
    await settled();
    expect(held()).toBe(1);
    // but not when it is no longer wanted
    awake.off();
    show(false);
    show(true);
    await settled();
    expect(held()).toBe(0);
  });

  it('asks again at the next step when the browser said no', async () => {
    const { locks, page, held, refuse } = browser();
    const awake = createKeepAwake(locks, page);
    refuse(true);
    awake.on();
    await settled();
    expect(held()).toBe(0);
    refuse(false);
    awake.on();
    await settled();
    expect(held()).toBe(1);
  });

  it('lets go of a lock that comes too late', async () => {
    const { locks, page, held } = browser();
    const awake = createKeepAwake(locks, page);
    awake.on();
    awake.off();
    await settled();
    expect(held()).toBe(0);
    awake.on();
    await settled();
    awake.dispose();
    page.dispatchEvent(new Event('visibilitychange'));
    await settled();
    expect(held()).toBe(0);
  });

  it('does nothing in a browser that cannot', () => {
    const awake = createKeepAwake(undefined, browser().page);
    awake.on();
    awake.off();
    awake.dispose();
  });
});
