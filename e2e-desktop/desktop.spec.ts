import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { claudeAddCommand } from '../electron/terminalCommand';
import { appExecutable, launchApp, type RunningApp } from './launch';
import { AGENT_PORT } from './ports';

/** Two red bricks, stacked, as an LDraw file. */
const WALL = ['0 Little Wall', '1 4 0 -24 0 1 0 0 0 1 0 0 0 1 3001.dat', '1 4 0 -48 0 1 0 0 0 1 0 0 0 1 3001.dat'].join('\r\n');

/** The bridge the app runs for its Agent panel, on a port of its own, with a stand-in for Claude Code that builds a tower. */
const AGENT_ENV = {
  BRICKBENCH_AGENT_PORT: String(AGENT_PORT),
  BRICKBENCH_CLAUDE: join(process.cwd(), 'agent', 'fixtures', 'fakeClaude.ts'),
  FAKE_CLAUDE_MODE: 'build',
  // and a coding agent over ACP to choose in the panel: a stand-in that builds a red tower through BrickBench's own server
  BRICKBENCH_ACP_COMMAND: JSON.stringify([process.execPath, join(process.cwd(), 'agent', 'fixtures', 'fakeAcpAgent.ts')]),
  BRICKBENCH_ACP_NAME: 'Test agent',
  FAKE_ACP_MODE: 'build',
};

let running: RunningApp;
let app: ElectronApplication;
let page: Page;
let folder: string;

test.beforeAll(async () => {
  running = await launchApp(AGENT_ENV);
  ({ app, page, folder } = running);
});

test.afterAll(async () => {
  await running.close();
});

test('serves BrickBench and its parts library from the app, with no Node in the page', async () => {
  expect(page.url()).toBe('brickbench://app/index.html');
  expect(await page.evaluate(async () => (await fetch('/ldraw/index.json')).ok)).toBe(true);
  expect(await page.evaluate(async () => (await fetch('/ldraw/parts/3001.bin')).ok)).toBe(true);
  expect(await page.evaluate(async () => (await fetch('/ldraw/../../package.json')).status)).toBe(404);
  expect(await page.evaluate(() => [typeof (window as { require?: unknown }).require, typeof (window as { process?: unknown }).process])).toEqual(['undefined', 'undefined']);
  expect(await page.evaluate(() => Object.keys((window as { brickbench?: object }).brickbench ?? {}).sort())).toEqual(['agent', 'onMenuCommand', 'onOpenFile', 'onSaved', 'ready']);
});

test('keeps the window named BrickBench, not after the page’s longer title for search results', async () => {
  // the page has its own title by now, which says more, for search results and link previews
  expect(await page.title()).not.toBe('BrickBench');
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getTitle())).toBe('BrickBench');
});

test('registers a Linux launcher for the AppImage only, using the running window’s desktop name', async () => {
  if (process.platform !== 'linux') return;
  const data = join(folder, 'data');
  const launcher = join(data, 'applications', 'app.brickbench.desktop');
  const { desktop, image } = await app.evaluate(({ app }) => ({
    desktop: process.env['CHROME_DESKTOP'],
    image: app.isPackaged ? process.env['APPIMAGE'] : undefined,
  }));
  expect(desktop).toBe('app.brickbench.desktop');
  if (!image) {
    await expect(readFile(launcher)).rejects.toMatchObject({ code: 'ENOENT' });
    return;
  }
  const entry = await readFile(launcher, 'utf8');
  const icon = join(data, 'icons', 'hicolor', '512x512', 'apps', 'app.brickbench.png');
  expect(entry).toContain('StartupWMClass=app.brickbench\n');
  expect(entry).toContain(`Icon=${icon}\n`);
  expect(entry).toContain(`TryExec=${image.replaceAll('\\', '\\\\')}\n`);
  expect(await readFile(icon)).toEqual(await readFile('build/icons/512x512.png'));
});

