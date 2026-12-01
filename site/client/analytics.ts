/**
 * Google Analytics on brickbench.app: the Google tag, set up as Google's snippet
 * sets it up, but from the site's own script, so the security policy
 * (static/_headers) needs no inline script. Anywhere else, such as
 * `bun run site:preview`, the tests and copies of the site, it does nothing, so
 * no visit there is counted and no page there loads anything from Google.
 */
import { ANALYTICS_ID, SITE_URL } from '../lib/config';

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

/** Starts Google Analytics on brickbench.app's own pages, and says whether it did. */
export function startAnalytics(win: AnalyticsWindow): boolean {
  if (win.location.origin !== SITE_URL) return false;
  const dataLayer = (win.dataLayer ??= []);
  // as in Google's snippet: gtag.js reads a command only as an arguments object, not an array
  const gtag: (...args: unknown[]) => void = function gtag(): void {
    dataLayer.push(arguments);
  };
  win.gtag = gtag;
  gtag('js', new Date());
  gtag('config', ANALYTICS_ID);
  const script = win.document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}`;
  win.document.head.append(script);
  return true;
}
