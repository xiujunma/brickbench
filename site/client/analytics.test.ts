import { describe, expect, it } from 'bun:test';
import { ANALYTICS_ID } from '../lib/config';
import { clearAnalyticsCookies, startAnalytics, stopAnalytics, type AnalyticsWindow } from './analytics';

/** The address a visitor's browser gives the site, written out, so a change to SITE_URL can't pass unnoticed. */
const LIVE_ORIGIN = 'https://brickbench.app';
const DISABLE = `ga-disable-${ANALYTICS_ID}`;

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

/** The commands in the data layer, each as a plain list. */
function commands(win: AnalyticsWindow): unknown[][] {
  return (win.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
}

describe('startAnalytics', () => {
  it('starts Google Analytics on brickbench.app, as Google’s snippet does, with consent to analytics and nothing else', () => {
    const { win, added } = windowAt(LIVE_ORIGIN);
    expect(startAnalytics(win)).toBe(true);
    expect(added).toEqual([{ async: true, src: `https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}` }]);
    expect(typeof win.gtag).toBe('function');
    const [consent, js, config, ...rest] = commands(win);
    expect(consent).toEqual(['consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }]);
    expect(js?.[0]).toBe('js');
    expect(js?.[1]).toBeInstanceOf(Date);
    expect(config).toEqual(['config', ANALYTICS_ID]);
    expect(rest).toEqual([]);
    // gtag.js takes a command only as an arguments object: an array is ignored
    for (const entry of win.dataLayer ?? []) expect(Object.prototype.toString.call(entry)).toBe('[object Arguments]');
  });

  it('keeps what the page put in the data layer before it', () => {
    const { win } = windowAt(LIVE_ORIGIN);
    win.dataLayer = [{ event: 'earlier' }];
    startAnalytics(win);
    expect(win.dataLayer[0]).toEqual({ event: 'earlier' });
    expect(win.dataLayer).toHaveLength(4);
  });

  it('loads the tag once a page, and switches it back on after it was stopped', () => {
    const { win, added } = windowAt(LIVE_ORIGIN);
    startAnalytics(win);
    stopAnalytics(win);
    expect(startAnalytics(win)).toBe(true);
    expect(added).toHaveLength(1);
    expect(Reflect.get(win, DISABLE)).toBe(false);
    expect(commands(win).at(-1)).toEqual(['consent', 'update', { analytics_storage: 'granted' }]);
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

describe('stopAnalytics', () => {
  it('stops the tag sending anything more from the page, and withdraws consent to its cookies', () => {
    const { win } = windowAt(LIVE_ORIGIN);
    startAnalytics(win);
    stopAnalytics(win);
    expect(Reflect.get(win, DISABLE)).toBe(true);
    expect(commands(win).at(-1)).toEqual(['consent', 'update', { analytics_storage: 'denied' }]);
  });

  it('is safe on a page where Google Analytics never started', () => {
    const { win } = windowAt(LIVE_ORIGIN);
    stopAnalytics(win);
    expect(Reflect.get(win, DISABLE)).toBe(true);
    expect(win.dataLayer).toBeUndefined();
  });
});

describe('clearAnalyticsCookies', () => {
  /** A document whose cookies read as `cookies`, recording what is written. */
  function documentWith(cookies: string): { readonly doc: { cookie: string }; readonly written: string[] } {
    const written: string[] = [];
    const doc = {
      get cookie(): string {
        return cookies;
      },
      set cookie(value: string) {
        written.push(value);
      },
    };
    return { doc, written };
  }

  it('deletes Google Analytics’ cookies, on the site’s domain and on the host alone, and no others', () => {
    const { doc, written } = documentWith(`_ga=GA1.1.123.456; theme=dark; _ga_${ANALYTICS_ID.replace(/^G-/, '')}=GS2.1.s1; _gallery=1`);
    clearAnalyticsCookies(doc, 'brickbench.app');
    const session = `_ga_${ANALYTICS_ID.replace(/^G-/, '')}`;
    expect(written).toEqual([
      '_ga=; Max-Age=0; Path=/; Domain=brickbench.app',
      '_ga=; Max-Age=0; Path=/',
      `${session}=; Max-Age=0; Path=/; Domain=brickbench.app`,
      `${session}=; Max-Age=0; Path=/`,
    ]);
  });

  it('writes nothing when there are none', () => {
    const { doc, written } = documentWith('');
    clearAnalyticsCookies(doc, 'brickbench.app');
    expect(written).toEqual([]);
  });
});
