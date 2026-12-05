/**
 * Whether a newer BrickBench has been released: the desktop app asks GitHub
 * for the project's latest release, says so when it is newer, and sends
 * people to its page to download. Nothing here imports Electron, so the
 * rules are plain to test.
 */

/** A BrickBench release: the version it is, and the page that downloads it. */
export interface Release {
  /** "0.2.0": the tag without its leading v. */
  readonly version: string;
  /** The release's page on GitHub, which lists its installers. */
  readonly url: string;
}

/** GitHub's answer about the newest release (never a draft or a pre-release). */
export const LATEST_RELEASE_API = 'https://api.github.com/repos/xiujunma/brickbench/releases/latest';

/** Only the project's own release pages are opened, whatever an answer says. */
const RELEASE_PAGE = /^https:\/\/github\.com\/xiujunma\/brickbench\/releases\//;

/** How long to wait for GitHub: a slow network shouldn't leave the check hanging. */
const TIMEOUT_MS = 10_000;

/** What asking GitHub found. "failed" is not "current": the app couldn't ask. */
export type UpdateCheck =
  | { readonly kind: 'available'; readonly release: Release }
  | { readonly kind: 'current' }
  | { readonly kind: 'failed' };

/** "1.2.3" or "v1.2.3", with an optional -pre-release or +build suffix, as [1, 2, 3]; null for anything else. */
export function versionParts(version: string): readonly [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/.exec(version.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Whether `latest` is a later version than `current`; a version that doesn't parse is never later. */
export function isNewer(latest: string, current: string): boolean {
  const a = versionParts(latest);
  const b = versionParts(current);
  if (!a || !b) return false;
  return a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2];
}

/** The release GitHub's answer describes; null when it isn't a BrickBench release, or is a draft or pre-release. */
export function releaseFrom(json: unknown): Release | null {
  if (typeof json !== 'object' || json === null) return null;
  const answer = json as Record<string, unknown>;
  if (answer['draft'] === true || answer['prerelease'] === true) return null;
  const tag = answer['tag_name'];
  const url = answer['html_url'];
  if (typeof tag !== 'string' || typeof url !== 'string') return null;
  if (!versionParts(tag) || !RELEASE_PAGE.test(url)) return null;
  return { version: tag.replace(/^v/, ''), url };
}

/** Asks GitHub for the newest release and says what it means for the version running. */
export async function checkForUpdate(options: {
  /** The version running, as app.getVersion() says it: "0.1.0". */
  readonly current: string;
  /** Gets a URL, as Electron's net.fetch does with the system's proxy settings. */
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>;
}): Promise<UpdateCheck> {
  let response: Response;
  try {
    response = await options.fetch(LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': `BrickBench/${options.current}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { kind: 'failed' };
  }
  if (!response.ok) return { kind: 'failed' };
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return { kind: 'failed' };
  }
  const release = releaseFrom(json);
  if (!release) return { kind: 'failed' };
  return isNewer(release.version, options.current) ? { kind: 'available', release } : { kind: 'current' };
}
