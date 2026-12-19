/** Check the assets collected from the three builders before publishing a GitHub release. */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import { installerHash, installerName, type UpdateTarget } from '../electron/updateAssets.ts';

export async function checkUpdate(folder: string, tag: string, target: UpdateTarget): Promise<void> {
  const version = tag.slice(1);
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error(`Expected a stable version tag, got ${tag}`);
  const feed = target === 'win32' ? 'latest.yml' : 'latest-linux.yml';
  const name = installerName(target, version);
  const info = Bun.YAML.parse(await Bun.file(join(folder, feed)).text());
  const expected = installerHash(target, version, info);
  if (!expected) throw new Error(`${feed} does not describe ${name} for ${tag}`);

  const hash = createHash('sha512');
  for await (const chunk of createReadStream(join(folder, name))) hash.update(chunk);
  if (hash.digest('base64') !== expected) throw new Error(`The SHA-512 in ${feed} does not match ${name}`);
  if (target === 'win32' && !Bun.file(join(folder, name + '.blockmap')).size) throw new Error(`Missing blockmap for ${name}`);
}

if (import.meta.main) {
  for (const target of ['win32', 'linux'] as const) await checkUpdate('release', process.argv[2] ?? '', target);
}
