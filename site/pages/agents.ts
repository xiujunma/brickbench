import { button, codeBlock, downloadButton, FIGURE_SIZES, picture, sectionNav, type SiteContext } from '../lib/components';
import { readme } from '../lib/config';
import { html, type Html } from '../lib/html';
import type { Page } from '../lib/layout';
import { AGENT_DESTINATIONS } from './shared';

const HOW: readonly (readonly [string, string])[] = [
  ['Ask in your own words', '“Build a small red house with a door and two windows.” “Make the roof dark grey.” “Put a fence round it.”'],
  ['It builds while you watch', 'Bricks appear, change colour and move as the agent works. It hears back about any brick that didn’t fit, and why.'],
  ['It checks its work', 'The agent looks at pictures of the model from any side, or from where you are looking, and fixes what is off.'],
  ['One undo takes it back', 'Whatever the agent did for one request is a single step to undo.'],
];

const AGENTS: readonly (readonly [string, string, Html])[] = [
  ['Claude Code', 'The default; runs with your own Claude login', html`Claude Code installed on your computer`],
  ['Codex', 'Agent Client Protocol', html`<code>npm install -g @agentclientprotocol/codex-acp</code>`],
  ['Gemini CLI', 'Agent Client Protocol', html`<code>npm install -g @google/gemini-cli</code>`],
  ['OpenCode', 'Agent Client Protocol', html`<code>npm install -g @opencode/cli</code>`],
  ['Grok Build', 'Agent Client Protocol', html`<code>npm install -g @xai-official/grok</code>`],
  ['Mistral Vibe', 'Agent Client Protocol', html`<code>uv tool install --python 3.14 mistral-vibe</code>`],
  ['GPT, Grok or OpenRouter', 'Your API key', html`<code>BRICKBENCH_AGENT_PROVIDER</code> set to <code>openai</code>, <code>xai</code> or <code>openrouter</code>`],
  ['Ollama or LM Studio', 'A model on your own computer', html`<code>BRICKBENCH_AGENT_PROVIDER</code> set to <code>ollama</code> or <code>lmstudio</code>, and a model`],
];

const TOOLS: readonly (readonly [string, string])[] = [
  ['get_model', 'The model’s parts, colours and bricks, with their ids and places'],
  ['find_parts', 'Searches parts as the search box does, by words or part pattern'],
  ['list_colors', 'The colours, by name and LDraw code'],
  ['list_owned_parts', 'The parts of your sets, and how many of each are left'],
  ['place_bricks', 'Places up to 2,000 parts at once, and says which wouldn’t fit and why'],
  ['paint_bricks, move_bricks, remove_bricks', 'Change bricks named by id or reached by a region'],
  ['look', 'A picture of the model from any side, or from your view'],
  ['set_model_name, undo, clear_model', 'Rename, undo, or start afresh (only when you ask)'],
];

/** The command that adds BrickBench to Claude Code on a Mac, with the app in Applications; the app's Agent panel shows it with your own paths. */
export const MAC_COMMAND =
  'claude mcp add brickbench -e ELECTRON_RUN_AS_NODE=1 -- /Applications/BrickBench.app/Contents/MacOS/BrickBench "$HOME/Library/Application Support/BrickBench/agent/mcp.cjs"';

/** The same server in the settings of an MCP client that lists its servers in JSON, on a Mac; JSON has no $HOME, so the home folder is an example. */
export const MCP_CONFIG = `{
  "mcpServers": {
    "brickbench": {
      "command": "/Applications/BrickBench.app/Contents/MacOS/BrickBench",
      "args": ["/Users/you/Library/Application Support/BrickBench/agent/mcp.cjs"],
      "env": { "ELECTRON_RUN_AS_NODE": "1" }
    }
  }
}`;

/** What a Windows path needs in JSON, where a backslash escapes the character after it; the README says it in the same words. */
export const WINDOWS_JSON_PATHS = 'on Windows, write each backslash twice';

/** Where the desktop app writes mcp.cjs, the MCP server agents in a terminal start, on Windows and Linux. */
export const AGENT_FOLDERS = {
  windows: '%APPDATA%\\BrickBench\\agent',
  linux: '~/.config/BrickBench/agent',
} as const;

