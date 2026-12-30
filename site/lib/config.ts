/**
 * Where things are. The website is brickbench.app; the app runs at an address
 * of its own (app.brickbench.app unless BRICKBENCH_APP_URL says otherwise when
 * the site is built), as SolidCraft's site and app do.
 */

export const SITE_URL = 'https://brickbench.app';
export const DEFAULT_APP_URL = 'https://app.brickbench.app';

/**
 * What BrickBench is, said the same way at the top of every page people arrive
 * at, in every footer and in the structured data. Other projects share the
 * name (an AI benchmark, a map editor for LEGO video games), so search engines
 * and AI answers need one plain description to tell this one apart.
 */
export const DEFINITION = 'BrickBench is a free, open-source 3D brick builder';

/** The footer's sentence about BrickBench, which the structured data's Organization repeats. */
export const ABOUT = `${DEFINITION}: a workshop for brick models, in your browser and on your desktop, under the MIT licence.`;

export const REPO = 'xiujunma/brickbench';
export const REPO_URL = `https://github.com/${REPO}`;
/** The public name and profile of the person who maintains BrickBench, as GitHub shows them. */
export const MAINTAINER_NAME = 'Xiujun Ma';
export const MAINTAINER_URL = 'https://github.com/xiujunma';
/** BrickBench's own X profile, paired with the site wherever it appears. */
export const X_URL = 'https://x.com/brickbench_app';
export const ISSUES_URL = `${REPO_URL}/issues`;
export const NEW_ISSUE_URL = `${REPO_URL}/issues/new`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const LICENCE_URL = `${REPO_URL}/blob/main/LICENSE`;
export const PATTERNS_URL = `${REPO_URL}/blob/main/docs/part-patterns.md`;
/** Signing the installers with developer certificates, so systems open them without asking. */
export const SIGNING_ISSUE_URL = `${REPO_URL}/issues/13`;
/** Whether the released installers are signed (#13). Until they are, the download page says how to open them the first time. */
export const INSTALLERS_SIGNED = false;
/** Whether the app's host runs its accounts and gallery API (`server/`). app.brickbench.app serves the app's files only, so the privacy page leaves accounts out. */
export const APP_HAS_ACCOUNTS = false;
/**
 * The measurement ID of brickbench.app's Google Analytics web stream. The site's
 * script starts Google Analytics with it on brickbench.app only (client/analytics.ts),
 * and the privacy page names the cookies Google Analytics sets. The app doesn't use it.
 */
export const ANALYTICS_ID = 'G-CRGQH27GBZ';

/** A heading of the README on GitHub, such as `getting-started`. */
export function readme(anchor: string): string {
  return `${REPO_URL}#${anchor}`;
}

/** A page under docs/ on GitHub, such as `controls.md`. */
export function doc(file: string): string {
  return `${REPO_URL}/blob/main/docs/${file}`;
}

/** The app's address from the build's environment, without a trailing slash. */
export function appUrlFrom(env: Readonly<Record<string, string | undefined>>): string {
  const given = env['BRICKBENCH_APP_URL']?.trim();
  if (!given) return DEFAULT_APP_URL;
  const url = new URL(given);
  if (url.protocol !== 'https:' && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
    throw new Error(`BRICKBENCH_APP_URL must be an https address, not ${given}`);
  }
  return url.href.replace(/\/+$/, '');
}
