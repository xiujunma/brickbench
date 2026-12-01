import { describe, expect, it } from 'bun:test';
import { classifyAsset, downloadsFrom, longDate, lookUpRelease, megabytes } from './release';

const asset = (name: string, size = 400 * 1024 * 1024) => ({
  name,
  browser_download_url: `https://github.com/xiujunma/brickbench/releases/download/v0.2.0/${encodeURIComponent(name)}`,
  size,
});

const RELEASE = {
  tag_name: 'v0.2.0',
  html_url: 'https://github.com/xiujunma/brickbench/releases/tag/v0.2.0',
  published_at: '2026-12-03T10:00:00Z',
  draft: false,
  prerelease: false,
  assets: [
    asset('BrickBench-0.2.0.AppImage'),
    asset('BrickBench Setup 0.2.0.exe'),
    asset('BrickBench Setup 0.2.0.exe.blockmap', 1000),
    asset('BrickBench-0.2.0-arm64.dmg'),
    asset('BrickBench-0.2.0.dmg'),
    asset('latest-mac.yml', 500),
  ],
};

function response(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('classifyAsset', () => {
  it('tells installers by system and processor from their names', () => {
    expect(classifyAsset('BrickBench-0.2.0-arm64.dmg')).toEqual({ platform: 'mac', arch: 'arm64', label: 'Mac with Apple silicon' });
    expect(classifyAsset('BrickBench-0.2.0.dmg')).toEqual({ platform: 'mac', arch: 'x64', label: 'Mac with an Intel processor' });
    expect(classifyAsset('BrickBench-0.2.0-universal.dmg')?.arch).toBe('universal');
    expect(classifyAsset('BrickBench Setup 0.2.0.exe')).toEqual({ platform: 'windows', arch: 'x64', label: 'Windows, 64-bit' });
    expect(classifyAsset('BrickBench-Setup-0.2.0-arm64.exe')?.label).toBe('Windows on Arm');
    expect(classifyAsset('BrickBench-0.2.0.AppImage')).toEqual({ platform: 'linux', arch: 'x64', label: 'Linux, 64-bit (AppImage)' });
    expect(classifyAsset('BrickBench-0.2.0-aarch64.AppImage')?.arch).toBe('arm64');
  });

  it('passes over the rest of a release: blockmaps and update feeds', () => {
    expect(classifyAsset('BrickBench Setup 0.2.0.exe.blockmap')).toBeNull();
    expect(classifyAsset('latest-mac.yml')).toBeNull();
    expect(classifyAsset('source.zip')).toBeNull();
  });
});

describe('downloadsFrom', () => {
  it('lists a release’s installers, Macs first, with the version from its tag', () => {
    const downloads = downloadsFrom(RELEASE);
    expect(downloads?.version).toBe('0.2.0');
    expect(downloads?.published).toBe('2026-12-03T10:00:00Z');
    expect(downloads?.notesUrl).toBe(RELEASE.html_url);
    expect(downloads?.files.map((file) => file.name)).toEqual([
      'BrickBench-0.2.0-arm64.dmg',
      'BrickBench-0.2.0.dmg',
      'BrickBench Setup 0.2.0.exe',
      'BrickBench-0.2.0.AppImage',
    ]);
    expect(downloads?.files[2]?.url).toContain('BrickBench%20Setup%200.2.0.exe');
  });

  it('finds the checksums a release carries, and has none without them', () => {
    const withSums = { ...RELEASE, assets: [...RELEASE.assets, asset('SHA256SUMS.txt', 600)] };
    expect(downloadsFrom(withSums)?.checksumsUrl).toBe('https://github.com/xiujunma/brickbench/releases/download/v0.2.0/SHA256SUMS.txt');
    expect(downloadsFrom(withSums)?.files).toHaveLength(4);
    expect(downloadsFrom(RELEASE)?.checksumsUrl).toBeNull();
  });

  it('has none for drafts, pre-releases and releases without installers', () => {
    expect(downloadsFrom({ ...RELEASE, draft: true })).toBeNull();
    expect(downloadsFrom({ ...RELEASE, prerelease: true })).toBeNull();
    expect(downloadsFrom({ ...RELEASE, assets: [asset('notes.txt')] })).toBeNull();
  });

  it('refuses anything that is not a release', () => {
    expect(() => downloadsFrom({ message: 'Not Found' })).toThrow();
    expect(() => downloadsFrom({ ...RELEASE, assets: [{ name: 'x.dmg', browser_download_url: 'not a url', size: 1 }] })).toThrow();
  });
});

describe('lookUpRelease', () => {
  it('asks GitHub for the latest release, with the token when there is one', async () => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), headers: (init?.headers ?? {}) as Record<string, string> });
      return response(200, RELEASE);
    }) as typeof fetch;
    const lookup = await lookUpRelease('xiujunma/brickbench', fetchImpl, 'secret-token');
    expect(lookup.kind).toBe('release');
    expect(lookup.kind === 'release' && lookup.downloads.files).toHaveLength(4);
    expect(calls[0]?.url).toBe('https://api.github.com/repos/xiujunma/brickbench/releases/latest');
    expect(calls[0]?.headers['Authorization']).toBe('Bearer secret-token');
    expect(calls[0]?.headers['User-Agent']).toBe('brickbench-site-build');
  });

  it('says there is no release when GitHub has none, or none with installers', async () => {
    expect(await lookUpRelease('a/b', (async () => response(404, { message: 'Not Found' })) as unknown as typeof fetch)).toEqual({ kind: 'none' });
    expect(await lookUpRelease('a/b', (async () => response(200, { ...RELEASE, assets: [] })) as unknown as typeof fetch)).toEqual({ kind: 'none' });
  });

  it('says why when it can’t tell: a refusal, no network, or an answer that is not a release', async () => {
    const refused = await lookUpRelease('a/b', (async () => response(403, {})) as unknown as typeof fetch);
    expect(refused.kind === 'unavailable' && refused.reason).toContain('403');
    const offline = await lookUpRelease('a/b', (async () => {
      throw new Error('getaddrinfo ENOTFOUND api.github.com');
    }) as unknown as typeof fetch);
    expect(offline).toEqual({ kind: 'unavailable', reason: 'getaddrinfo ENOTFOUND api.github.com' });
    const garbled = await lookUpRelease('a/b', (async () => response(200, { hello: 'world' })) as unknown as typeof fetch);
    expect(garbled.kind).toBe('unavailable');
  });
});

describe('formatting', () => {
  it('gives sizes in megabytes and dates in words', () => {
    expect(megabytes(416 * 1024 * 1024 + 300_000)).toBe('416 MB');
    expect(megabytes(2_000 * 1024 * 1024)).toBe('2,000 MB');
    expect(longDate('2026-12-03T10:00:00Z')).toBe('3 December 2026');
  });
});
