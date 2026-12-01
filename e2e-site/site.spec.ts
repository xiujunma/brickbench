import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ANALYTICS_ID } from '../site/lib/config';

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

/** Where the page keeps the visitor's answer to the cookie banner (site/client/consent.ts). */
const CONSENT_KEY = 'brickbench.analytics-consent';

/** Visits as someone who already answered the cookie banner, so it stays out of the way. */
async function answerCookiesBeforehand(page: Page): Promise<void> {
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ choice: 'denied', at: Date.now() })), CONSENT_KEY);
}

/**
 * Serves the test site at its real address, https://brickbench.app, where Google
 * Analytics may start, with Google's tag swapped for an empty script. Returns
 * how many times a page has loaded the tag.
 */
async function asBrickbenchApp(context: BrowserContext, baseURL: string | undefined): Promise<() => number> {
  let tagLoads = 0;
  await context.route('https://brickbench.app/**', async (route) => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({ response: await context.request.get(`${baseURL}${pathname}${search}`, { maxRedirects: 0 }) });
  });
  await context.route('https://www.googletagmanager.com/**', async (route) => {
    tagLoads += 1;
    await route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  });
  return () => tagLoads;
}

/** Google's switch that stops its tag sending anything from the page. */
function analyticsStopped(page: Page): Promise<unknown> {
  return page.evaluate((key) => (window as unknown as Record<string, unknown>)[key], `ga-disable-${ANALYTICS_ID}`);
}

/** Google Analytics' cookies on brickbench.app, as a page might have left them. */
const LEFTOVER_COOKIES = ['_ga', `_ga_${ANALYTICS_ID.replace(/^G-/, '')}`].map((name) => ({ name, value: '1', domain: '.brickbench.app', path: '/' }));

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

  test('leaves room for a finger on a phone: every header and footer link is at least 24px tall', async ({ page }) => {
    await answerCookiesBeforehand(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const targets = await page.evaluate(() =>
      [...document.querySelectorAll('.site-nav a, .site-footer a:not(.brand), .site-footer button:not([hidden])')].map((element) => ({
        name: element.textContent?.trim() ?? '',
        height: element.getBoundingClientRect().height,
      })),
    );
    expect(targets.length).toBeGreaterThan(10);
    for (const { name, height } of targets) expect(height, name).toBeGreaterThanOrEqual(24);
  });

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
    await answerCookiesBeforehand(page);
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

test.describe('the cookie banner', () => {
  test('asks on the first visit, keeps the answer from page to page, and never loads Google here', async ({ page }) => {
    const elsewhere: string[] = [];
    page.on('request', (request) => {
      if (!request.url().startsWith('http://127.0.0.1:')) elsewhere.push(request.url());
    });
    await page.goto('/');
    const banner = page.getByRole('region', { name: 'Cookies on brickbench.app' });
    await expect(banner).toBeVisible();
    // it lies over the page rather than in it, so nothing under it moves when it shows
    expect(await banner.evaluate((element) => getComputedStyle(element).position)).toBe('fixed');
    await banner.getByRole('button', { name: 'Accept analytics cookies' }).click();
    await expect(banner).toBeHidden();
    await page.goto('/features/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Everything in the workshop.');
    await expect(banner).toBeHidden();
    const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), CONSENT_KEY)) ?? '{}') as Record<string, unknown>;
    expect(saved['choice']).toBe('granted');
    // Google Analytics starts on brickbench.app only, so the accepted answer loads nothing here
    expect(elsewhere).toEqual([]);
  });

  test('can be answered again from the foot of any page, and gives the focus back', async ({ page }) => {
    await page.goto('/privacy/');
    const banner = page.getByRole('region', { name: 'Cookies on brickbench.app' });
    await banner.getByRole('button', { name: 'Reject analytics cookies' }).click();
    await expect(banner).toBeHidden();
    const settings = page.getByRole('button', { name: 'Cookie settings' });
    await settings.click();
    await expect(banner).toBeVisible();
    await expect(banner).toBeFocused();
    await banner.getByRole('button', { name: 'Accept analytics cookies' }).click();
    await expect(banner).toBeHidden();
    await expect(settings).toBeFocused();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(banner).toBeHidden();
  });

  test('lets Google Analytics start on brickbench.app only after Accept, and stops it and its cookies after Reject', async ({ page, context, baseURL }) => {
    const tagLoads = await asBrickbenchApp(context, baseURL);
    const cookieNames = async (): Promise<string[]> => (await context.cookies('https://brickbench.app')).map((cookie) => cookie.name);
    await context.addCookies(LEFTOVER_COOKIES);
    await page.goto('https://brickbench.app/');
    const banner = page.getByRole('region', { name: 'Cookies on brickbench.app' });
    await expect(banner).toBeVisible();
    // without an answer: nothing from Google, and cookies it left before are deleted
    await expect.poll(cookieNames).toEqual([]);
    await page.goto('https://brickbench.app/features/');
    await expect(banner).toBeVisible();
    expect(tagLoads()).toBe(0);

    await banner.getByRole('button', { name: 'Accept analytics cookies' }).click();
    await expect.poll(tagLoads).toBe(1);
    await page.goto('https://brickbench.app/download/');
    await expect.poll(tagLoads).toBe(2);
    expect(await analyticsStopped(page)).toBe(false);

    await context.addCookies(LEFTOVER_COOKIES);
    await page.getByRole('button', { name: 'Cookie settings' }).click();
    await banner.getByRole('button', { name: 'Reject analytics cookies' }).click();
    expect(await analyticsStopped(page)).toBe(true);
    await expect.poll(cookieNames).toEqual([]);
    await page.goto('https://brickbench.app/agents/');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(tagLoads()).toBe(2);
  });

  test('passes a Reject in one tab on to the others', async ({ context, baseURL }) => {
    await asBrickbenchApp(context, baseURL);
    const first = await context.newPage();
    await first.goto('https://brickbench.app/');
    await first.getByRole('button', { name: 'Accept analytics cookies' }).click();
    const second = await context.newPage();
    await second.goto('https://brickbench.app/features/');
    expect(await analyticsStopped(second)).toBe(false);
    await first.getByRole('button', { name: 'Cookie settings' }).click();
    await first.getByRole('button', { name: 'Reject analytics cookies' }).click();
    await expect.poll(() => analyticsStopped(second)).toBe(true);
  });

  test('closes with Escape once brought back from Cookie settings, keeping the answer', async ({ page }) => {
    await answerCookiesBeforehand(page);
    await page.goto('/download/');
    const settings = page.getByRole('button', { name: 'Cookie settings' });
    await settings.click();
    const banner = page.getByRole('region', { name: 'Cookies on brickbench.app' });
    await expect(banner).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(banner).toBeHidden();
    await expect(settings).toBeFocused();
  });

  test('keeps whatever has the keyboard focus clear of it', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');
    const banner = page.locator('#consent');
    await expect(banner).toBeVisible();
    const bannerTop = (await banner.boundingBox())?.y ?? 0;
    for (let press = 1; press <= 30; press += 1) {
      await page.keyboard.press('Tab');
      const focused = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body || element.closest('#consent')) return null;
        return { name: element.textContent?.trim().slice(0, 40), top: element.getBoundingClientRect().top };
      });
      if (focused) expect(focused.top, `Tab ${press}: ${focused.name}`).toBeLessThan(bannerTop);
    }
  });

  test('stays out of the way of visitors who answered before', async ({ page }) => {
    await answerCookiesBeforehand(page);
    await page.goto('/download/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Cookies on brickbench.app' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Cookie settings' })).toBeVisible();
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
