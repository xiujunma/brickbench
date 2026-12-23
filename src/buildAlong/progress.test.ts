import { describe, expect, it } from 'bun:test';
import { createProgress, linkId, MAX_REMEMBERED, PROGRESS_KEY } from './progress';

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value), removeItem: (key: string) => void items.delete(key), items };
}

const blocked = {
  getItem: (): string => {
    throw new Error('blocked');
  },
  setItem: (): void => {
    throw new Error('blocked');
  },
  removeItem: (): void => {
    throw new Error('blocked');
  },
};

describe('how far along a build is', () => {
  it('is remembered in this browser, for each link', () => {
    const storage = memoryStorage();
    const progress = createProgress(storage, memoryStorage());
    expect(progress.leftAt('house')).toBeNull();
    progress.reach('house', 3);
    progress.reach('boat', 1);
    progress.reach('house', 4);
    // another visit, in another tab
    const later = createProgress(storage, memoryStorage());
    expect([later.leftAt('house'), later.leftAt('boat'), later.wasOpen('house')]).toEqual([4, 1, false]);
    later.forget('house');
    expect([progress.leftAt('house'), progress.leftAt('boat')]).toEqual([null, 1]);
  });

  it('goes on in the tab that was in the middle of it, but not once it left the steps', () => {
    const [storage, tab] = [memoryStorage(), memoryStorage()];
    createProgress(storage, tab).reach('house', 3);
    const reloaded = createProgress(storage, tab);
    expect([reloaded.wasOpen('house'), reloaded.wasOpen('boat')]).toEqual([true, false]);
    reloaded.pause();
    expect([reloaded.wasOpen('house'), reloaded.leftAt('house')]).toEqual([false, 3]);
    reloaded.reach('house', 3);
    reloaded.forget('house');
    expect(reloaded.wasOpen('house')).toBe(false);
  });

  it('is kept for the latest builds only', () => {
    const storage = memoryStorage();
    const progress = createProgress(storage, null);
    for (let i = 0; i <= MAX_REMEMBERED; i++) progress.reach(`build-${i}`, i + 1);
    expect(progress.leftAt('build-0')).toBeNull();
    expect(progress.leftAt('build-1')).toBe(2);
    expect(JSON.parse(storage.items.get(PROGRESS_KEY) ?? '[]')).toHaveLength(MAX_REMEMBERED);
  });

  it('lasts until the page closes where the browser stores nothing', () => {
    for (const storage of [blocked, null]) {
      const progress = createProgress(storage, storage);
      progress.reach('house', 7);
      progress.pause();
      expect([progress.leftAt('house'), progress.wasOpen('house')]).toEqual([7, false]);
      progress.forget('house');
      expect(progress.leftAt('house')).toBeNull();
    }
  });

  it('leaves out what is damaged', () => {
    expect(createProgress(memoryStorage({ [PROGRESS_KEY]: 'not json' }), null).leftAt('house')).toBeNull();
    const mixed = createProgress(memoryStorage({ [PROGRESS_KEY]: '[["house",0],["boat",2.5],["car"],7,["train",2]]' }), null);
    expect(['house', 'boat', 'car', 'train'].map((id) => mixed.leftAt(id))).toEqual([null, null, null, 2]);
  });
});

describe('what stands for a link', () => {
  it('is short, the same every time, and differs between links', () => {
    expect(linkId('#build=1.abc.38.36.6b')).toBe(linkId('#build=1.abc.38.36.6b'));
    expect(linkId('#build=1.abc.38.36.6b')).not.toBe(linkId('#build=1.abd.38.36.6b'));
    expect(linkId('x'.repeat(16_000))).toMatch(/^[0-9a-z]{1,7}$/);
    // the published test value for 32-bit FNV-1a
    expect(linkId('foobar')).toBe((0xbf9cf968).toString(36));
  });
});
