import { existsSync } from 'node:fs';
import { expect, test, type Page } from './fixtures';
import { STARTUP_MS, autosaved, counts, editorStarted, freshEditor, viewportCentre } from './helpers';

const PHONE = { viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true };

/** Copied from the app on 23 December 2026: links that were sent have to go on working. */
const TOWER =
  '/#build=1.lZLBboMwDIZfpfLZrZIAoeS6N9h2mzgElq5RgVRJVlgr3n0idC0ITesUyZItf_4d2xfYGVtLDwIKq8tDoZpyv6nNu6oA4aSs06YBQREaWSsQ8GpaZVet9vuVXFljdoDglPe6-XAgLlBIp46V9OpFnxWIiOE99GQqY0GwHkcxB-LtAkdpb_Jr1sWAUI6JMUIHgiB8BXsO1oIgPf4PY49gdIJFj6stsaVa-P06nmHTLvkfcuzOsYDRgKUBo79gtKMTuWTC0XEqP2COoBvn7WfptWnCFp1Xx3E7t0URpPmgcQswjOaBHEE6p-qiGgY_lL26Wo21rif0fL2apUY8L5jMXZ4jnLRqh2Y2nGSMpDzLyJbQlCa4JpuEpDyNyJYlnG9JluAyLe-H138D.218.36.6c';

/** A 2 × 4 brick with three parts of the LDraw library on it. */
const LIBRARY_PARTS =
  '/#build=1.jc09C8IwEMbxryLPfIpNa9FbXd0cxSGpUYNtI5fgW-l3Fy2-IYjLDcf97t9g7aXSEQwjrtgZWxfbQeVXtgThYCU4X4MTQq0rC8bMGdFy7u21xABCsDG6ehPADYwOdl_qaOfuYsGpotdq6ksvYNVSFwrgRYPbl0e6r04ZCEV3mBFO4CHhfJ-X-xTwsKUnK1eij5xOsuTlkjeX_nTZaDx5c11Q_QHTXOXmS3bJ_EMu2ys.218.36.6b';

const step = (page: Page) => page.getByRole('status');
const next = (page: Page) => page.getByRole('button', { name: 'Next' });
const parts = (page: Page) => page.getByRole('list', { name: 'Parts for this step' }).getByRole('listitem');
const copied = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** Opens a build-along link that this browser has not begun on, and waits for its cover. */
async function openBuild(page: Page, link: string): Promise<void> {
  await page.goto(link);
  await expect(page.getByRole('button', { name: 'Start building' })).toBeVisible({ timeout: STARTUP_MS });
}

/** Starts the page again, as phones do when they run short of memory: it comes back to the step it was at. */
async function reloadAt(page: Page, title: string): Promise<void> {
  await page.reload();
  await expect(step(page)).toHaveText(title, { timeout: STARTUP_MS });
}

