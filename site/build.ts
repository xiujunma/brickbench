/**
 * Builds brickbench.app into dist-site/: `bun run site`.
 *
 * The download page lists the installers of the repository's latest GitHub
 * release, looked up while building (with GITHUB_TOKEN when it is set). With
 * --offline, or when GitHub can't be reached, it is built as before the first
 * release; in CI an unreachable GitHub fails the build instead, so a deploy
 * never drops the installers. BRICKBENCH_APP_URL points the site at the
 * browser app (https://app.brickbench.app unless set).
 */
import { relative, resolve } from 'node:path';
import { buildSite } from './lib/build';
import { appUrlFrom, REPO } from './lib/config';
import { lookUpRelease, type Downloads } from './lib/release';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const root = resolve(import.meta.dir, '..');
const outDir = resolve(root, outIndex >= 0 ? (args[outIndex + 1] ?? 'dist-site') : 'dist-site');

async function installers(): Promise<Downloads | null> {
  if (args.includes('--offline')) return null;
  const lookup = await lookUpRelease(REPO, fetch, process.env['GITHUB_TOKEN']);
  if (lookup.kind === 'release') return lookup.downloads;
  if (lookup.kind === 'none') return null;
  if (process.env['CI']) throw new Error(`Couldn't look up the latest release, so the download page would lose its installers: ${lookup.reason}`);
  console.warn(`Building as before the first release: couldn't look up the latest one (${lookup.reason})`);
  return null;
}

const downloads = await installers();
const files = await buildSite({ siteDir: import.meta.dir, outDir, nodeModules: resolve(root, 'node_modules'), appUrl: appUrlFrom(process.env), downloads });
const release = downloads ? `with BrickBench ${downloads.version}'s installers` : 'as before the first release';
console.log(`Built brickbench.app into ${relative(root, outDir)}/: ${files.length} files, ${release}.`);
