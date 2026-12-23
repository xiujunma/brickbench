import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { stubGlobal, unstubAllGlobals } from '../testing/helpers';
import { copyWhenMade } from './clipboard';

/** Holds what it is given, as the browser's own does. */
class Item {
  constructor(readonly data: Readonly<Record<string, Promise<Blob>>>) {}
}

/** A clipboard that remembers what was copied, and whether it takes promises. */
function clipboard(takesPromises = true) {
  const copied: string[] = [];
  const asked: string[] = [];
  return {
    copied,
    asked,
    write: async (items: ClipboardItem[]): Promise<void> => {
      asked.push('write');
      if (!takesPromises) throw new TypeError('no promises');
      const [item] = items as unknown as Item[];
      copied.push(await (await item!.data['text/plain']!).text());
    },
    writeText: async (text: string): Promise<void> => {
      asked.push('writeText');
      copied.push(text);
    },
  };
}

beforeEach(() => stubGlobal('ClipboardItem', Item));
afterEach(unstubAllGlobals);

describe('copying text that is still being made', () => {
  it('asks the clipboard within the click, before the text is there', async () => {
    const board = clipboard();
    let finish = (_text: string): void => undefined;
    const copying = copyWhenMade(new Promise((resolve) => (finish = resolve)), board);
    expect(board.asked).toEqual(['write']);
    expect(board.copied).toEqual([]);
    finish('a link');
    await copying;
    expect(board.copied).toEqual(['a link']);
    expect(board.asked).toEqual(['write']);
  });

  it('waits for the text where the clipboard takes no promises, or knows no such items', async () => {
    const refusing = clipboard(false);
    await copyWhenMade(Promise.resolve('a link'), refusing);
    expect(refusing.copied).toEqual(['a link']);
    stubGlobal('ClipboardItem', undefined);
    const older = clipboard();
    await copyWhenMade(Promise.resolve('a link'), older);
    expect(older).toMatchObject({ copied: ['a link'], asked: ['writeText'] });
  });

  it('copies nothing when the text cannot be made, and says why', async () => {
    for (const board of [clipboard(), clipboard(false)]) {
      expect(await copyWhenMade(Promise.reject(new Error('too long')), board).catch((error: Error) => error.message)).toBe('too long');
      expect(board.copied).toEqual([]);
    }
  });

  it('says so when the browser does not allow it', async () => {
    const refuse = (): Promise<void> => Promise.reject(new Error('not allowed'));
    expect(await copyWhenMade(Promise.resolve('a link'), { write: refuse, writeText: refuse }).catch((error: Error) => error.message)).toBe('not allowed');
  });
});
