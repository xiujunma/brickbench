import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Assets, linkStylesheet } from './assets';

let dir = '';

afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = '';
});

describe('Assets', () => {
  it('names each file after its contents, so a changed file gets a new address', async () => {
    dir = await mkdtemp(join(tmpdir(), 'brickbench-assets-'));
    const assets = new Assets(dir);
    const first = await assets.add('media/picture.webp', new Uint8Array([1, 2, 3]));
    expect(first).toMatch(/^\/assets\/picture\.[0-9a-f]{10}\.webp$/);
    expect(await readFile(join(dir, first))).toEqual(Buffer.from([1, 2, 3]));
    expect(assets.url('media/picture.webp')).toBe(first);

    const same = await new Assets(dir).add('media/picture.webp', new Uint8Array([1, 2, 3]));
    const changed = await new Assets(dir).add('media/picture.webp', new Uint8Array([1, 2, 4]));
    expect(same).toBe(first);
    expect(changed).not.toBe(first);
    expect(await assets.add('site.css', 'body{}')).toMatch(/^\/assets\/site\.[0-9a-f]{10}\.css$/);
  });

  it('refuses a key that was never added', () => {
    expect(() => new Assets('/nowhere').url('media/missing.webp')).toThrow('media/missing.webp');
  });
});

describe('linkStylesheet', () => {
  it('points asset: references at the files’ addresses and leaves other URLs alone', () => {
    const css = '@font-face{src:url("asset:fonts/a.woff2")} .x{background:url("data:image/svg+xml,%3Csvg%3E")}';
    const linked = linkStylesheet(css, { url: (key) => `/assets/${key.replace('fonts/', '')}` });
    expect(linked).toBe('@font-face{src:url("/assets/a.woff2")} .x{background:url("data:image/svg+xml,%3Csvg%3E")}');
  });
});
