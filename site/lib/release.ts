/**
 * The desktop app's installers, from the repository's latest GitHub release.
 * The site is built with them when there is a release, and says how to get
 * BrickBench in the meantime when there is none.
 */
import { z } from 'zod';

export type Platform = 'mac' | 'windows' | 'linux';
export type Arch = 'arm64' | 'x64' | 'universal';

export interface DownloadFile {
  readonly platform: Platform;
  readonly arch: Arch;
  /** Which computer it is for, as a person would say it: "Mac with Apple silicon". */
  readonly label: string;
  readonly name: string;
  readonly url: string;
  readonly bytes: number;
}

export interface Downloads {
  /** "0.2.0", from a tag such as v0.2.0. */
  readonly version: string;
  /** When the release was published (ISO 8601), if GitHub says. */
  readonly published: string | null;
  readonly notesUrl: string;
  /** Installers, Macs first, then Windows, then Linux. */
  readonly files: readonly DownloadFile[];
  /** The release's SHA256SUMS.txt, to check a download against, if it has one. */
  readonly checksumsUrl: string | null;
}

export type ReleaseLookup =
  | { readonly kind: 'release'; readonly downloads: Downloads }
  | { readonly kind: 'none' }
  | { readonly kind: 'unavailable'; readonly reason: string };

const assetSchema = z.object({
  name: z.string().min(1),
  browser_download_url: z.url(),
  size: z.number().int().nonnegative(),
});

const releaseSchema = z.object({
  tag_name: z.string().min(1),
  html_url: z.url(),
  published_at: z.string().nullable(),
  draft: z.boolean().optional(),
  prerelease: z.boolean().optional(),
  assets: z.array(assetSchema),
});

const PLATFORM_ORDER: Readonly<Record<Platform, number>> = { mac: 0, windows: 1, linux: 2 };
const ARCH_ORDER: Readonly<Record<Arch, number>> = { universal: 0, arm64: 1, x64: 2 };

/** What an installer is for, from its name; null for anything else a release holds (blockmaps, update feeds). */
export function classifyAsset(name: string): Pick<DownloadFile, 'platform' | 'arch' | 'label'> | null {
  const lower = name.toLowerCase();
  const arm = /arm64|aarch64/.test(lower);
  if (lower.endsWith('.dmg')) {
    if (lower.includes('universal')) return { platform: 'mac', arch: 'universal', label: 'Mac, Apple silicon or Intel' };
    return arm ? { platform: 'mac', arch: 'arm64', label: 'Mac with Apple silicon' } : { platform: 'mac', arch: 'x64', label: 'Mac with an Intel processor' };
  }
  if (lower.endsWith('.exe')) return arm ? { platform: 'windows', arch: 'arm64', label: 'Windows on Arm' } : { platform: 'windows', arch: 'x64', label: 'Windows, 64-bit' };
  if (lower.endsWith('.appimage')) return arm ? { platform: 'linux', arch: 'arm64', label: 'Linux on Arm (AppImage)' } : { platform: 'linux', arch: 'x64', label: 'Linux, 64-bit (AppImage)' };
  return null;
}

/** The installers in a release as GitHub's API describes it; null when it holds none. Throws on anything that isn't a release. */
export function downloadsFrom(json: unknown): Downloads | null {
  const release = releaseSchema.parse(json);
  if (release.draft === true || release.prerelease === true) return null;
  const files = release.assets
    .flatMap((asset): DownloadFile[] => {
      const kind = classifyAsset(asset.name);
      return kind ? [{ ...kind, name: asset.name, url: asset.browser_download_url, bytes: asset.size }] : [];
    })
    .sort((a, b) => PLATFORM_ORDER[a.platform] - PLATFORM_ORDER[b.platform] || ARCH_ORDER[a.arch] - ARCH_ORDER[b.arch]);
  if (files.length === 0) return null;
  const checksums = release.assets.find((asset) => asset.name.toLowerCase() === 'sha256sums.txt');
  return { version: release.tag_name.replace(/^v/, ''), published: release.published_at, notesUrl: release.html_url, files, checksumsUrl: checksums?.browser_download_url ?? null };
}

/** Asks GitHub for the repository's latest release (which is never a draft or a pre-release). */
export async function lookUpRelease(repo: string, fetchImpl: typeof fetch = fetch, token?: string): Promise<ReleaseLookup> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'brickbench-site-build' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  try {
    const response = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, { headers });
    if (response.status === 404) return { kind: 'none' };
    if (!response.ok) return { kind: 'unavailable', reason: `GitHub answered ${response.status} ${response.statusText}`.trim() };
    const downloads = downloadsFrom(await response.json());
    return downloads ? { kind: 'release', downloads } : { kind: 'none' };
  } catch (error) {
    return { kind: 'unavailable', reason: error instanceof Error ? error.message : String(error) };
  }
}

/** 437_000_000 → "417 MB" (in MiB, as the systems people download to count). */
export function megabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024)).toLocaleString('en-GB')} MB`;
}

/** "2026-12-03T10:00:00Z" → "3 December 2026". */
export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
