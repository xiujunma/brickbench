import { expect, test, type Page } from '@playwright/test';

const PAGES = ['/', '/features/', '/agents/', '/download/', '/privacy/'];

/** Fails the test on anything the page logs as an error, a broken security policy among them. */
function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

test.describe('every page', () => {
  for (const width of [320, 768, 1024, 1440]) {
    test(`fits a ${width}px window without scrolling sideways, and logs no errors`, async ({ page }) => {
      const errors = watchConsole(page);
      await page.setViewportSize({ width, height: 900 });
      for (const path of PAGES) {
        await page.goto(path);
        await expect(page.locator('h1')).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${path} at ${width}px`).toBe(0);
      }
      expect(errors).toEqual([]);
    });
  }

  test('can be reached from the header, which marks the page you are on', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Site' });
    for (const [name, path, heading] of [
      ['Features', '/features/', 'Everything in the workshop.'],
      ['AI agents', '/agents/', 'Build with an AI agent.'],
      ['Download', '/download/', 'Download BrickBench.'],
    ] as const) {
      await nav.getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page');
    }
    await page.getByRole('link', { name: 'BrickBench', exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Build brick models in your browser.');
  });
});

test.describe('the home page', () => {
  test('leads into the app, and to the desktop app before its first release', async ({ page }) => {
    await page.goto('/');
    const hero = page.locator('.hero');
    await expect(hero.getByRole('link', { name: 'Build in your browser' })).toHaveAttribute('href', 'https://app.brickbench.app');
    await expect(hero.getByRole('link', { name: 'Get the desktop app' })).toHaveAttribute('href', '/download/');
    await expect(hero.getByRole('img', { name: /The BrickBench editor/ })).toBeVisible();
  });

  test('plays the time-lapse once it is in view, and leaves it to the visitor once they pause it', async ({ page }) => {
    await page.goto('/');
    const video = page.locator('video[data-autoplay]');
    expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
    await video.scrollIntoViewIfNeeded();
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(false);
    await video.evaluate((element: HTMLVideoElement) => element.pause());
    await page.mouse.wheel(0, 2000);
    await video.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
  });

  test('never starts the video for a visitor who prefers less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const video = page.locator('video[data-autoplay]');
    await video.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
    await expect(video).toHaveAttribute('controls', '');
  });
});

test.describe('the AI agents page', () => {
  test('copies the command that adds BrickBench to Claude Code', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/agents/');
    // found by its place, not its name, which changes to "Copied"
    const copy = page.locator('.code-block .copy-button');
    await expect(copy).toHaveText('Copy');
    await copy.click();
    await expect(copy).toHaveText('Copied');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/^claude mcp add brickbench -e ELECTRON_RUN_AS_NODE=1 -- \/Applications\/BrickBench\.app/);
    await expect(copy).toHaveText('Copy', { timeout: 5000 });
  });

  test('keeps its section links in reach while you read', async ({ page }) => {
    await page.goto('/agents/');
    const sections = page.getByRole('navigation', { name: 'On this page' });
    await sections.getByRole('link', { name: 'Privacy' }).click();
    await expect(page).toHaveURL(/#privacy$/);
    await expect(page.getByRole('heading', { name: 'Your login stays yours.' })).toBeInViewport();
    await expect(sections).toBeInViewport();
  });
});

test.describe('addresses with no page', () => {
  test('answer 404 with a page that leads on', async ({ page }) => {
    const response = await page.goto('/no-such-page/');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('No page here.');
    await expect(page.getByRole('link', { name: 'Build in your browser' }).first()).toBeVisible();
  });
});
