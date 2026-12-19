import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkUpdate } from './checkUpdate.ts';

describe('desktop release assets', () => {
  let folder: string;
  beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'brickbench-release-')); });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  const sha512 = createHash('sha512').update('installer').digest('base64');
  const win = 'BrickBench-Setup-1.2.3.exe';
  const linux = 'BrickBench-1.2.3-x86_64.AppImage';
  const feed = (url: string) => `version: 1.2.3\nfiles:\n  - url: ${url}\n    sha512: ${sha512}\n`;
  const write = (name: string, data: string) => Bun.write(join(folder, name), data);

  it('verifies both feeds and requires the NSIS blockmap', async () => {
    await write('latest-linux.yml', feed(linux));
    await write(linux, 'installer');
    await checkUpdate(folder, 'v1.2.3', 'linux');
    await write('latest.yml', feed(win));
    await write(win, 'installer');
    await expect(checkUpdate(folder, 'v1.2.3', 'win32')).rejects.toThrow('Missing blockmap');
    await write(win + '.blockmap', 'blockmap');
    await checkUpdate(folder, 'v1.2.3', 'win32');
    await write(win, 'different');
    await expect(checkUpdate(folder, 'v1.2.3', 'win32')).rejects.toThrow('SHA-512');
  });

  it('rejects a different tag, a missing or ambiguous entry, a renamed file and a malformed checksum', async () => {
    await write('latest-linux.yml', feed(linux));
    await expect(checkUpdate(folder, 'v1.2.3-beta', 'linux')).rejects.toThrow('stable version');
    await expect(checkUpdate(folder, 'v1.2.4', 'linux')).rejects.toThrow('does not describe');
    for (const invalid of ['', 'version: 1.2.3', 'version: 1.2.3\nfiles: [{}, {}]', feed('renamed.AppImage'), feed(linux).replace(sha512, 'bad')]) {
      await write('latest-linux.yml', invalid);
      await expect(checkUpdate(folder, 'v1.2.3', 'linux')).rejects.toThrow('does not describe');
    }
  });
});
