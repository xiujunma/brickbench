import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseHeaders } from '../../scripts/siteHeaders';
import { partNumbersOf } from '../../src/core/inventory/match';
import { toLDraw } from '../../src/core/io/ldraw';
import { importLDraw } from '../../src/core/io/ldrawImport/importLDraw';
import { parseDocument, serializeDocument } from '../../src/core/io/modelFile';
import { createIdFactory } from '../../src/core/model/ids';
import { getPart, PARTS } from '../../src/core/parts/catalog';
import { PAGES } from '../pages';
import { WINDOWS_JSON_PATHS } from '../pages/agents';
import { checksumCommand } from '../pages/download';
import { PRIVACY_CHANGED } from '../pages/privacy';
import { AGENT_DESTINATIONS } from '../pages/shared';
import { buildSite, llmsTxt, robots, sitemap } from './build';
import { ABOUT, ANALYTICS_ID, APP_HAS_ACCOUNTS, DEFAULT_APP_URL, DEFINITION, INSTALLERS_SIGNED, MAINTAINER_NAME, MAINTAINER_URL, RELEASES_URL, REPO_URL, SITE_URL, X_URL } from './config';
import { downloadsFrom, longDate, type Downloads } from './release';

const SITE_DIR = resolve(import.meta.dir, '..');
const NODE_MODULES = resolve(SITE_DIR, '..', 'node_modules');

const RELEASE: Downloads = downloadsFrom({
  tag_name: 'v0.2.0',
  html_url: 'https://github.com/xiujunma/brickbench/releases/tag/v0.2.0',
  published_at: '2026-12-03T10:00:00Z',
  assets: [
    { name: 'BrickBench-0.2.0-arm64.dmg', browser_download_url: 'https://github.com/x/y/releases/download/v0.2.0/mac-arm.dmg', size: 436_000_000 },
    { name: 'BrickBench-0.2.0.dmg', browser_download_url: 'https://github.com/x/y/releases/download/v0.2.0/mac-intel.dmg', size: 440_000_000 },
    { name: 'BrickBench Setup 0.2.0.exe', browser_download_url: 'https://github.com/x/y/releases/download/v0.2.0/setup.exe', size: 390_000_000 },
    { name: 'SHA256SUMS.txt', browser_download_url: 'https://github.com/x/y/releases/download/v0.2.0/SHA256SUMS.txt', size: 400 },
  ],
})!;

interface Parsed {
  readonly ids: Set<string>;
  readonly links: string[];
  readonly h1s: number;
  readonly styles: number;
  readonly scripts: { type: string | null; src: string | null }[];
  readonly title: string;
  readonly meta: Map<string, string>;
  readonly canonical: string | null;
  readonly lang: string | null;
}

/** Reads what the tests check out of a page, with Bun's HTMLRewriter. */
async function parse(markup: string): Promise<Parsed> {
  const ids = new Set<string>();
  const links: string[] = [];
  const scripts: { type: string | null; src: string | null }[] = [];
  const meta = new Map<string, string>();
  let h1s = 0;
  let styles = 0;
  let title = '';
  let canonical: string | null = null;
  let lang: string | null = null;
  await new HTMLRewriter()
    .on('html', { element: (el) => void (lang = el.getAttribute('lang')) })
    .on('[id]', { element: (el) => void ids.add(el.getAttribute('id') ?? '') })
    .on('[href]', { element: (el) => void links.push(el.getAttribute('href') ?? '') })
    .on('[src]', { element: (el) => void links.push(el.getAttribute('src') ?? '') })
    .on('[srcset]', {
      element: (el) => void links.push(...(el.getAttribute('srcset') ?? '').split(',').map((entry) => entry.trim().split(' ')[0] ?? '')),
    })
    .on('[poster]', { element: (el) => void links.push(el.getAttribute('poster') ?? '') })
    .on('h1', { element: () => void (h1s += 1) })
    .on('[style]', { element: () => void (styles += 1) })
    .on('script', { element: (el) => void scripts.push({ type: el.getAttribute('type'), src: el.getAttribute('src') }) })
    .on('head > title', { text: (chunk) => void (title += chunk.text) })
    .on('meta[name], meta[property]', {
      element: (el) => void meta.set(el.getAttribute('name') ?? el.getAttribute('property') ?? '', el.getAttribute('content') ?? ''),
    })
    .on('link[rel="canonical"]', { element: (el) => void (canonical = el.getAttribute('href')) })
    .transform(new Response(markup))
    .text();
  return { ids, links, h1s, styles, scripts, title, meta, canonical, lang };
}

/** A Content-Security-Policy's directives, each with its sources in order. */
function directives(policy: string): Map<string, string[]> {
  const parts = policy.split(';').map((part) => part.trim().split(/\s+/));
  return new Map(parts.filter(([name]) => name).map(([name = '', ...sources]) => [name, sources]));
}

