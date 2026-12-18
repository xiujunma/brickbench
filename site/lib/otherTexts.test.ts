/**
 * Texts outside the website that say what the site says: the browser app's
 * shell (index.html at the repository root), which search results and link
 * previews quote, the README, and the app's About & privacy. None is built
 * from the site's modules, so these check that they still agree with them.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'bun:test';
import { AGENT_FOLDERS, MAC_COMMAND, MCP_CONFIG, WINDOWS_JSON_PATHS } from '../pages/agents';
import { AGENT_DESTINATIONS } from '../pages/shared';
import { APP_HAS_ACCOUNTS, DEFAULT_APP_URL, DEFINITION, REPO_URL, SITE_URL } from './config';
import { FACTS, thousands } from './facts';

const ROOT = join(import.meta.dir, '..', '..');
const APP_SHELL = readFileSync(join(ROOT, 'index.html'), 'utf8');
const README = readFileSync(join(ROOT, 'README.md'), 'utf8');
const FEATURES = readFileSync(join(ROOT, 'docs', 'features.md'), 'utf8');
const AGENTS = readFileSync(join(ROOT, 'docs', 'agents.md'), 'utf8');
const ABOUT_DIALOG = readFileSync(join(ROOT, 'src', 'ui', 'dialogs', 'AboutDialog.tsx'), 'utf8');
const SITE_LINKS = readFileSync(join(ROOT, 'src', 'ui', 'siteLinks.ts'), 'utf8');
const TOP_BAR = readFileSync(join(ROOT, 'src', 'ui', 'panels', 'TopBar.tsx'), 'utf8');

/** The README writes its apostrophes straight. */
function straight(text: string): string {
  return text.replaceAll('’', "'");
}

const APP_TITLE = 'BrickBench: free 3D brick builder in your browser';
const APP_DESCRIPTION = `${DEFINITION}: over ${thousands(FACTS.allParts)} parts, building instructions and time-lapse videos, in your browser. No account needed.`;
const SHARE_IMAGE = `${DEFAULT_APP_URL}/social-preview.png`;
const SHARE_ALT = 'BrickBench logo: free, open-source 3D brick builder';

/** Width and height from a PNG's IHDR, which starts at byte 16. */
function pngSize(bytes: Buffer): readonly [number, number] {
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

describe('the browser app’s shell', () => {
  it('describes BrickBench as the site does, with the part count the site quotes', () => {
    expect(APP_SHELL).toContain(`<meta name="description" content="${APP_DESCRIPTION}" />`);
    expect(APP_SHELL).toContain(`<meta property="og:description" content="${APP_DESCRIPTION}" />`);
    expect(APP_SHELL).toContain(`<title>${APP_TITLE}</title>`);
    expect(APP_SHELL).toContain(`<meta property="og:title" content="${APP_TITLE}" />`);
  });

  it('shows a large picture when the app is shared, at an absolute address the build serves', () => {
    expect(APP_SHELL).toContain(`<meta property="og:type" content="website" />`);
    expect(APP_SHELL).toContain(`<meta property="og:url" content="${DEFAULT_APP_URL}/" />`);
    expect(APP_SHELL).toContain(`<meta property="og:image" content="${SHARE_IMAGE}" />`);
    expect(APP_SHELL).toContain(`<meta property="og:image:width" content="1280" />`);
    expect(APP_SHELL).toContain(`<meta property="og:image:height" content="640" />`);
    expect(APP_SHELL).toContain(`<meta property="og:image:alt" content="${SHARE_ALT}" />`);
    expect(APP_SHELL).toContain(`<meta name="twitter:card" content="summary_large_image" />`);
    expect(APP_SHELL).toContain(`<meta name="twitter:title" content="${APP_TITLE}" />`);
    expect(APP_SHELL).toContain(`<meta name="twitter:description" content="${APP_DESCRIPTION}" />`);
    expect(APP_SHELL).toContain(`<meta name="twitter:image" content="${SHARE_IMAGE}" />`);
    expect(APP_SHELL).toContain(`<meta name="twitter:image:alt" content="${SHARE_ALT}" />`);
    expect(APP_SHELL).not.toContain('<meta name="twitter:card" content="summary" />');
    const served = readFileSync(join(ROOT, 'public', 'social-preview.png'));
    const source = readFileSync(join(ROOT, 'docs', 'social-preview.png'));
    expect(Buffer.compare(served, source)).toBe(0);
    expect(pngSize(served)).toEqual([1280, 640]);
  });

  it('offers no AI agent, since agents build only in the desktop app', () => {
    expect(APP_SHELL).not.toMatch(/AI agent/i);
  });

  it('asks search engines not to index the app host, and serves robots.txt so they can read that', () => {
    expect(APP_SHELL).toContain('<meta name="robots" content="noindex" />');
    const robots = readFileSync(join(ROOT, 'public', 'robots.txt'), 'utf8');
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Allow: /');
    expect(robots).not.toContain('Sitemap:');
  });

  it('links to the website and the source, from the top bar and from About', () => {
    expect(SITE_LINKS).toContain(`export const HOME_URL = '${SITE_URL}'`);
    expect(SITE_LINKS).toContain(`export const REPO_URL = '${REPO_URL}'`);
    expect(TOP_BAR).toContain('aria-label="BrickBench home page"');
    expect(TOP_BAR).toContain('aria-label="GitHub"');
    expect(ABOUT_DIALOG).toContain('href={HOME_URL}');
    expect(ABOUT_DIALOG).toContain('brickbench.app');
    expect(ABOUT_DIALOG).toContain('href={REPO_URL}');
    expect(ABOUT_DIALOG).toContain('source is on GitHub');
  });
});

describe('the README', () => {
  it('opens with the site’s own definition, paired with the site’s address, and numbers', () => {
    const paired = DEFINITION.replace('BrickBench', 'BrickBench (brickbench.app)');
    expect(README).toContain(`\n${paired}. Choose from over ${thousands(FACTS.allParts)} parts in ${FACTS.colours} colours`);
    expect(README).toContain('**Which BrickBench?**');
  });

  it('says accounts and the gallery are not at the hosted app, while its host has none', () => {
    const host = new URL(DEFAULT_APP_URL).host;
    const caveat = `**Accounts and a gallery (not on ${host} yet):**`;
    if (APP_HAS_ACCOUNTS) expect(FEATURES).not.toContain(caveat);
    else expect(FEATURES).toContain(caveat);
  });
});

describe('where an agent sends what you ask it', () => {
  it('is said in the README and in the app’s About & privacy as on the site, agent by agent', () => {
    expect(straight(README)).toContain(`go to whoever runs it, under your own account or API key: ${straight(AGENT_DESTINATIONS)}`);
    expect(ABOUT_DIALOG).toContain(AGENT_DESTINATIONS);
  });
});

describe('setting up an agent in a terminal', () => {
  it('is shown in the agent guide as on the AI agents page, for Windows and Linux too', () => {
    expect(AGENTS).toContain(MAC_COMMAND);
    expect(AGENTS).toContain(`\`\`\`json\n${MCP_CONFIG}\n\`\`\``);
    for (const folder of Object.values(AGENT_FOLDERS)) expect(AGENTS).toContain(`\`${folder}\``);
    expect(AGENTS).toContain('standard input and output (stdio)');
    expect(AGENTS).toContain(WINDOWS_JSON_PATHS);
  });
});
