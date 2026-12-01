import { describe, expect, it } from 'bun:test';
import { ANALYTICS_ID } from '../lib/config';
import { startAnalytics, type AnalyticsWindow } from './analytics';

/** The address a visitor's browser gives the site, written out, so a change to SITE_URL can't pass unnoticed. */
const LIVE_ORIGIN = 'https://brickbench.app';

interface FakeScript {
  async: boolean;
  src: string;
}

/** A window at `origin` that records the scripts added to its head. */
function windowAt(origin: string): { readonly win: AnalyticsWindow; readonly added: FakeScript[] } {
  const added: FakeScript[] = [];
  const win: AnalyticsWindow = {
    location: { origin },
    document: {
      createElement: () => ({ async: false, src: '' }) as FakeScript as unknown as HTMLScriptElement,
      head: { append: (node) => void added.push(node as unknown as FakeScript) },
    },
  };
  return { win, added };
}

describe('startAnalytics', () => {
  it('starts Google Analytics on brickbench.app, as Google’s snippet does', () => {
    const { win, added } = windowAt(LIVE_ORIGIN);
    expect(startAnalytics(win)).toBe(true);
    expect(added).toEqual([{ async: true, src: `https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}` }]);
    expect(typeof win.gtag).toBe('function');
    const commands = (win.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
    expect(commands).toHaveLength(2);
    expect(commands[0]?.[0]).toBe('js');
    expect(commands[0]?.[1]).toBeInstanceOf(Date);
    expect(commands[1]).toEqual(['config', ANALYTICS_ID]);
    // gtag.js takes a command only as an arguments object: an array is ignored
    for (const entry of win.dataLayer ?? []) expect(Object.prototype.toString.call(entry)).toBe('[object Arguments]');
  });

  it('keeps what the page put in the data layer before it', () => {
    const { win } = windowAt(LIVE_ORIGIN);
    win.dataLayer = [{ event: 'earlier' }];
    startAnalytics(win);
    expect(win.dataLayer[0]).toEqual({ event: 'earlier' });
    expect(win.dataLayer).toHaveLength(3);
  });

  it('does nothing anywhere else, so previews, tests and copies of the site count no visits', () => {
    const elsewhere = [
      'http://127.0.0.1:4322',
      'http://localhost:4321',
      'https://www.brickbench.app',
      'https://app.brickbench.app',
      'https://brickbench-site.pages.dev',
      'https://brickbench.app.example',
      'http://brickbench.app',
      'null',
    ];
    for (const origin of elsewhere) {
      const { win, added } = windowAt(origin);
      expect(startAnalytics(win)).toBe(false);
      expect(added).toEqual([]);
      expect(win.dataLayer).toBeUndefined();
      expect(win.gtag).toBeUndefined();
    }
  });
});
