/**
 * Google Analytics on brickbench.app, once the visitor accepts analytics cookies
 * in the cookie banner (consent.ts): the Google tag, set up as Google's snippet
 * sets it up, but from the site's own script, so the security policy
 * (static/_headers) needs no inline script. Anywhere else, such as
 * `bun run site:preview`, the tests and copies of the site, it does nothing, so
 * no visit there is counted and no page there loads anything from Google.
 */
import { ANALYTICS_ID, SITE_URL } from '../lib/config';

/** Google's switch that stops the tag sending anything more from the page. */
const DISABLE = `ga-disable-${ANALYTICS_ID}`;

/** The parts of the window it uses, so the tests can hand it one of their own. */
export interface AnalyticsWindow {
  readonly location: { readonly origin: string };
  readonly document: {
    createElement(tagName: 'script'): HTMLScriptElement;
    readonly head: { append(node: Node): void };
  };
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
}

/**
 * Starts Google Analytics on brickbench.app's own pages, and says whether it
 * did. The tag loads once a page: started again, it is only switched back on.
 */
export function startAnalytics(win: AnalyticsWindow): boolean {
  if (win.location.origin !== SITE_URL) return false;
  Reflect.set(win, DISABLE, false);
  if (win.gtag) {
    win.gtag('consent', 'update', { analytics_storage: 'granted' });
    return true;
  }
  const dataLayer = (win.dataLayer ??= []);
  // as in Google's snippet: gtag.js reads a command only as an arguments object, not an array
  const gtag: (...args: unknown[]) => void = function gtag(): void {
    dataLayer.push(arguments);
  };
  win.gtag = gtag;
  // the visitor accepted analytics cookies and nothing more: the site has no adverts
  gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  gtag('js', new Date());
  gtag('config', ANALYTICS_ID);
  const script = win.document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}`;
  win.document.head.append(script);
  return true;
}

/** Stops Google Analytics on the page when the visitor rejects analytics cookies: it sends nothing more and writes no more cookies. */
export function stopAnalytics(win: AnalyticsWindow): void {
  Reflect.set(win, DISABLE, true);
  win.gtag?.('consent', 'update', { analytics_storage: 'denied' });
}

/** Deletes Google Analytics' cookies, `_ga` and `_ga_<id>`, which it sets on the site's domain. */
export function clearAnalyticsCookies(doc: { cookie: string }, hostname: string): void {
  const names = doc.cookie
    .split(';')
    .map((pair) => pair.split('=')[0]?.trim() ?? '')
    .filter((name) => name === '_ga' || name.startsWith('_ga_'));
  for (const name of names) {
    doc.cookie = `${name}=; Max-Age=0; Path=/; Domain=${hostname}`;
    doc.cookie = `${name}=; Max-Age=0; Path=/`;
  }
}
