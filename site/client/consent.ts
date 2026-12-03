/**
 * The cookie banner. brickbench.app starts Google Analytics only once the visitor
 * accepts analytics cookies; until then, and if they reject them, the site loads
 * nothing from Google and sets no cookies. The answer is kept in the browser's
 * storage, not in a cookie, for about six months, and then the banner asks again.
 * Cookie settings, at the foot of every page, brings the banner back, and
 * rejecting deletes the cookies Google Analytics set. Without the script there is
 * no banner, and no Google Analytics either.
 */
import { clearAnalyticsCookies, startAnalytics, stopAnalytics } from './analytics';

export type Choice = 'granted' | 'denied';

/** Where the answer is kept, in localStorage. */
export const CHOICE_KEY = 'brickbench.analytics-consent';
const DAY_MS = 24 * 60 * 60 * 1000;
/** How long an answer holds before the banner asks again: about six months. */
export const CHOICE_LASTS_MS = 182 * DAY_MS;

/** The part of localStorage it uses. */
export interface ChoiceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * The visitor's answer, or null when they haven't given one, it is six months
 * old, or the browser blocks storage. An answer dated more than a day ahead
 * (given while the computer's clock was wrong) counts as none, so it can't hold
 * for good. Storage comes as a function because even reaching localStorage can
 * throw where it is blocked.
 */
export function readChoice(storage: () => ChoiceStorage, now: number): Choice | null {
  let saved: unknown;
  try {
    saved = JSON.parse(storage().getItem(CHOICE_KEY) ?? 'null');
  } catch {
    return null;
  }
  if (typeof saved !== 'object' || saved === null) return null;
  const { choice, at } = saved as { readonly choice?: unknown; readonly at?: unknown };
  if ((choice !== 'granted' && choice !== 'denied') || typeof at !== 'number') return null;
  const age = now - at;
  return age > -DAY_MS && age < CHOICE_LASTS_MS ? choice : null;
}

/** Keeps the visitor's answer, and says whether it could: where storage is blocked, the banner asks again on the next page. */
export function saveChoice(storage: () => ChoiceStorage, choice: Choice, now: number): boolean {
  try {
    storage().setItem(CHOICE_KEY, JSON.stringify({ choice, at: now }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Puts the banner in the page from its template at the end of the page, still
 * hidden, first after the skip link, so keyboards and screen readers reach it
 * early. Null where the page has no banner.
 */
function placeBanner(doc: Document): HTMLElement | null {
  const template = doc.getElementById('consent-template');
  if (!(template instanceof HTMLTemplateElement)) return null;
  const banner = doc.importNode(template.content, true).firstElementChild;
  if (!(banner instanceof HTMLElement)) return null;
  const skip = doc.querySelector('.skip-link');
  if (skip) skip.after(banner);
  else doc.body.prepend(banner);
  return banner;
}

/**
 * Runs Google Analytics on the page only with the answer "granted": shows the
 * banner until the visitor answers, and lets Cookie settings bring it back. A
 * banner brought back that way takes the focus, gives it back once answered,
 * and closes with Escape. An answer given in another tab, or while this page
 * sat in the back-forward cache, is taken up here too.
 */
export function askAboutAnalytics(win: Window): void {
  const doc = win.document;
  const storage = (): ChoiceStorage => win.localStorage;
  const banner = placeBanner(doc);
  const settings = doc.querySelector<HTMLButtonElement>('button[data-consent-open]');
  let opener: HTMLElement | null = null;

  /** Starts Google Analytics for "granted"; anything else stops it and deletes its cookies. */
  const apply = (choice: Choice | null): void => {
    if (choice === 'granted') {
      startAnalytics(win);
    } else {
      stopAnalytics(win);
      clearAnalyticsCookies(doc, win.location.hostname);
    }
  };
  const close = (): void => {
    if (banner) banner.hidden = true;
    opener?.focus();
    opener = null;
  };
  /** Takes up the answer as it is kept now. */
  const sync = (): void => {
    const choice = readChoice(storage, Date.now());
    apply(choice);
    if (!banner) return;
    if (choice === null) banner.hidden = false;
    else if (!opener) banner.hidden = true;
  };

  const answer = readChoice(storage, Date.now());
  apply(answer);
  win.addEventListener('storage', (event) => {
    if (event.key === CHOICE_KEY || event.key === null) sync();
  });
  win.addEventListener('pageshow', (event) => {
    if (event.persisted) sync();
  });
  if (!banner) return;

  for (const button of banner.querySelectorAll<HTMLButtonElement>('button[data-consent]')) {
    const choice: Choice = button.dataset['consent'] === 'granted' ? 'granted' : 'denied';
    button.addEventListener('click', () => {
      saveChoice(storage, choice, Date.now());
      apply(choice);
      close();
    });
  }
  banner.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && opener) close();
  });
  // keyboard focus that lands under the banner, or below it out of the window, is
  // scrolled clear of it, at once, as browsers scroll to focus: they scroll only
  // for what is out of the window, and would leave it at the foot, under the
  // banner. On a wide window the banner keeps to one corner, so focus beside it
  // stays where it is.
  doc.addEventListener('focusin', (event) => {
    const target = event.target;
    if (banner.hidden || !(target instanceof Element) || banner.contains(target) || !target.matches(':focus-visible')) return;
    const focused = target.getBoundingClientRect();
    const sheet = banner.getBoundingClientRect();
    const across = focused.left < sheet.right && focused.right > sheet.left;
    const covered = focused.bottom - sheet.top;
    if (across && covered > 0) win.scrollBy({ top: covered + 16, behavior: 'instant' });
  });
  if (settings) {
    settings.hidden = false;
    settings.addEventListener('click', () => {
      opener = settings;
      banner.hidden = false;
      banner.focus();
    });
  }
  if (answer === null) banner.hidden = false;
}