/** The file a site path is served from, as Cloudflare Pages finds it. */
function fileFor(out: string, path: string): string {
  return join(out, path.endsWith('/') ? `${path}index.html` : path);
}

let before = '';
let after = '';
let beforeFiles: readonly string[] = [];

beforeAll(async () => {
  before = await mkdtemp(join(tmpdir(), 'brickbench-site-'));
  after = await mkdtemp(join(tmpdir(), 'brickbench-site-release-'));
  beforeFiles = await buildSite({ siteDir: SITE_DIR, outDir: before, nodeModules: NODE_MODULES, appUrl: DEFAULT_APP_URL, downloads: null });
  await buildSite({ siteDir: SITE_DIR, outDir: after, nodeModules: NODE_MODULES, appUrl: 'https://brickbench.app/app', downloads: RELEASE });
});

afterAll(async () => {
  await rm(before, { recursive: true, force: true });
  await rm(after, { recursive: true, force: true });
});

describe('the built site', () => {
  it('has every page, and the files hosts, browsers and crawlers ask for', () => {
    for (const file of ['index.html', 'features/index.html', 'open-files/index.html', 'agents/index.html', 'download/index.html', 'privacy/index.html', '404.html']) {
      expect(beforeFiles).toContain(file);
    }
    for (const file of ['_headers', 'robots.txt', 'sitemap.xml', 'llms.txt', 'favicon.svg', 'apple-touch-icon.png', 'og.jpg']) expect(beforeFiles).toContain(file);
    expect(beforeFiles.filter((file) => file.startsWith('assets/'))).toContainEqual(expect.stringMatching(/^assets\/site\.[0-9a-f]{10}\.css$/));
  });

  it('gives every page a language, a title, a description, one main heading and its own address', async () => {
    for (const page of PAGES) {
      const parsed = await parse(await readFile(join(before, page.file), 'utf8'));
      expect(parsed.lang).toBe('en-GB');
      expect(parsed.title).toBe(page.title);
      expect(parsed.meta.get('description')).toBe(page.description);
      expect(parsed.meta.get('og:image')).toBe(`${SITE_URL}/og.jpg`);
      expect(parsed.meta.get('og:image:width')).toBe('1200');
      expect(parsed.meta.get('og:image:height')).toBe('630');
      expect(parsed.meta.get('og:url')).toBe(`${SITE_URL}${page.path}`);
      expect(parsed.meta.get('twitter:card')).toBe('summary_large_image');
      expect(parsed.meta.get('og:title')).toBe(page.title);
      expect(parsed.meta.get('twitter:title')).toBe(page.title);
      expect(parsed.meta.get('twitter:description')).toBe(page.description);
      expect(parsed.meta.get('twitter:image')).toBe(`${SITE_URL}/og.jpg`);
      expect(parsed.meta.get('twitter:image:alt')).toBe(parsed.meta.get('og:image:alt'));
      expect(parsed.meta.get('og:locale')).toBe('en_GB');
      expect(parsed.h1s).toBe(1);
      if (page.hidden) {
        expect(parsed.meta.get('robots')).toBe('noindex');
        expect(parsed.canonical).toBeNull();
      } else {
        expect(parsed.canonical).toBe(`${SITE_URL}${page.path}`);
      }
    }
  });

  it('says what BrickBench is in the opening of every page people arrive at, before and after the first release', async () => {
    // the privacy page opens with what it is for: what is kept, and where models go
    for (const page of PAGES.filter((page) => !page.hidden && page.path !== '/privacy/')) {
      for (const out of [before, after]) {
        const markup = await readFile(join(out, page.file), 'utf8');
        expect(/<p class="lede">(.*?)<\/p>/s.exec(markup)?.[1], page.path).toStartWith(DEFINITION);
      }
    }
  });

  it('links only to pages, sections and files it has', async () => {
    for (const out of [before, after]) {
      for (const page of PAGES) {
        const parsed = await parse(await readFile(join(out, page.file), 'utf8'));
        for (const link of parsed.links) {
          if (/^(https?:|mailto:)/.test(link)) continue;
          const [path = '', fragment] = link.split('#');
          const target = path === '' ? join(out, page.file) : fileFor(out, path);
          expect(existsSync(target), `${page.path} links to ${link}`).toBe(true);
          if (fragment && target.endsWith('.html')) {
            const targetIds = path === '' ? parsed.ids : (await parse(await readFile(target, 'utf8'))).ids;
            expect(targetIds.has(fragment), `${page.path} links to #${fragment}`).toBe(true);
          }
        }
      }
    }
  });

  it('lists every section of a page, in order, in the menu of sections it has', async () => {
    for (const page of PAGES) {
      const menu: string[] = [];
      const sections: string[] = [];
      await new HTMLRewriter()
        .on('.section-nav a[href]', { element: (el) => void menu.push(el.getAttribute('href') ?? '') })
        .on('section.feature[id]', { element: (el) => void sections.push(`#${el.getAttribute('id') ?? ''}`) })
        .transform(new Response(await readFile(join(before, page.file), 'utf8')))
        .text();
      if (menu.length > 0) expect(menu, page.path).toEqual(sections);
    }
  });

  it('keeps to its security policy: no inline styles, and no scripts but its own file and data for search engines', async () => {
    for (const page of PAGES) {
      const parsed = await parse(await readFile(join(before, page.file), 'utf8'));
      expect(parsed.styles).toBe(0);
      for (const script of parsed.scripts) {
        expect(script.src?.startsWith('/assets/site.') || script.type === 'application/ld+json').toBe(true);
      }
    }
    const headers = parseHeaders(await readFile(join(before, '_headers'), 'utf8'));
    expect(headers.get('/*')?.['Content-Security-Policy']).toContain("default-src 'self'");
    expect(headers.get('/assets/*')?.['Cache-Control']).toContain('immutable');
  });

  it('lets in Google Analytics, from the addresses Google lists for a site without ads, and nothing else from elsewhere', async () => {
    const headers = parseHeaders(await readFile(join(before, '_headers'), 'utf8'));
    const policy = directives(headers.get('/*')?.['Content-Security-Policy'] ?? '');
    // the whole policy, so that a directive added or loosened anywhere fails here
    expect(Object.fromEntries(policy)).toEqual({
      'default-src': ["'self'"],
      'script-src': ["'self'", 'https://www.googletagmanager.com'],
      'style-src': ["'self'"],
      'img-src': ["'self'", 'data:', 'https://www.googletagmanager.com', 'https://*.google-analytics.com'],
      'font-src': ["'self'"],
      'media-src': ["'self'"],
      'connect-src': ["'self'", 'https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.google.com'],
      'object-src': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'none'"],
      'frame-ancestors': ["'none'"],
    });
  });

  it('has the cookie banner on every page, in a template after the footer that the script places, with both answers alike', async () => {
    for (const page of PAGES) {
      const markup = await readFile(join(before, page.file), 'utf8');
      // a template's words are not the page's, and they come last: whatever reads the page without its script
      // (a search engine's summary, an AI tool) starts with the page's own words, not the banner's
      const start = markup.indexOf('<template id="consent-template">');
      expect(start, page.path).toBeGreaterThan(markup.indexOf('</footer>'));
      expect(markup.slice(markup.indexOf('<body>'), markup.indexOf('<main id="main">')), page.path).not.toContain('Google Analytics');
      const banner = markup.slice(start, markup.indexOf('</template>', start));
      // data-nosnippet: search engines that run the script see the banner first, and must not quote it
      expect(banner).toContain('<section class="consent" id="consent" aria-labelledby="consent-title" tabindex="-1" data-nosnippet hidden>');
      expect(banner).toContain('<h2 id="consent-title">Cookies on brickbench.app</h2>');
      // rejecting looks and works as accepting does; on a phone each shows its first word, which starts its name,
      // and hides the rest
      const answers = [...banner.matchAll(/<button type="button" class="([^"]+)" data-consent="(granted|denied)">(.*?)<\/button>/g)];
      expect(answers.map(([, , choice, label]) => [choice, label])).toEqual([
        ['granted', '<span>Accept<span class="consent-long"> analytics cookies</span></span>'],
        ['denied', '<span>Reject<span class="consent-long"> analytics cookies</span></span>'],
      ]);
      expect(new Set(answers.map(([, className]) => className)).size).toBe(1);
      expect(markup).toContain('data-consent-open hidden>Cookie settings</button>');
    }
  });

  it('says in every footer how to run BrickBench from its source, whose trademarks it names, and where the library parts come from', async () => {
    for (const page of PAGES) {
      const markup = await readFile(join(before, page.file), 'utf8');
      expect(markup, page.path).toContain(`<a href="${REPO_URL}#getting-started">Run it from source</a>`);
      expect(markup, page.path).toContain(`<a href="${X_URL}">Follow on X</a>`);
      const legal = /<p class="footer-legal">(.*?)<\/p>/s.exec(markup)?.[1] ?? '';
      expect(legal, page.path).toContain('<a href="https://www.ldraw.org">LDraw</a> Parts Library');
      expect(legal).toContain('<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> (older parts <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>)');
      expect(legal).toContain('Other names are trademarks of their owners.');
      // the wordmark's second half is coloured, not stressed
      expect(markup).not.toContain('<em>Bench</em>');
      expect(markup.match(/Brick<span class="wordmark-bench">Bench<\/span>/g)).toHaveLength(2);
    }
  });

  it('starts Google Analytics from its own script, with brickbench.app’s measurement ID', async () => {
    const script = await readFile(join(before, beforeFiles.find((file) => /^assets\/site\..+\.js$/.test(file)) ?? ''), 'utf8');
    expect(script).toContain('https://www.googletagmanager.com/gtag/js');
    expect(script).toContain(ANALYTICS_ID);
  });

  it('names a favicon.ico for search engines, and lets browsers keep the icons and the share picture for a day', async () => {
    for (const page of PAGES) {
      const markup = await readFile(join(before, page.file), 'utf8');
      expect(markup, page.path).toContain('<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">');
    }
    const headers = parseHeaders(await readFile(join(before, '_headers'), 'utf8'));
    for (const path of ['/og.jpg', '/favicon.svg', '/favicon.ico', '/apple-touch-icon.png']) {
      expect(beforeFiles).toContain(path.slice(1));
      expect(headers.get(path)?.['Cache-Control'], path).toBe('public, max-age=86400');
    }
  });

  it('offers phones the screenshots at the size they show them', async () => {
    const home = await readFile(join(before, 'index.html'), 'utf8');
    expect(home).toMatch(/srcset="\/assets\/editor-720\.[0-9a-f]{10}\.webp 720w, /);
    expect(home).toMatch(/srcset="\/assets\/agent-panel-720\.[0-9a-f]{10}\.webp 720w, /);
    // on a phone a screenshot spans the page less its margins, not the whole window
    expect(home).toContain('sizes="(min-width: 960px) 52vw, calc(100vw - 32px)"');
  });

  it('points its stylesheet at the fonts it ships', async () => {
    const css = await readFile(join(before, beforeFiles.find((file) => /^assets\/site\..+\.css$/.test(file)) ?? ''), 'utf8');
    expect(css).not.toContain('asset:');
    for (const [, url] of css.matchAll(/url\("(\/assets\/[^"]+)"\)/g)) expect(existsSync(join(before, url ?? ''))).toBe(true);
  });

  it('tells search engines what BrickBench is, on the home page: the app, the website and its publisher', async () => {
    for (const [out, released] of [[before, false], [after, true]] as const) {
      const home = await readFile(join(out, 'index.html'), 'utf8');
      const data = JSON.parse(/<script type="application\/ld\+json">(.+?)<\/script>/s.exec(home)?.[1] ?? '{}') as { '@context'?: string; '@graph'?: Record<string, unknown>[] };
      expect(data['@context']).toBe('https://schema.org');
      const nodes = data['@graph'] ?? [];
      expect(home.match(/<script type="application\/ld\+json">/g)).toHaveLength(1);
      const byId = new Map(nodes.map((node): [unknown, Record<string, unknown>] => [node['@id'], node]));
      const software = byId.get(`${SITE_URL}/#software`) ?? {};
      const website = byId.get(`${SITE_URL}/#website`) ?? {};
      const organization = byId.get(`${SITE_URL}/#organization`) ?? {};
      expect(software['@type']).toEqual(['SoftwareApplication', 'WebApplication']);
      expect(website['@type']).toBe('WebSite');
      expect(organization['@type']).toBe('Organization');
      expect(software['installUrl']).toBe(out === before ? DEFAULT_APP_URL : 'https://brickbench.app/app');
      expect(software['offers']).toEqual({
        '@type': 'Offer',
        price: 0,
        url: `${SITE_URL}/download/`,
        availability: 'https://schema.org/InStock',
      });
      expect(software['offers']).not.toHaveProperty('priceCurrency');
      expect(software['license']).toBe('https://opensource.org/license/MIT');
      expect(String(software['description'])).toStartWith(DEFINITION);
      expect(software['disambiguatingDescription']).toBe('The free 3D brick builder at brickbench.app, for the browser and the desktop.');
      expect(software['browserRequirements']).toBe('Requires an up-to-date browser with WebGL 2.');
      expect(software['sameAs']).toEqual([REPO_URL, X_URL]);
      expect(software['downloadUrl']).toBe(`${SITE_URL}/download/`);
      expect(software['maintainer']).toEqual({ '@id': `${SITE_URL}/#maintainer` });
      const maintainer = byId.get(`${SITE_URL}/#maintainer`) ?? {};
      expect(maintainer['@type']).toBe('Person');
      expect(maintainer['name']).toBe(MAINTAINER_NAME);
      expect(maintainer['url']).toBe(MAINTAINER_URL);
      // the release's version only once there is a release
      expect(software['softwareVersion']).toBe(released ? '0.2.0' : undefined);
      expect(software['dateModified']).toBe(released ? '2026-12-03' : undefined);
      expect(website['name']).toBe('BrickBench');
      // the publisher in the footer's words
      expect(organization['description']).toBe(ABOUT);
      expect(organization['disambiguatingDescription']).toBe('The free 3D brick builder at brickbench.app, for the browser and the desktop.');
      expect(organization['sameAs']).toEqual([REPO_URL, X_URL]);
      expect(organization['logo']).toEqual({
        '@type': 'ImageObject',
        url: `${SITE_URL}/apple-touch-icon.png`,
        contentUrl: `${SITE_URL}/apple-touch-icon.png`,
        encodingFormat: 'image/png',
        width: 180,
        height: 180,
      });
      expect(website['url']).toBe(`${SITE_URL}/`);
      const screenshots = software['screenshot'] as Record<string, unknown>[];
      expect(screenshots).toHaveLength(2);
      expect(screenshots[0]).toMatchObject({ '@type': 'ImageObject', width: 1600, height: 1000, encodingFormat: 'image/webp' });
      expect(screenshots[1]).toMatchObject({ '@type': 'ImageObject', width: 1440, height: 900, encodingFormat: 'image/webp' });
      expect(String(screenshots[0]?.['url'])).toMatch(/^https:\/\/brickbench\.app\/assets\/editor-1600\.[0-9a-f]{10}\.webp$/);
      expect(JSON.stringify(data)).not.toContain('aggregateRating');
      expect(JSON.stringify(data)).not.toContain('FAQPage');
      expect(JSON.stringify(data)).not.toContain('priceCurrency');
      // every id is unique, every reference names an id that exists, and every address is absolute
      const ids = new Set(nodes.map((node) => node['@id']));
      expect(ids.size).toBe(nodes.length);
      const references: unknown[] = [];
      const addresses: string[] = [];
      const visit = (value: unknown): void => {
        if (Array.isArray(value)) value.forEach(visit);
        else if (value !== null && typeof value === 'object') {
          const record = value as Record<string, unknown>;
          if (Object.keys(record).length === 1 && typeof record['@id'] === 'string') references.push(record['@id']);
          Object.values(record).forEach(visit);
        } else if (typeof value === 'string' && /^(https?:\/\/|\/(?!\/))/.test(value)) addresses.push(value);
      };
      nodes.forEach(visit);
      for (const reference of references) expect(ids.has(reference), `${String(reference)} is defined`).toBe(true);
      for (const address of addresses) expect(address.startsWith('https://'), `${address} is absolute`).toBe(true);
    }
  });

  it('says what BrickBench is in the same words at the top of the home page and in every footer', async () => {
    const home = await readFile(join(before, 'index.html'), 'utf8');
    expect(home).toContain(`<p class="lede">${DEFINITION}.`);
    for (const page of PAGES) {
      const markup = await readFile(join(before, page.file), 'utf8');
      expect(/<div class="footer-about">.*?<\/div>/s.exec(markup)?.[0], page.path).toContain(`<p>${ABOUT}</p>`);
    }
  });

  it('names the GitHub profile that maintains BrickBench in every footer', async () => {
    for (const page of PAGES) {
      const markup = await readFile(join(before, page.file), 'utf8');
      const about = /<div class="footer-about">.*?<\/div>/s.exec(markup)?.[0] ?? '';
      expect(about, page.path).toContain(`BrickBench is built in the open by <a href="${MAINTAINER_URL}">${MAINTAINER_NAME.replaceAll(' ', '\u00a0')}</a>.`);
      expect(about, page.path).toContain(`Source, issues and releases are on <a href="${REPO_URL}">GitHub</a>.`);
      expect(about, page.path).not.toMatch(/founded by|created by/i);
    }
  });

  it('keeps every title and description short enough for search results to show whole', () => {
    for (const page of PAGES) {
      expect(page.title.length, page.title).toBeLessThanOrEqual(65);
      expect(page.description.length, page.description).toBeLessThanOrEqual(160);
      expect(page.title, page.path).toContain('BrickBench');
    }
  });

  it('uses the search titles that fit the 30–60 character display heuristic', () => {
    expect(PAGES.find((page) => page.path === '/')?.title).toBe('BrickBench: free 3D brick builder for browser and desktop');
    expect(PAGES.find((page) => page.path === '/features/')?.title).toBe('BrickBench features: 17,000 parts, instructions, LDraw');
    expect(PAGES.find((page) => page.path === '/privacy/')?.title).toBe('Privacy at BrickBench: cookies, models and AI agents');
  });
});

/** A wall, a roof and a chimney of two bricks each, each built in two steps; the roof is a submodel, and the chimney one inside it. */
const HOUSE = [
  '0 FILE house.ldr',
  '1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat',
  '0 STEP',
  '1 4 0 -24 0 1 0 0 0 1 0 0 0 1 3001.dat',
  '0 STEP',
  '1 16 0 -48 0 1 0 0 0 1 0 0 0 1 roof.ldr',
  '0 FILE roof.ldr',
  '1 1 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat',
  '0 STEP',
  '1 1 0 -24 0 1 0 0 0 1 0 0 0 1 3001.dat',
  '1 16 0 -48 0 1 0 0 0 1 0 0 0 1 chimney.ldr',
  '0 FILE chimney.ldr',
  '1 0 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat',
  '0 STEP',
  '1 0 0 -24 0 1 0 0 0 1 0 0 0 1 3001.dat',
].join('\r\n');

describe('opening Studio and LDraw files', () => {
  it('has a page for it, with the app’s own menu names', async () => {
    const markup = await readFile(join(before, 'open-files/index.html'), 'utf8');
    expect(markup).toContain('<h1 class="display">Open BrickLink Studio and LDraw files in your browser.</h1>');
    expect(markup).toContain(
      `${DEFINITION} that opens BrickLink Studio .io and LDraw (.ldr, .mpd) files in your browser. Edit the model and save LDraw or glTF; files stay on your computer.`,
    );
    expect(markup).toContain('doesn’t open LEGO Digital Designer’s .lxf files directly');
    expect(markup).toContain('File › Open…');
    expect(markup).toContain('File › Export › LDraw model (.ldr)');
    expect(markup).toContain('What came in');
    expect(markup).toContain('href="https://library.ldraw.org/omr"');
    expect(sitemap(PAGES)).toContain(`<loc>${SITE_URL}/open-files/</loc>`);
  });

  it('says what becomes of steps and submodels, as the app does it', async () => {
    const opened = importLDraw(HOUSE, 'house.mpd', { lookup: getPart, numbers: partNumbersOf(PARTS, [], new Map()), nextId: createIdFactory('t') });
    if (!opened.ok) throw new Error(opened.error);
    const { doc } = opened.value;
    const reopened = parseDocument(serializeDocument(doc), getPart, createIdFactory('u'));
    if (!reopened.ok) throw new Error(reopened.error);
    // the wall's two steps and the roof, whose second step has the whole chimney: opened, and kept by BrickBench's own file
    for (const { model } of [doc, reopened.value.doc]) {
      expect(model.plan?.steps).toHaveLength(3);
      expect(model.plan?.assemblies.map((roof) => roof.steps.map((step) => step.bricks.length))).toEqual([[1, 3]]);
    }
    // the LDraw file it saves has none of that
    const saved = toLDraw(doc.name, doc.model, getPart).text;
    expect(saved.match(/^1 /gm)).toHaveLength(6);
    expect(saved).not.toMatch(/^0 (STEP|FILE)\b/m);

    // when any of this changes, the page and the guide need new words
    const page = await readFile(join(before, 'open-files/index.html'), 'utf8');
    const guide = await readFile(resolve(SITE_DIR, '..', 'docs', 'opening-files.md'), 'utf8');
    expect(page).toContain('<li><strong>Steps and submodels:</strong>');
    expect(page).not.toContain('<p>Yes. Lines that mark steps');
    expect(page.match(/one flat list of parts/g)).toHaveLength(2);
    expect(page.match(/<strong>File › Save to file<\/strong> keeps the instructions/g)).toHaveLength(2);
    expect(page.match(/a submodel inside another is built as part of it/gi)).toHaveLength(2);
    expect(guide).toContain('one flat list of parts');
    expect(guide).toContain('A submodel inside another is built as part of it');
  });

  it('answers the questions people ask on the home page, in plain text', async () => {
    const home = await readFile(join(before, 'index.html'), 'utf8');
    expect(home).toContain('<h2 id="faq-heading">Questions, answered.</h2>');
    for (const question of [
      'What is BrickBench?',
      'Is BrickBench free?',
      'Can BrickBench open BrickLink Studio files?',
      'Does BrickBench run on Linux?',
      'Can BrickBench make building instructions?',
      'Which AI agents can build in BrickBench?',
      'Does BrickBench have an MCP server?',
      'Which BrickBench is this?',
    ]) {
      expect(home).toContain(`<h3>${question}</h3>`);
    }
    expect(home).toContain('This is BrickBench, the 3D brick builder at brickbench.app.');
    // Google stopped showing FAQ rich results on 7 May 2026, so the answers are plain text
    expect(home).not.toContain('FAQPage');
  });
});

describe('the way into the app', () => {
  it('is “Build in your browser”, to the app’s address the build was given', async () => {
    const home = await readFile(join(before, 'index.html'), 'utf8');
    expect(home).toContain(`href="${DEFAULT_APP_URL}"`);
    const elsewhere = await readFile(join(after, 'index.html'), 'utf8');
    expect(elsewhere).toContain('href="https://brickbench.app/app"');
    expect(elsewhere).not.toContain(`href="${DEFAULT_APP_URL}"`);
  });
});

/** The privacy page's words without the date it gives: tags dropped and spaces closed up, so only what it says counts. */
function privacyWords(page: string): string {
  const main = /<main id="main">([\s\S]*?)<\/main>/.exec(page)?.[1] ?? '';
  return main
    .replace(/<p class="fine">Last changed [^<]*<\/p>/, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('the privacy page', () => {
  it('says what the server logs and for how long, and leaves out accounts while the app’s host has none', async () => {
    const page = await readFile(join(before, 'privacy/index.html'), 'utf8');
    expect(page).toContain('logs each request');
    // the server rotates its logs by size, so how long they last depends on how busy it is
    expect(page).toContain('at today’s traffic, none is older than about five months');
    expect(page).not.toContain('a few months');
    expect(page).not.toContain('Cloudflare');
    expect(page).toContain('The app has no accounts');
    expect(page).not.toContain('With an account');
  });

  it('says the site uses Google Analytics only if you accept it, with which cookies, and how to change your answer', async () => {
    const page = await readFile(join(before, 'privacy/index.html'), 'utf8');
    expect(page).toContain('If you accept analytics cookies, brickbench.app uses Google Analytics');
    expect(page).toContain(`<code>_ga_${ANALYTICS_ID.replace(/^G-/, '')}</code>`);
    expect(page).toContain('href="https://policies.google.com/technologies/partner-sites"');
    expect(page).toContain('for six months');
    expect(page).toContain('<strong>Cookie settings</strong>');
    // the claim it made before Google Analytics, no longer true
    expect(page).not.toContain('brickbench.app sets no cookies');
  });

  it('sends you to the AI agents page for what BrickBench lets an agent do', async () => {
    const page = await readFile(join(before, 'privacy/index.html'), 'utf8');
    expect(page).toContain('<a href="/agents/#privacy">');
  });

  it('says when it last changed, a date that moves whenever its words do', async () => {
    const page = await readFile(join(before, 'privacy/index.html'), 'utf8');
    // a real day, written as the ISO date it is
    const { date, fingerprint } = PRIVACY_CHANGED;
    const day = new Date(`${date}T00:00:00Z`);
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(day.getTime()), `${date} is no day`).toBe(false);
    expect(day.toISOString().slice(0, 10), `${date} is no day`).toBe(date);
    expect(page).toContain(`<p class="fine">Last changed ${longDate(date)}.</p>`);
    const words = privacyWords(page);
    expect(words).toContain('Like most web servers');
    expect(
      createHash('sha256').update(words).digest('hex'),
      'The privacy page’s words changed: give PRIVACY_CHANGED (site/pages/privacy.ts) today’s date and this fingerprint',
    ).toBe(fingerprint);
  });
});

describe('the download page', () => {
  it('says what to do until the first release, and how to build the app yourself', async () => {
    const page = await readFile(join(before, 'download/index.html'), 'utf8');
    expect(page).toContain('The first release is on its way.');
    expect(page).toContain('bun run desktop:dist');
    expect(page).not.toContain('data-download');
    expect(page).not.toContain('The first time you open it');
    const home = await readFile(join(before, 'index.html'), 'utf8');
    expect(home).toContain('href="/download/"><svg');
  });

  it('lists a release’s installers, and the download button knows each system’s', async () => {
    const page = await readFile(join(after, 'download/index.html'), 'utf8');
    expect(page).toContain('BrickBench 0.2.0, out 3 December 2026');
    expect(page).toContain('href="https://github.com/x/y/releases/download/v0.2.0/mac-arm.dmg"');
    expect(page).toContain('Mac with an Intel processor');
    expect(page).toContain('Windows, 64-bit');
    expect(page).toContain('Not in this release.');
    // unsigned installers: how to open them the first time
    expect(page).toContain('The first time you open it');
    expect(page).toContain('<strong>Open Anyway</strong>');
    // with an installer for each Mac processor and none for both, Macs are sent to the list, which says how to tell them apart
    expect(page).toContain('About This Mac');
    const home = await readFile(join(after, 'index.html'), 'utf8');
    expect(home).not.toContain('data-url-mac');
    expect(home).not.toContain('data-url-linux');
    expect(home).toContain('href="/download/#installers"');
    if (INSTALLERS_SIGNED) {
      expect(home).toContain('data-url-windows="https://github.com/x/y/releases/download/v0.2.0/setup.exe"');
    } else {
      // unsigned, an installer needs the steps for opening it the first time, which the list gives
      expect(home).not.toContain('data-url-windows');
    }
    expect(home).toContain('What’s new in 0.2.0');
    // how to check a download, with a command for each system that has an installer, what each system needs,
    // how the app updates, including the manual route for older builds
    expect(page).toContain('href="https://github.com/x/y/releases/download/v0.2.0/SHA256SUMS.txt"');
    expect(page).toContain('<code class="command">shasum -a 256 &quot;$HOME/Downloads/BrickBench-0.2.0-arm64.dmg&quot;</code>');
    expect(page).toContain('<code class="command">Get-FileHash &quot;$HOME\\Downloads\\BrickBench Setup 0.2.0.exe&quot;</code>');
    expect(page).not.toContain('sha256sum');
    expect(page).toContain('macOS 13');
    expect(page).toContain('about 650 MB');
    expect(page).toContain('WebGL 2');
    expect(page).toContain('Restart and install');
    expect(page).toContain('On Mac and in older versions');
    expect(page).toContain('The newest version is listed here, and every version in');
    expect(page).toContain(`<a href="${RELEASES_URL}">`);
  });

  it('writes a checksum command only for an installer whose name is safe to put in one', () => {
    expect(checksumCommand('linux', 'BrickBench-0.2.0.AppImage')).toBe('sha256sum "$HOME/Downloads/BrickBench-0.2.0.AppImage"');
    expect(checksumCommand('windows', 'BrickBench Setup 0.2.0.exe')).toBe('Get-FileHash "$HOME\\Downloads\\BrickBench Setup 0.2.0.exe"');
    // a release's file names come from GitHub: anything a shell would act on gets no command
    for (const name of ['a"b.dmg', '$(rm).dmg', 'a`b`.dmg', 'a\\b.dmg', 'a;b.dmg', '']) expect(checksumCommand('mac', name), name).toBeNull();
  });
});

describe('the AI agents page', () => {
  it('says first that agents build through BrickBench’s own MCP server, and how any MCP client starts it on each system', async () => {
    const page = await readFile(join(before, 'agents/index.html'), 'utf8');
    expect(/<p class="lede">(.*?)<\/p>/s.exec(page)?.[1]).toContain('MCP server');
    expect(page).toContain('&quot;ELECTRON_RUN_AS_NODE&quot;: &quot;1&quot;');
    expect(page).toContain('<code>%APPDATA%\\BrickBench\\agent</code>');
    expect(page).toContain('<code>~/.config/BrickBench/agent</code>');
    expect(page).toContain('standard input and output');
    // a Windows path's backslashes escape what follows them in JSON
    expect(page).toContain(WINDOWS_JSON_PATHS);
  });

  it('says where your words go with each agent, as the privacy page does', async () => {
    for (const file of ['agents/index.html', 'privacy/index.html']) {
      const page = await readFile(join(before, file), 'utf8');
      expect(page, file).toContain(AGENT_DESTINATIONS);
    }
    for (const company of ['Anthropic', 'OpenAI', 'Google', 'xAI', 'Mistral', 'OpenRouter', 'OpenCode', 'Ollama']) expect(AGENT_DESTINATIONS).toContain(company);
  });
});

describe('the features page', () => {
  it('uses the hobby’s words beside plain ones, says how parts lists were checked, and what isn’t done yet', async () => {
    const page = await readFile(join(before, 'features/index.html'), 'utf8');
    expect(page).toContain('<strong>Sideways and upside down (SNOT).</strong>');
    expect(page).toContain('(MOCs, as the hobby calls them)');
    expect(page).toContain('3,145 sets from 2018 on');
    expect(page).toContain('<h2 id="not-done-yet-heading">Not done yet.</h2>');
    expect(page).toContain(`href="${REPO_URL}#not-done-yet"`);
    expect(page).toContain('<strong>Automatic updates on Mac.</strong> The Mac app tells you when a new version is out');
    expect(page.includes('issue 13')).toBe(!INSTALLERS_SIGNED);
  });

  it('names the host the app is at when it says there are no accounts there yet', async () => {
    const atDefault = await readFile(join(before, 'features/index.html'), 'utf8');
    const elsewhere = await readFile(join(after, 'features/index.html'), 'utf8');
    expect(atDefault.includes('<strong>Accounts.</strong> app.brickbench.app has no accounts')).toBe(!APP_HAS_ACCOUNTS);
    expect(elsewhere.includes('<strong>Accounts.</strong> brickbench.app has no accounts')).toBe(!APP_HAS_ACCOUNTS);
  });
});

describe('llms.txt', () => {
  it('says what BrickBench is, then lists the pages with their titles and descriptions, for AI tools to read', async () => {
    const text = await readFile(join(before, 'llms.txt'), 'utf8');
    expect(text).toBe(llmsTxt(PAGES, DEFAULT_APP_URL));
    expect(text).toStartWith(`# BrickBench\n\n> ${DEFINITION}`);
    for (const page of PAGES.filter((page) => !page.hidden)) {
      expect(text).toContain(`- [${page.title}](${SITE_URL}${page.path}): ${page.description}\n`);
    }
    expect(text).toContain(`(${DEFAULT_APP_URL})`);
    expect(text).toContain(`(${REPO_URL}/blob/main/docs/agents.md)`);
    expect(text).not.toContain('404');
    expect(llmsTxt(PAGES, 'https://brickbench.app/app')).toContain('(https://brickbench.app/app)');
  });
});

describe('sitemap and robots', () => {
  it('list the pages search engines should find, and not the missing page', () => {
    const map = sitemap(PAGES);
    expect(map).toContain(`<loc>${SITE_URL}/</loc>`);
    expect(map).toContain(`<loc>${SITE_URL}/agents/</loc>`);
    expect(map).not.toContain('404');
    expect(map).not.toContain('app.brickbench.app');
    expect(robots()).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
  });
});