test('makes the top bar the title bar on a Mac, with room for the window’s buttons, and keeps the system’s elsewhere', async () => {
  const topBar = page.locator('.topbar');
  if (process.platform !== 'darwin') {
    await expect(page.locator('html')).not.toHaveAttribute('data-title-bar');
    await expect(topBar).toHaveCSS('padding-left', '14px');
    return;
  }
  await expect(page.locator('html')).toHaveAttribute('data-title-bar', '');
  // the buttons end where the overlay's title bar area starts, and so does what the bar holds
  const room = await page.evaluate(() => (navigator as Navigator & { windowControlsOverlay: { getTitlebarAreaRect(): DOMRect } }).windowControlsOverlay.getTitlebarAreaRect().x);
  expect(room).toBeGreaterThan(60);
  await expect(topBar).toHaveCSS('padding-left', `${room}px`);
  expect((await page.locator('.brand').boundingBox())?.x).toBeGreaterThanOrEqual(room);
  // dragging the bar moves the window, but its controls still take clicks
  await expect(topBar).toHaveCSS('app-region', 'drag');
  await expect(page.getByRole('button', { name: 'File', exact: true })).toHaveCSS('app-region', 'no-drag');
  await expect(page.getByRole('textbox', { name: 'Model name' })).toHaveCSS('app-region', 'no-drag');

  // zoomed in, the bar stays as tall on screen as the overlay (52, give or take the overlay's rounding to
  // whole CSS pixels), so the buttons stay in the middle of it; without that it would be 65
  const zoom = (factor: number) => app.evaluate(({ BrowserWindow }, by) => BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(by), factor);
  await zoom(1.25);
  try {
    await expect.poll(async () => Math.abs(((await topBar.boundingBox())?.height ?? 0) * 1.25 - 52)).toBeLessThanOrEqual(1);
  } finally {
    await zoom(1);
  }
  await expect.poll(async () => (await topBar.boundingBox())?.height).toBe(52);
});

// while the model is still empty, so the agent builds on a clear baseplate and leaves it so
test('chats with Claude Code in the Agent panel, with no bridge to start by hand', async () => {
  await page.getByRole('button', { name: 'Agent', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Agent' });
  await expect(panel.getByRole('status').first()).toHaveText(/Claude Code 0\.0\.0/);
  const prompt = panel.getByRole('textbox', { name: 'Ask the agent to build something' });
  await prompt.fill('Build a yellow tower');
  await prompt.press('Enter');
  const log = panel.getByRole('log', { name: 'Conversation with the agent' });
  await expect(log).toContainText('Build a yellow tower');
  await expect(log).toContainText('Placing 2 bricks');
  await expect(log).toContainText('Placing 1 brick');
  await expect(log).toContainText('Built a yellow tower of 3 bricks');
  // the reply's markdown shows as formatting, not as asterisks and backticks
  await expect(log.locator('strong')).toHaveText('yellow');
  await expect(log.getByRole('listitem')).toHaveText('3 × brick-2x4, stacked');
  await expect(log.locator('code')).toHaveText('brick-2x4');
  await expect(log).not.toContainText('**');
  await expect(page.getByTestId('status-counts')).toHaveText('3 bricks');
  // the agent built in two steps; one undo takes back the whole request
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('status-counts')).toHaveText('0 bricks');

  // the page's address changing in place (as a share link's does) leaves the agent be: its bridge stays up,
  // where a stopped one would be down until the page reconnected, seconds later
  await page.evaluate(() => {
    history.replaceState(null, '', `${location.pathname}?moved=1`);
    location.hash = 'moved';
  });
  await page.waitForTimeout(300);
  expect((await fetch(`http://127.0.0.1:${AGENT_PORT}/health`)).ok).toBe(true);
  await prompt.fill('Build it again');
  await prompt.press('Enter');
  await expect(log.getByText('Built a yellow tower of 3 bricks')).toHaveCount(2);
  await expect(page.getByTestId('status-counts')).toHaveText('3 bricks');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('status-counts')).toHaveText('0 bricks');
  await page.evaluate(() => history.replaceState(null, '', location.pathname));

  // Esc puts the panel away and the keyboard back on the button that opened it
  await prompt.focus();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Agent', exact: true })).toBeFocused();
});

/** The text of a tool's reply. */
const textOf = (result: Awaited<ReturnType<Client['callTool']>>): string => (result.content as { type: string; text?: string }[]).map((part) => part.text ?? '').join('');

