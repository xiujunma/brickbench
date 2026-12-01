import { describe, expect, it } from 'bun:test';
import { CHOICE_KEY, CHOICE_LASTS_MS, readChoice, saveChoice, type ChoiceStorage } from './consent';

const NOW = Date.UTC(2026, 11, 1, 12);
const DAY = 24 * 60 * 60 * 1000;

/** Storage holding `saved` under the answer's key, recording what is written. */
function storageWith(saved: string | null = null): { readonly storage: () => ChoiceStorage; readonly items: Map<string, string> } {
  const items = new Map<string, string>(saved === null ? [] : [[CHOICE_KEY, saved]]);
  const store: ChoiceStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
  return { storage: () => store, items };
}

/** Storage the browser blocks: even reaching it throws, as localStorage can. */
const blocked = (): ChoiceStorage => {
  throw new DOMException('The operation is insecure.', 'SecurityError');
};

describe('the visitor’s answer', () => {
  it('is kept with the time it was given, and read back', () => {
    const { storage, items } = storageWith();
    expect(readChoice(storage, NOW)).toBeNull();
    expect(saveChoice(storage, 'granted', NOW)).toBe(true);
    expect(JSON.parse(items.get(CHOICE_KEY) ?? '')).toEqual({ choice: 'granted', at: NOW });
    expect(readChoice(storage, NOW + DAY)).toBe('granted');
    saveChoice(storage, 'denied', NOW + 2 * DAY);
    expect(readChoice(storage, NOW + 3 * DAY)).toBe('denied');
  });

  it('holds for about six months, then the banner asks again', () => {
    expect(CHOICE_LASTS_MS).toBe(182 * DAY);
    const { storage } = storageWith(JSON.stringify({ choice: 'denied', at: NOW }));
    expect(readChoice(storage, NOW + CHOICE_LASTS_MS - 1)).toBe('denied');
    expect(readChoice(storage, NOW + CHOICE_LASTS_MS)).toBeNull();
  });

  it('counts as no answer when what is kept is not one', () => {
    // dated now, so only the shape can make them fail
    const kept = ['granted', '{', 'null', '[]', '"granted"', `{"choice":"maybe","at":${NOW}}`, '{"choice":"granted"}', `{"choice":"granted","at":"${NOW}"}`];
    for (const saved of kept) expect(readChoice(storageWith(saved).storage, NOW)).toBeNull();
    expect(readChoice(storageWith(`{"choice":"granted","at":${NOW}}`).storage, NOW)).toBe('granted');
  });

  it('counts an answer dated more than a day ahead as none, so a wrong clock can’t make it hold for good', () => {
    expect(readChoice(storageWith(JSON.stringify({ choice: 'granted', at: NOW + 60_000 })).storage, NOW)).toBe('granted');
    expect(readChoice(storageWith(JSON.stringify({ choice: 'granted', at: NOW + 2 * DAY })).storage, NOW)).toBeNull();
  });

  it('counts as no answer where the browser blocks storage, and saving says it failed', () => {
    expect(readChoice(blocked, NOW)).toBeNull();
    expect(saveChoice(blocked, 'granted', NOW)).toBe(false);
  });
});
