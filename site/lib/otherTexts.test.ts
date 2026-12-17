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
import { APP_HAS_ACCOUNTS, DEFAULT_APP_URL, DEFINITION } from './config';
import { FACTS, thousands } from './facts';

const ROOT = join(import.meta.dir, '..', '..');
const APP_SHELL = readFileSync(join(ROOT, 'index.html'), 'utf8');
const README = readFileSync(join(ROOT, 'README.md'), 'utf8');
const FEATURES = readFileSync(join(ROOT, 'docs', 'features.md'), 'utf8');
const AGENTS = readFileSync(join(ROOT, 'docs', 'agents.md'), 'utf8');
const ABOUT_DIALOG = readFileSync(join(ROOT, 'src', 'ui', 'dialogs', 'AboutDialog.tsx'), 'utf8');

/** The README writes its apostrophes straight. */
function straight(text: string): string {
  return text.replaceAll('’', "'");
}

const APP_TITLE = 'BrickBench: free 3D brick builder in your browser';

describe('the browser app’s shell', () => {
  it('describes BrickBench as the site does, with the part count the site quotes', () => {
    const description = `${DEFINITION}: over ${thousands(FACTS.allParts)} parts, building instructions and time-lapse videos, in your browser. No account needed.`;
    expect(APP_SHELL).toContain(`<meta name="description" content="${description}" />`);
    expect(APP_SHELL).toContain(`<meta property="og:description" content="${description}" />`);
    expect(APP_SHELL).toContain(`<title>${APP_TITLE}</title>`);
    expect(APP_SHELL).toContain(`<meta property="og:title" content="${APP_TITLE}" />`);
  });

  it('offers no AI agent, since agents build only in the desktop app', () => {
    expect(APP_SHELL).not.toMatch(/AI agent/i);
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