function body(context: SiteContext): Html {
  return html`
<section class="page-hero page-hero-media">
  <div class="wrap feature-grid">
    <div class="feature-text">
      <h1 class="display">Build with an AI agent.</h1>
      <p class="lede">In BrickBench’s desktop app, a coding agent or a language model builds in your model while you watch, with the tools of BrickBench’s own MCP server. Ask for a house, a fence or a new colour for the roof, and it places, paints and moves the bricks itself.</p>
      <div class="actions">${button('#setup', 'Set up an agent', 'primary')}${downloadButton(context)}</div>
    </div>
    <figure class="shot">
      ${picture(context, {
        sources: [
          [720, 'media/agent-panel-720.webp'],
          [960, 'media/agent-panel-960.webp'],
          [1440, 'media/agent-panel-1440.webp'],
        ],
        width: 1440,
        height: 900,
        alt: 'The Agent panel beside the model: the user asked Claude Code to make the selected roof bricks dark blue, and it reports what it did.',
        sizes: FIGURE_SIZES,
        className: 'window',
        eager: true,
      })}
    </figure>
  </div>
</section>
${sectionNav('On this page', [
  ['how', 'How it works'],
  ['agents', 'Agents'],
  ['requests', 'Requests'],
  ['tools', 'Tools'],
  ['setup', 'Set-up'],
  ['privacy', 'Privacy'],
])}

<section class="feature" id="how" aria-labelledby="how-heading">
  <div class="wrap">
    <div class="section-head"><h2 id="how-heading">Ask, watch, undo.</h2></div>
    <ol class="steps">
      ${HOW.map(([title, text], index) => html`<li class="step"><span class="step-number" aria-hidden="true">${index + 1}</span><h3>${title}</h3><p>${text}</p></li>`)}
    </ol>
  </div>
</section>

<section class="feature" id="agents" aria-labelledby="agents-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="agents-heading">Use the agent you already have.</h2>
      <p class="lede">The Agent list in the panel offers the agents it finds on your computer, and says how to install the others. Each runs under your own account with it.</p>
    </div>
    <div class="table-scroll">
      <table class="table">
        <thead><tr><th scope="col">Agent</th><th scope="col">How it connects</th><th scope="col">What it needs</th></tr></thead>
        <tbody>
          ${AGENTS.map(([name, how, needs]) => html`<tr><th scope="row">${name}</th><td data-label="Connects by">${how}</td><td data-label="Needs">${needs}</td></tr>`)}
        </tbody>
      </table>
    </div>
    <p class="fine">Other models are chosen by opening the app from a terminal with <code>BRICKBENCH_AGENT_PROVIDER</code> set. <a href="${readme('building-with-an-ai-agent')}">All the settings</a></p>
  </div>
</section>

<section class="feature band-sheet" id="requests" aria-labelledby="requests-heading">
  <div class="wrap open-grid">
    <div>
      <h2 id="requests-heading">What goes with a request.</h2>
      <p class="lede">Under the message box you choose what goes with your words, and Chat settings hold the rest. The chat notes what went with each request.</p>
    </div>
    <dl class="terms">
      <div><dt>Selected bricks</dt><dd>On unless you untick it, so “paint these blue” means the bricks you selected: up to 200 of them, with their parts, colours and places.</dd></div>
      <div><dt>My view</dt><dd>Which way you are looking at the model, so “the wall on the left” means your left.</dd></div>
      <div><dt>Your instructions</dt><dd>A standing note that goes with every request, such as “build in pastel colours” or “make walls two bricks thick”.</dd></div>
      <div><dt>A limit on changes</dt><dd>24 changes a request unless you set another number, from 1 to 200. At the limit the agent stops and says what is left.</dd></div>
    </dl>
  </div>
</section>

<section class="feature" id="tools" aria-labelledby="tools-heading">
  <div class="wrap">
    <div class="section-head">
      <h2 id="tools-heading">The tools agents get.</h2>
      <p class="lede">BrickBench offers an agent these tools, and no shell or files of its own: over the Model Context Protocol (MCP) to Claude Code and the other coding agents, and by function calling to models behind an API.</p>
    </div>
    <div class="table-scroll">
      <table class="table">
        <thead><tr><th scope="col">Tool</th><th scope="col">What it does</th></tr></thead>
        <tbody>
          ${TOOLS.map(([name, text]) => html`<tr><th scope="row"><code>${name}</code></th><td>${text}</td></tr>`)}
        </tbody>
      </table>
    </div>
  </div>
</section>

<section class="feature" id="setup" aria-labelledby="setup-heading">
  <div class="wrap">
    <div class="section-head"><h2 id="setup-heading">Set up an agent.</h2></div>
    <ol class="steps steps-three">
      <li class="step"><span class="step-number" aria-hidden="true">1</span><h3>Get the desktop app</h3><p>The agent works only there. <a href="/download/">Download BrickBench</a></p></li>
      <li class="step"><span class="step-number" aria-hidden="true">2</span><h3>Open the Agent panel</h3><p>Click <strong>Agent</strong> in the top bar. With Claude Code installed, the chat is ready; otherwise choose an agent from the list.</p></li>
      <li class="step"><span class="step-number" aria-hidden="true">3</span><h3>Ask for something</h3><p>Start small, “build a red 4 × 4 tower”, and select bricks to say which ones you mean.</p></li>
    </ol>
    <div class="terminal">
      <div>
        <h3>From a terminal</h3>
        <p>Claude Code and other agents in a terminal can build in the app too. In the Agent panel, open <strong>Agents in a terminal</strong> and tick <strong>Let agents in a terminal build here</strong>. The panel then shows the exact command for your computer, with the paths of your copy of the app. On a Mac it is:</p>
      </div>
      ${codeBlock('mac-command', MAC_COMMAND, 'The command that adds BrickBench to Claude Code on a Mac')}
      <p>On Windows and Linux it is the same command with the app’s own program (on Linux, the AppImage, wherever you keep it) and the <code>mcp.cjs</code> the app writes in <code>${AGENT_FOLDERS.windows}</code> on Windows, or <code>${AGENT_FOLDERS.linux}</code> on Linux.</p>
      <p>The app runs its own MCP server for this, so there is nothing else to install. Any MCP client can start it the same way, as it talks over standard input and output (stdio). A client that lists its servers in JSON takes it like this, with your own paths (${WINDOWS_JSON_PATHS}):</p>
      ${codeBlock('mcp-config', MCP_CONFIG, 'BrickBench’s MCP server in the settings of an MCP client, on a Mac')}
    </div>
  </div>
</section>

<section class="feature band-night" id="privacy" aria-labelledby="privacy-heading">
  <div class="wrap open-grid">
    <div>
      <h2 id="privacy-heading">Your login stays yours.</h2>
      <p class="lede">An agent works with your account and your model, so BrickBench limits what it can do.</p>
    </div>
    <ul class="ticks">
      <li><strong>Only the desktop app talks to agents.</strong> Web pages, this site and the browser app included, never connect to anything on your computer.</li>
      <li><strong>The bridge stays on your computer.</strong> It listens there only, refuses requests from web pages, and takes tool calls only with a token that is new each time the app opens.</li>
      <li><strong>Only BrickBench’s tools.</strong> BrickBench offers agents no shell and no files, and refuses anything else they ask to do. (A coding agent that runs its own tools without asking still runs them, as it would in a terminal.)</li>
      <li><strong>Where your words go.</strong> What you ask and the model it works on go to whoever runs the agent, under your account or API key: ${AGENT_DESTINATIONS}</li>
      <li><strong>Spending stops.</strong> A Claude Code request stops at $5 unless you set another limit, and a request to a model behind an API after 60 rounds of tool calls.</li>
    </ul>
  </div>
</section>`;
}

export const agentsPage: Page = {
  path: '/agents/',
  file: 'agents/index.html',
  title: 'BrickBench MCP server: build brick models with an AI agent',
  description:
    'Claude Code, Codex, Gemini CLI or a local model builds in BrickBench’s desktop app while you watch, through its MCP tools. One undo takes back each request.',
  nav: 'agents',
  body,
};