// the model is empty again, and the agent stays connected with the panel put away
test('lets agents in a terminal build in the app once the user lets them in, through its own MCP server', async () => {
  // started as an agent's MCP client starts it, from the command the panel shows: the app's executable runs the server as plain Node
  // the app names its folder by its real path (on a Mac, /var is a link to /private/var)
  const script = join(await realpath(join(folder, 'profile')), 'agent', 'mcp.cjs');
  const client = new Client({ name: 'e2e-agent', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: appExecutable(), args: [script], env: { ...getDefaultEnvironment(), ELECTRON_RUN_AS_NODE: '1' } }));
  const panel = page.getByRole('complementary', { name: 'Agent' });
  const letIn = panel.getByRole('checkbox', { name: 'Let agents in a terminal build here' });
  try {
    // not let in yet: the call says how, so the agent can tell the user
    const refused = await client.callTool({ name: 'get_model', arguments: {} });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain('Let agents in a terminal build here');

    await page.getByRole('button', { name: 'Agent', exact: true }).click();
    await panel.getByText('Agents in a terminal', { exact: true }).click();
    await expect(letIn).not.toBeChecked();
    await letIn.click();
    await expect(letIn).toBeChecked();
    // exactly the command to paste, which starts the server as this test did
    await expect(panel.locator('.agent-command')).toHaveText(claudeAddCommand({ executable: appExecutable(), script }, process.platform));

    const placed = await client.callTool({
      name: 'place_bricks',
      arguments: { bricks: [{ part: 'brick-2x4', color: 'Blue', x: 0, y: 0, z: 0 }, { part: 'plate-2x2', color: 'White', x: 0, y: 3, z: 0 }] },
    });
    expect(placed.isError).toBeFalsy();
    await expect(page.getByTestId('status-counts')).toHaveText('2 bricks');

    const look = await client.callTool({ name: 'look', arguments: { view: 'front' } });
    const image = (look.content as { type: string; data?: string; mimeType?: string }[]).find((part) => part.type === 'image');
    expect(image?.mimeType, JSON.stringify(look).slice(0, 600)).toBe('image/jpeg');
    expect(Buffer.from(image?.data ?? '', 'base64').subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));

    const model = await client.callTool({ name: 'get_model', arguments: {} });
    expect(JSON.parse((model.content as { text: string }[])[0]?.text ?? '{}')).toMatchObject({ brick_count: 2 });

    // an agent without the token gets nowhere, even on this computer
    const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} };
    expect((await fetch(`http://127.0.0.1:${AGENT_PORT}/mcp`, { method: 'POST', body: JSON.stringify(initialize) })).status).toBe(401);

    // let out again: calls say so once more
    await letIn.click();
    await expect(letIn).not.toBeChecked();
    expect((await client.callTool({ name: 'get_model', arguments: {} })).isError).toBe(true);
  } finally {
    await client.close();
  }
  // one call, one step to undo
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('status-counts')).toHaveText('0 bricks');
  await panel.getByRole('button', { name: 'Close the agent' }).click();
  await expect(panel).toHaveCount(0);
});

