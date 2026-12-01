import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseHeaders } from '../../scripts/siteHeaders';
import { PAGES } from '../pages';
import { buildSite, robots, sitemap } from './build';
import { ANALYTICS_ID, DEFAULT_APP_URL, DEFINITION, REPO_URL, SITE_URL } from './config';
import { downloadsFrom, type Downloads } from './release';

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
    for (const file of ['index.html', 'features/index.html', 'agents/index.html', 'download/index.html', 'privacy/index.html', '404.html']) {
      expect(beforeFiles).toContain(file);
    }
    for (const file of ['_headers', 'robots.txt', 'sitemap.xml', 'favicon.svg', 'apple-touch-icon.png', 'og.jpg']) expect(beforeFiles).toContain(file);
    expect(beforeFiles.filter((file) => file.startsWith('assets/'))).toContainEqual(expect.stringMatching(/^assets\/site\.[0-9a-f]{10}\.css$/));
  });

  it('gives every page a language, a title, a description, one main heading and its own address', async () => {
    for (const page of PAGES) {
      const parsed = await parse(await readFile(join(before, page.file), 'utf8'));
      expect(parsed.lang).toBe('en-GB');
      expect(parsed.title).toBe(page.title);
      expect(parsed.meta.get('description')).toBe(page.description);
      expect(parsed.meta.get('og:image')).toBe(`${SITE_URL}/og.jpg`);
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

  it('has the cookie banner on every page, hidden until the script shows it, with both answers alike', async () => {
    for (const page of PAGES) {
      const markup = await readFile(join(before, page.file), 'utf8');
      // data-nosnippet: search engines that run the script see the banner first, and must not quote it
      expect(markup).toContain('<section class="consent" id="consent" aria-labelledby="consent-title" tabindex="-1" data-nosnippet hidden>');
      expect(markup).toContain('<h2 id="consent-title">Cookies on brickbench.app</h2>');
      // rejecting looks and works as accepting does
      const answers = [...markup.matchAll(/<button type="button" class="([^"]+)" data-consent="(granted|denied)">([^<]+)<\/button>/g)];
      expect(answers.map(([, , choice, label]) => [choice, label])).toEqual([
        ['granted', 'Accept analytics cookies'],
        ['denied', 'Reject analytics cookies'],
      ]);
      expect(new Set(answers.map(([, className]) => className)).size).toBe(1);
      expect(markup).toContain('data-consent-open hidden>Cookie settings</button>');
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
      expect(nodes.map((node) => node['@type']).sort()).toEqual(['Organization', 'SoftwareApplication', 'WebSite']);
      const byType = new Map(nodes.map((node): [unknown, Record<string, unknown>] => [node['@type'], node]));
      const software = byType.get('SoftwareApplication') ?? {};
      expect(software['installUrl']).toBe(out === before ? DEFAULT_APP_URL : 'https://brickbench.app/app');
      expect(software['offers']).toEqual({ '@type': 'Offer', price: 0, priceCurrency: 'USD' });
      expect(String(software['description'])).toStartWith(DEFINITION);
      expect(software['sameAs']).toEqual([REPO_URL]);
      // the release's version only once there is a release
      expect(software['softwareVersion']).toBe(released ? '0.2.0' : undefined);
      expect(byType.get('WebSite')?.['name']).toBe('BrickBench');
      expect(byType.get('WebSite')?.['url']).toBe(`${SITE_URL}/`);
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
      expect(/<div class="footer-about">.*?<\/div>/s.exec(markup)?.[0], page.path).toContain(DEFINITION);
    }
  });

  it('keeps every title and description short enough for search results to show whole', () => {
    for (const page of PAGES) {
      expect(page.title.length, page.title).toBeLessThanOrEqual(65);
      expect(page.description.length, page.description).toBeLessThanOrEqual(160);
      expect(page.title, page.path).toContain('BrickBench');
    }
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

describe('the privacy page', () => {
  it('says what the server logs, and leaves out accounts while the app’s host has none', async () => {
    const page = await readFile(join(before, 'privacy/index.html'), 'utf8');
    expect(page).toContain('logs each request');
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
    expect(home).toContain('data-url-windows="https://github.com/x/y/releases/download/v0.2.0/setup.exe"');
    expect(home).toContain('data-label-windows="Download for Windows"');
    expect(home).not.toContain('data-url-linux');
    expect(home).toContain('What’s new in 0.2.0');
    // the label the script picks for the visitor's system takes the longest label's place, so the button never changes width
    expect(home).toContain('<span class="label-sizer" aria-hidden="true">Download the desktop app</span>');
    // how to check a download, what each system needs, and that the app doesn't update itself
    expect(page).toContain('href="https://github.com/x/y/releases/download/v0.2.0/SHA256SUMS.txt"');
    expect(page).toContain('shasum -a 256');
    expect(page).toContain('Get-FileHash');
    expect(page).toContain('macOS 13');
    expect(page).toContain('doesn’t update itself');
  });
});

describe('sitemap and robots', () => {
  it('list the pages search engines should find, and not the missing page', () => {
    const map = sitemap(PAGES);
    expect(map).toContain(`<loc>${SITE_URL}/</loc>`);
    expect(map).toContain(`<loc>${SITE_URL}/agents/</loc>`);
    expect(map).not.toContain('404');
    expect(robots()).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
  });
});