test.describe('build-along links', () => {
  test('copies a link that shows the model step by step on a phone', async ({ page, browser }) => {
    // starts the editor, then the build in another browser, twice
    test.slow();
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await freshEditor(page);
    await page.getByRole('button', { name: 'File' }).click();
    await page.getByRole('menuitem', { name: 'Open sample cottage' }).click();
    await expect(counts(page)).toHaveText('78 bricks');

    await page.getByRole('button', { name: 'File' }).click();
    await page.getByRole('menuitem', { name: 'Copy build-along link' }).click();
    await expect(page.getByText('Build-along link copied.')).toBeVisible();
    expect(await copied(page)).toMatch(/\/#build=1\.[A-Za-z0-9_-]+\.\d+\.\d+\.6b$/);

    // from the instructions, with the steps chosen there; the dialog lies over the toasts, so it says so itself
    await page.getByRole('button', { name: 'Instructions' }).click();
    const dialog = page.getByRole('dialog', { name: 'Building instructions' });
    await dialog.getByRole('button', { name: 'As you built it' }).click();
    await dialog.getByRole('button', { name: '10', exact: true }).click();
    const planned = Number(/^(\d+) steps/.exec((await page.getByTestId('instructions-summary').textContent()) ?? '')?.[1]);
    await dialog.getByRole('button', { name: 'Copy build-along link' }).click();
    await expect(dialog.getByRole('status')).toContainText('Build-along link copied.');
    const link = await copied(page);
    expect(link).toMatch(/\.10a$/);
    // one 3D view at a time: they share a graphics card, or a processor on CI
    await page.close();

    const elsewhere = await browser.newContext(PHONE);
    try {
      const phone = await elsewhere.newPage();
      await openBuild(phone, link);
      await expect(phone.getByRole('heading', { name: 'Garden cottage' })).toBeVisible();
      await expect(phone.getByText(`78 parts · ${planned} steps`)).toBeVisible();
      await expect(phone.getByRole('list', { name: 'Parts you need' }).getByRole('listitem').first()).toBeVisible();
      await phone.getByRole('button', { name: 'Start building' }).tap();
      await expect(step(phone)).toHaveText(`Step 1 of ${planned}`);
      await expect(parts(phone).first()).toBeVisible();
      await next(phone).tap();
      await next(phone).tap();
      await expect(step(phone)).toHaveText(`Step 3 of ${planned}`);

      await reloadAt(phone, `Step 3 of ${planned}`);

      // opened again later, it offers to go on from there
      await phone.close();
      const later = await elsewhere.newPage();
      await later.goto(link);
      await expect(later.getByRole('button', { name: 'Start again' })).toBeVisible({ timeout: STARTUP_MS });
      await later.getByRole('button', { name: 'Go on from step 3' }).tap();
      await expect(step(later)).toHaveText(`Step 3 of ${planned}`);
    } finally {
      await elsewhere.close();
    }
  });
});

test.describe('building along on a phone', () => {
  test.use(PHONE);

  test("follows the maker's own steps, then opens a copy beside the visitor's own model", async ({ page }) => {
    // the editor, the build, then the editor again
    test.slow();
    await freshEditor(page);
    const centre = await viewportCentre(page);
    await page.touchscreen.tap(centre.x, centre.y);
    await autosaved(page, 1);

    await openBuild(page, TOWER);
    await expect(page.getByRole('heading', { name: 'Tower with a roof' })).toBeVisible();
    await expect(page.getByText('7 parts · 6 steps')).toBeVisible();
    // which scrolls the parts, and starts nothing
    await page.keyboard.press('PageDown');
    await expect(page.getByRole('button', { name: 'Start building' })).toBeVisible();
    await page.getByRole('button', { name: 'Start building' }).tap();
    await expect(step(page)).toHaveText('Step 1 of 6');
    await expect(parts(page)).toHaveText(['2×Brick 2 × 4Red']);

    // the roof is built on its own, then added
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(step(page)).toHaveText('Step 3 of 6: Roof');
    await page.keyboard.press('ArrowLeft');
    await expect(step(page)).toHaveText('Step 2 of 6');
    await page.getByRole('slider', { name: 'Step' }).fill('6');
    await expect(step(page)).toHaveText('Step 6 of 6: Add the Roof');
    await expect(page.getByText('put the Roof you just built in place')).toBeVisible();

    await page.getByRole('button', { name: 'Finish' }).tap();
    await expect(page.getByRole('heading', { name: 'Finished!' })).toBeFocused();
    await page.getByRole('button', { name: 'Build it again' }).tap();
    await expect(step(page)).toHaveText('Step 1 of 6');
    await page.getByRole('button', { name: 'Overview' }).tap();
    await expect(page.getByRole('heading', { name: 'Tower with a roof' })).toBeFocused();
    await page.getByRole('button', { name: 'Make your own version of this model' }).tap();

    await editorStarted(page);
    await expect(counts(page)).toHaveText('7 bricks', { timeout: STARTUP_MS });
    await expect(page.getByText('“Untitled model” is saved in File › Your models.')).toBeVisible();
    expect(new URL(page.url()).hash).toBe('');
  });

  test('says when a link was cut short, and leads to the editor', async ({ page }) => {
    await page.goto(TOWER.slice(0, -12));
    await expect(page.getByRole('heading', { name: 'This model could not be opened' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('cut short');
    await page.getByRole('link', { name: 'Go to BrickBench' }).tap();
    await editorStarted(page);
  });

  test('draws the model and the parts again after the phone took the graphics memory away', async ({ page }) => {
    await page.addInitScript(() => {
      const made: WebGL2RenderingContext[] = [];
      const getContext = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, ...args: unknown[]) => RenderingContext | null;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
        const context = getContext.apply(this, args);
        if (context instanceof WebGL2RenderingContext && !made.includes(context)) made.push(context);
        return context;
      } as typeof HTMLCanvasElement.prototype.getContext;
      Object.assign(window, { takeGraphicsAway: () => made.map((context) => context.getExtension('WEBGL_lose_context')?.loseContext()).length });
    });
    await openBuild(page, TOWER);
    await page.getByRole('button', { name: 'Start building' }).tap();
    // straight to this step, so the pictures of the parts to come are not made yet
    await reloadAt(page, 'Step 1 of 6');
    await expect(parts(page).locator('img')).toBeVisible();
    await expect(page.locator('canvas.viewport-canvas')).toBeVisible();

    await page.locator('canvas.viewport-canvas').evaluate((canvas) => canvas.setAttribute('data-old', ''));
    expect(await page.evaluate(() => (window as unknown as { takeGraphicsAway: () => number }).takeGraphicsAway())).toBeGreaterThan(1);
    // drawing starts over, as it did when the page opened
    await expect(page.locator('canvas.viewport-canvas:not([data-old])')).toBeVisible({ timeout: STARTUP_MS });
    await expect(page.locator('canvas[data-old]')).toHaveCount(0);

    await next(page).tap();
    const picture = parts(page).locator('img');
    await expect(picture).toBeVisible({ timeout: STARTUP_MS });
    const drawn = await picture.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const paper = new OffscreenCanvas(32, 32).getContext('2d')!;
      paper.drawImage(img, 0, 0, 32, 32);
      return paper.getImageData(0, 0, 32, 32).data.some((value, i) => i % 4 === 3 && value > 0);
    });
    expect(drawn).toBe(true);
  });

  test('opens a build with library parts once they can be reached', async ({ page }) => {
    // shapes are tried three times before they count as lost
    test.slow();
    test.skip(!existsSync('public/ldraw/index.json'), 'run `bun run ldraw` to build the library');
    let blocked = '/ldraw/';
    await page.route('**/ldraw/**', (route) => (blocked && route.request().url().includes(blocked) ? route.abort() : route.continue()));
    await page.goto(LIBRARY_PARTS);
    await expect(page.getByRole('alert')).toContainText('Check your connection');
    blocked = '/ldraw/parts/';
    await page.getByRole('button', { name: 'Try again' }).tap();

    // drawn as boxes, on the list too, until their shapes come
    await expect(page.getByText('4 parts · 1 step')).toBeVisible({ timeout: STARTUP_MS });
    await expect(page.getByRole('alert')).toContainText('shown as plain boxes');
    const picture = page.getByRole('listitem').filter({ hasText: 'Cone 1 × 1' }).locator('img');
    await expect(picture).toBeVisible();
    const box = (await picture.getAttribute('src')) ?? '';
    blocked = '';
    await page.getByRole('button', { name: 'Try again' }).tap();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(picture).not.toHaveAttribute('src', box);
  });
});