test('chats with a coding agent over ACP, chosen in the panel, which builds through BrickBench’s own server', async () => {
  await page.getByRole('button', { name: 'Agent', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Agent' });
  const picker = panel.getByRole('combobox', { name: 'Agent' });
  await expect(picker).toHaveValue('claude');
  await picker.selectOption('custom');
  await expect(panel.getByRole('status').first()).toHaveText('Test agent');
  const prompt = panel.getByRole('textbox', { name: 'Ask the agent to build something' });
  await prompt.fill('Build a red tower');
  await prompt.press('Enter');
  const log = panel.getByRole('log', { name: 'Conversation with the agent' });
  await expect(log).toContainText('Placing 2 bricks');
  // it asked leave for a shell command too, and BrickBench said no
  await expect(log).toContainText('Not allowed: rm -rf ~.');
  await expect(log).toContainText('Placing 1 brick');
  await expect(log).toContainText('Built a red tower of 3 bricks. Leave: allow-once, reject.');
  await expect(page.getByTestId('status-counts')).toHaveText('3 bricks');
  // the whole request is one step to undo
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('status-counts')).toHaveText('0 bricks');

  // and back to Claude Code
  await picker.selectOption('claude');
  await expect(panel.getByRole('status').first()).toHaveText(/Claude Code 0\.0\.0/);
  await panel.getByRole('button', { name: 'Close the agent' }).click();
  await expect(panel).toHaveCount(0);
});

// the model is empty again
test('sends the selected bricks, the user’s view and their own instructions with a request, and holds the agent to their cap on changes', async () => {
  await page.getByRole('button', { name: 'Agent', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Agent' });
  await expect(panel.getByRole('status').first()).toHaveText(/Claude Code 0\.0\.0/);
  await panel.getByText('Chat settings', { exact: true }).click();
  const instructions = panel.getByRole('textbox', { name: 'Your instructions for the agent' });
  await instructions.fill('Use pastel colours');
  const limit = panel.getByRole('checkbox', { name: 'Limit changes per request' });
  await limit.check();
  const cap = panel.getByRole('spinbutton', { name: 'Most changes per request' });
  await expect(cap).toHaveValue('24');
  await cap.fill('1');
  await cap.press('Enter');

  // the tower takes two changes; the agent may make one
  const prompt = panel.getByRole('textbox', { name: 'Ask the agent to build something' });
  await prompt.fill('Build a yellow tower');
  await prompt.press('Enter');
  const log = panel.getByRole('log', { name: 'Conversation with the agent' });
  await expect(log).toContainText('The tower could not be built.');
  await expect(log).toContainText('You asked me to: Use pastel colours');
  await expect(page.getByTestId('status-counts')).toHaveText('2 bricks');

  // the user selects what it built and asks about "these", with their view
  await limit.uncheck();
  await expect(cap).toHaveCount(0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Control+a');
  await expect(panel.getByRole('checkbox', { name: 'Selected bricks (2)' })).toBeChecked();
  const view = panel.getByRole('checkbox', { name: 'My view' });
  await view.check();
  await prompt.fill('Paint these blue');
  await prompt.press('Enter');
  await expect(log).toContainText('With 2 selected bricks and your view.');
  await expect(log).toContainText('Looking at the model from your view');
  await expect(log).toContainText('Painting bricks Blue');
  await expect(log).toContainText('Painted the 2 selected bricks blue.');

  // each request is a step to undo: the paint, then the tower
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('status-counts')).toHaveText('2 bricks · 2 selected');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('status-counts')).toHaveText('0 bricks');

  // the settings as they started, for what follows
  await view.uncheck();
  await instructions.fill('');
  await panel.getByRole('button', { name: 'Close the agent' }).click();
  await expect(panel).toHaveCount(0);
});

test('opens a model file handed over by the desktop, as Finder does', async () => {
  const path = join(folder, 'wall.ldr');
  await writeFile(path, WALL);
  await app.evaluate(({ app: electronApp }, file) => electronApp.emit('open-file', { preventDefault: () => undefined }, file), path);
  await expect(page.getByText('Opened “Little Wall”: all 2 parts came in.')).toBeVisible();
  await expect(page.getByTestId('status-counts')).toHaveText('2 bricks');
});

test('carries out commands from the app menu', async () => {
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('help')?.click());
  await expect(page.getByRole('dialog', { name: 'Mouse & keyboard' })).toBeVisible();
  await page.keyboard.press('Escape');
});

test('Help checks for updates even when the start-up check is disabled', async () => {
  const answer = await app.evaluate(async ({ Menu, app, dialog, net }) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById('check-for-updates');
    if (!item) throw new Error('No update menu item');
    const fetch = net.fetch;
    const show = dialog.showMessageBox;
    const version = app.getVersion();
    let request = '';
    try {
      net.fetch = async (url) => {
        request = String(url);
        return Response.json({ tag_name: 'v' + version, html_url: 'https://github.com/xiujunma/brickbench/releases/tag/v' + version });
      };
      const message = await new Promise<string>((resolve) => {
        dialog.showMessageBox = async (...args: [Electron.MessageBoxOptions] | [Electron.BaseWindow, Electron.MessageBoxOptions]) => {
          const options = args.length === 2 ? args[1] : args[0];
          resolve(options.message);
          return { response: 0, checkboxChecked: false };
        };
        item.click();
      });
      return { request, message };
    } finally {
      net.fetch = fetch;
      dialog.showMessageBox = show;
    }
  });
  expect(answer.request).toBe('https://api.github.com/repos/xiujunma/brickbench/releases/latest');
  expect(answer.message).toBe('BrickBench is up to date.');
});

test('says where a saved model went, as the Save dialog chose', async () => {
  const saves = join(folder, 'saves');
  await mkdir(saves);
  // stands in for the person choosing a folder in the Save dialog
  await app.evaluate(({ session }, dir) => {
    session.defaultSession.once('will-download', (_event, item) => item.setSavePath(`${dir}/${item.getFilename()}`));
  }, saves);
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('save')?.click());

  await expect(page.getByText('Saved “little-wall.brickbench.json” in saves.')).toBeVisible();
  await expect(page.getByText('Model saved to your downloads.')).toHaveCount(0);
  expect(JSON.parse(await readFile(join(saves, 'little-wall.brickbench.json'), 'utf8'))).toMatchObject({ format: 'brickbench.model', name: 'Little Wall' });
});

test('says nothing when the save is cancelled', async () => {
  await app.evaluate(({ session }) => {
    session.defaultSession.once('will-download', (_event, item) => item.cancel());
  });
  const toasts = page.locator('.toast');
  const before = await toasts.count();
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('export-ldraw')?.click());
  await page.waitForTimeout(800);
  await expect(page.getByText(/^Saved “little-wall\.ldr”|Exported LDraw file\./)).toHaveCount(0);
  expect(await toasts.count()).toBeLessThanOrEqual(before);
});

// last: Playwright keeps waiting for the navigation the app blocks, which would hold up later tests
test('stays on BrickBench when the page tries to go elsewhere', async () => {
  await page.evaluate(() => {
    window.location.href = 'https://example.com/';
  });
  await page.waitForTimeout(500);
  expect(page.url()).toBe('brickbench://app/index.html');
});
