/** Writes brickbench.app: its pages, stylesheet, script, fonts, media and the files hosts, crawlers and AI tools read. */
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { PAGES } from '../pages';
import { Assets, linkStylesheet } from './assets';
import type { SiteContext } from './components';
import { DEFINITION, readme, REPO_URL, SITE_URL } from './config';
import { FACTS, thousands } from './facts';
import { documentFor, type Page } from './layout';
import type { Downloads } from './release';

export interface BuildOptions {
  /** The site/ folder. */
  readonly siteDir: string;
  /** Where the site goes; emptied first. */
  readonly outDir: string;
  /** node_modules, for the fonts. */
  readonly nodeModules: string;
  readonly appUrl: string;
  readonly downloads: Downloads | null;
  /** The pages to write: all of them unless a test says otherwise. */
  readonly pages?: readonly Page[];
}

export const FONT_FILES = {
  'fonts/bricolage-grotesque.woff2': '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2',
  'fonts/ibm-plex-mono-400.woff2': '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2',
} as const;

export function sitemap(pages: readonly Page[]): string {
  const urls = pages.filter((page) => !page.hidden).map((page) => `  <url><loc>${SITE_URL}${page.path}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export function robots(): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;
}

/**
 * llms.txt (llmstxt.org): what BrickBench is, and the site's pages with their
 * titles and descriptions, for AI tools that read a site's summary rather than
 * its pages. The pages in the menu come first; the rest are optional.
 */
export function llmsTxt(pages: readonly Page[], appUrl: string): string {
  const listed = pages.filter((page) => !page.hidden);
  const main = listed.filter((page) => page.path === '/' || page.nav !== undefined);
  const optional = listed.filter((page) => !main.includes(page));
  const entry = (page: Page): string => `- [${page.title}](${SITE_URL}${page.path}): ${page.description}`;
  const site = new URL(SITE_URL).host;
  return [
    '# BrickBench',
    '',
    `> ${DEFINITION}: build from over ${thousands(FACTS.allParts)} parts in your browser or on your desktop, then make building instructions, time-lapse videos and LDraw files. This BrickBench is the brick builder at ${site}; other projects share the name.`,
    '',
    `The browser app, at ${appUrl}, needs nothing installed and no account. The desktop app, for macOS, Windows and Linux, has the parts library inside and runs its own MCP server, through which Claude Code and other AI agents build in the model you have open.`,
    '',
    '## Pages',
    '',
    ...main.map(entry),
    '',
    '## Use it',
    '',
    `- [Build in your browser](${appUrl}): the app itself, with nothing to install`,
    `- [Agent set-up in detail](${readme('building-with-an-ai-agent')}): every agent and setting, in the README`,
    `- [Source on GitHub](${REPO_URL}): the code, under the MIT licence`,
    '',
    '## Optional',
    '',
    ...optional.map(entry),
    '',
  ].join('\n');
}

async function bundleScript(entry: string): Promise<string> {
  const result = await Bun.build({ entrypoints: [entry], target: 'browser', format: 'esm', minify: true });
  const output = result.outputs[0];
  if (!result.success || !output) throw new Error(`The site's script did not build: ${result.logs.map(String).join('\n')}`);
  return output.text();
}

async function filesUnder(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .sort();
}

/** Builds the site and returns the files written, relative to the output folder. */
export async function buildSite(options: BuildOptions): Promise<readonly string[]> {
  const { siteDir, outDir } = options;
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const assets = new Assets(outDir);
  for (const [key, file] of Object.entries(FONT_FILES)) await assets.add(key, await readFile(join(options.nodeModules, file)));
  for (const name of (await readdir(join(siteDir, 'media'))).sort()) {
    if (!name.startsWith('.')) await assets.add(`media/${name}`, await readFile(join(siteDir, 'media', name)));
  }
  const stylesheet = await assets.add('site.css', linkStylesheet(await readFile(join(siteDir, 'styles', 'site.css'), 'utf8'), assets));
  const script = await assets.add('site.js', await bundleScript(join(siteDir, 'client', 'site.ts')));

  // the files served at the root as they are: headers, icons, the picture shown when a page is shared
  await cp(join(siteDir, 'static'), outDir, { recursive: true });

  const context: SiteContext = { asset: (key) => assets.url(key), appUrl: options.appUrl, downloads: options.downloads };
  const pages = options.pages ?? PAGES;
  for (const page of pages) {
    const file = join(outDir, page.file);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, documentFor(page, context, { stylesheet, script }));
  }
  await writeFile(join(outDir, 'sitemap.xml'), sitemap(pages));
  await writeFile(join(outDir, 'robots.txt'), robots());
  await writeFile(join(outDir, 'llms.txt'), llmsTxt(pages, options.appUrl));
  return filesUnder(outDir);
}
