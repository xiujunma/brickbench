import { describe, expect, it } from 'bun:test';
import { checkForUpdate, isNewer, LATEST_RELEASE_API, releaseFrom, versionParts } from './updateCheck';

/** GitHub's answer about a release, with anything given changed. */
function answer(changes: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tag_name: 'v0.2.0',
    html_url: 'https://github.com/xiujunma/brickbench/releases/tag/v0.2.0',
    draft: false,
    prerelease: false,
    ...changes,
  };
}

describe('versionParts and isNewer', () => {
  it('reads a version with or without its v, and with a pre-release suffix', () => {
    expect(versionParts('0.1.0')).toEqual([0, 1, 0]);
    expect(versionParts('v1.2.3')).toEqual([1, 2, 3]);
    expect(versionParts('v1.2.3-beta.1')).toEqual([1, 2, 3]);
    expect(versionParts(' 0.10.2 ')).toEqual([0, 10, 2]);
    expect(versionParts('0.1')).toBeNull();
    expect(versionParts('latest')).toBeNull();
    expect(versionParts('v1.2.3beta')).toBeNull();
  });

  it('compares each part as a number, not as text', () => {
    expect(isNewer('v0.2.0', '0.1.0')).toBe(true);
    expect(isNewer('0.1.0', '0.1.0')).toBe(false);
    expect(isNewer('0.1.0', '0.2.0')).toBe(false);
    expect(isNewer('1.10.0', '1.9.9')).toBe(true);
    // a pre-release is not newer than the release it leads to
    expect(isNewer('0.2.0-beta.1', '0.2.0')).toBe(false);
  });

  it('never treats a version it cannot read as newer', () => {
    expect(isNewer('latest', '0.1.0')).toBe(false);
    expect(isNewer('v0.2.0', 'the first one')).toBe(false);
  });
});

describe('releaseFrom', () => {
  it('reads a release, without the tag’s v', () => {
    expect(releaseFrom(answer())).toEqual({ version: '0.2.0', url: 'https://github.com/xiujunma/brickbench/releases/tag/v0.2.0' });
  });

  it('refuses drafts, pre-releases and anything not a BrickBench release page', () => {
    expect(releaseFrom(answer({ draft: true }))).toBeNull();
    expect(releaseFrom(answer({ prerelease: true }))).toBeNull();
    expect(releaseFrom(answer({ html_url: 'https://example.com/brickbench/releases/tag/v0.2.0' }))).toBeNull();
    expect(releaseFrom(answer({ html_url: 'https://github.com/xiujunma/brickbench/issues' }))).toBeNull();
    expect(releaseFrom(answer({ tag_name: 'the big one' }))).toBeNull();
    expect(releaseFrom(answer({ tag_name: 2 }))).toBeNull();
    expect(releaseFrom(answer({ html_url: null }))).toBeNull();
    expect(releaseFrom(null)).toBeNull();
    expect(releaseFrom('a release')).toBeNull();
  });
});

describe('checkForUpdate', () => {
  function fetchAnswering(get: () => Response | Promise<Response>) {
    const calls: { url: string; init: RequestInit }[] = [];
    return {
      calls,
      fetch: async (url: string, init: RequestInit): Promise<Response> => {
        calls.push({ url, init });
        return get();
      },
    };
  }

  const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('offers a newer release, asking GitHub as the app should', async () => {
    const answers = fetchAnswering(() => json(answer()));
    expect(await checkForUpdate({ current: '0.1.0', fetch: answers.fetch })).toEqual({
      kind: 'available',
      release: { version: '0.2.0', url: 'https://github.com/xiujunma/brickbench/releases/tag/v0.2.0' },
    });
    const [call] = answers.calls;
    expect(call?.url).toBe(LATEST_RELEASE_API);
    expect(call?.init).toMatchObject({ headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'BrickBench/0.1.0' } });
  });

  it('says there is nothing new when the release is the version running, or older', async () => {
    for (const tag of ['v0.1.0', 'v0.0.9']) {
      const answers = fetchAnswering(() => json(answer({ tag_name: tag })));
      expect(await checkForUpdate({ current: '0.1.0', fetch: answers.fetch })).toEqual({ kind: 'current' });
    }
  });

  it('says the check failed, not that the app is current, when GitHub cannot be asked', async () => {
    const failed: (() => Response | Promise<Response>)[] = [
      () => json({ message: 'Not Found' }, 404),
      () => json({ message: 'API rate limit exceeded' }, 403),
      () => new Response('not json', { status: 200 }),
      () => json({ message: 'unexpected answer' }),
      () => {
        throw new Error('offline');
      },
    ];
    for (const get of failed) {
      const answers = fetchAnswering(get);
      expect(await checkForUpdate({ current: '0.1.0', fetch: answers.fetch })).toEqual({ kind: 'failed' });
    }
  });
});
