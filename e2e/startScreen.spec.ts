import { devices } from '@playwright/test';
import { expect, test, type Locator, type Page } from './fixtures';
import { autosaved, counts, editorStarted, reloadEditor, viewportCentre } from './helpers';

const startScreen = (page: Page): Locator => page.getByRole('region', { name: 'Where would you like to start?' });
const choice = (page: Page, name: string): Locator => startScreen(page).getByRole('button', { name, exact: true });
const hint = (page: Page): Locator => page.getByRole('note').filter({ hasText: 'baseplate' });

/** A brick, and a part no library has. */
const WALL = '0 Wall\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat\n1 4 200 0 0 1 0 0 0 1 0 0 0 1 no-such-part.dat\n';

/** The editor as someone new to it finds it: freshEditor goes on past the start screen. */
async function firstVisit(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await editorStarted(page);
}

/** Chooses `name` with this text for the file picker, as Open a file does. */
async function openFile(page: Page, name: string, text: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await choice(page, 'Open a file').click();
  await (await chooser).setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
}

/** Whether nothing of `inner` sticks out of `outer`. */
async function isInside(inner: Locator, outer: Locator): Promise<boolean> {
  const [a, b] = [await inner.boundingBox(), await outer.boundingBox()];
  if (!a || !b) return false;
  return a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
}

test.describe('the start screen', () => {
  test('asks what a first visitor came for, and lets them start building', async ({ page }) => {
    // starts the editor twice
    test.slow();
    await firstVisit(page);
    await expect(startScreen(page)).toBeVisible();
    await expect(hint(page)).toBeHidden();

    // the keyboard is there already
    await page.keyboard.press('Tab');
    await expect(choice(page, 'Open a file')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(choice(page, 'Start building')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(startScreen(page)).toBeHidden();
    await expect(hint(page)).toContainText('Click the baseplate to place a Brick 2 × 4.');
    await expect(page.getByRole('main')).toBeFocused();

    const centre = await viewportCentre(page);
    await page.mouse.click(centre.x, centre.y);
    await expect(counts(page)).toHaveText('1 brick');

    // there is something to come back to now
    await autosaved(page, 1);
    await reloadEditor(page);
    await expect(counts(page)).toHaveText('1 brick');
    await expect(startScreen(page)).toBeHidden();
  });

  test('opens the sample to look round', async ({ page }) => {
    await firstVisit(page);
    const sample = choice(page, 'Look round the sample');
    // by the top of a stud, which has slid away from under the pointer by the time it is pressed
    await sample.hover({ position: { x: 210, y: -10 } });
    await sample.evaluate((brick) => Promise.all(brick.getAnimations().map((animation) => animation.finished)));
    await page.mouse.down();
    await page.mouse.up();
    await expect(counts(page)).toHaveText('78 bricks');
    await expect(startScreen(page)).toBeHidden();
    await expect(page.getByRole('main')).toBeFocused();
  });

  test('opens a file, says so while it does, and asks again when it cannot', async ({ page }) => {
    // the parts library takes a while to come over a slow connection
    let letLibraryCome: () => void = () => undefined;
    const libraryComes = new Promise<void>((resolve) => (letLibraryCome = resolve));
    await page.route('**/ldraw/index.json', async (route) => {
      await libraryComes;
      await route.continue();
    });
    await firstVisit(page);

    // nothing chosen after all
    const chooser = page.waitForEvent('filechooser');
    await choice(page, 'Open a file').click();
    await (await chooser).setFiles([]);
    await expect(startScreen(page)).toBeVisible();
    await expect(startScreen(page).getByRole('status')).toBeEmpty();

    await openFile(page, 'notes.json', 'not a model');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(startScreen(page)).toBeVisible();

    await openFile(page, 'wall.ldr', WALL);
    await expect(startScreen(page).getByRole('status')).toHaveText('Opening “wall.ldr”…');
    // nothing else can be chosen meanwhile
    await choice(page, 'Look round the sample').click({ force: true });
    await page.keyboard.press('Escape');
    await expect(startScreen(page)).toBeVisible();

    letLibraryCome();
    const report = page.getByRole('dialog', { name: 'What came in' });
    await expect(report).toBeVisible();
    await expect(startScreen(page)).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(report).toBeHidden();
    await expect(counts(page)).toHaveText('1 brick');
    await expect(page.getByRole('main')).toBeFocused();
  });

  test('goes when someone builds beside it, and does not come back', async ({ page }) => {
    await firstVisit(page);
    const panel = await startScreen(page).boundingBox();
    if (!panel) throw new Error('the start screen has no size');
    // on the baseplate, just below the panel
    await page.mouse.click(panel.x + panel.width / 2, panel.y + panel.height + 24);
    await expect(counts(page)).toHaveText('1 brick');
    await expect(startScreen(page)).toBeHidden();
    await page.keyboard.press('Control+z');
    await expect(counts(page)).toHaveText('0 bricks');
    await expect(startScreen(page)).toBeHidden();
  });

  test('makes way for a part dragged onto it', async ({ page }) => {
    await firstVisit(page);
    const centre = await viewportCentre(page);
    const tile = await page.getByRole('button', { name: /^Brick 2 × 2\b/ }).boundingBox();
    if (!tile) throw new Error('the tile has no size');
    await page.mouse.move(tile.x + tile.width / 2, tile.y + tile.height / 3);
    await page.mouse.down();
    await page.mouse.move(centre.x - 40, centre.y, { steps: 8 });
    await expect(startScreen(page)).toBeHidden();
    await page.mouse.move(centre.x, centre.y, { steps: 4 });
    await page.mouse.up();
    await expect(counts(page)).toHaveText('1 brick');
  });

  test('goes on Escape, or when a part is picked, ready to build', async ({ page }) => {
    // starts the editor twice
    test.slow();
    await firstVisit(page);
    await page.keyboard.press('Escape');
    await expect(startScreen(page)).toBeHidden();
    // Escape in the scene stops building: here it only closes the start screen
    await expect(page.getByRole('button', { name: 'Build', exact: true })).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await editorStarted(page);
    await expect(startScreen(page)).toBeVisible();
    // the part that is chosen to begin with counts as well
    const tile = page.getByRole('button', { name: /^Brick 2 × 4\b/ });
    await tile.click();
    await expect(startScreen(page)).toBeHidden();
    // the keyboard stays where it is in use
    await expect(tile).toBeFocused();
  });

  test('leaves the word to the stage when the 3D view cannot start', async ({ page }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => RenderingContext | null;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type.startsWith('webgl') ? null : getContext.call(this, type, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    await page.goto('/');
    await expect(page.getByRole('alert')).toContainText('The 3D view could not start.');
    await expect(startScreen(page)).toBeHidden();
    await expect(hint(page)).toBeHidden();
    // nobody has chosen anything, so nothing takes the keyboard
    await expect(page.getByRole('main')).not.toBeFocused();
  });

  test('waits for a link to a model, and asks when the link is broken', async ({ page }) => {
    await firstVisit(page, '/#model=1.cutshort');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(startScreen(page)).toBeVisible();
    // the Build tool's key goes on to building, though the tool is chosen already
    await page.keyboard.press('b');
    await expect(startScreen(page)).toBeHidden();
  });
});

test.describe('the start screen on a phone', () => {
  const { userAgent } = devices['iPhone 15'];
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent });

  test('speaks of fingers, not of a mouse or keys', async ({ page }) => {
    await firstVisit(page);
    await expect(startScreen(page)).not.toContainText(/click|mouse|drop|press|key/i);
    await choice(page, 'Start building').tap();
    await expect(hint(page)).toContainText('Tap the baseplate to place a Brick 2 × 4.');
    // the words for other sizes of screen are there too, but not shown
    await expect(hint(page)).not.toContainText(/click|right-drag|on the left/i, { useInnerText: true });

    const centre = await viewportCentre(page);
    await page.touchscreen.tap(centre.x, centre.y);
    await expect(counts(page)).toHaveText('1 brick');
  });

  test('lets an iPhone choose any file, as it greys out .io files otherwise', async ({ page }) => {
    await firstVisit(page);
    const chooser = page.waitForEvent('filechooser');
    await choice(page, 'Open a file').tap();
    expect(await (await chooser).element().getAttribute('accept')).toBe('application/octet-stream');
  });

  test('fits small phones, upright and on their side, with the tools in reach', async ({ page }) => {
    await firstVisit(page);
    for (const size of [
      { width: 390, height: 844 },
      { width: 320, height: 568 },
      { width: 844, height: 390 },
      { width: 667, height: 375 },
    ]) {
      await page.setViewportSize(size);
      const label = `${size.width} × ${size.height}`;
      for (const name of ['Open a file', 'Start building', 'Look round the sample']) {
        await expect(choice(page, name), `${name} at ${label}`).toBeInViewport({ ratio: 1 });
        expect(await isInside(choice(page, name), startScreen(page)), `${name} inside the panel at ${label}`).toBe(true);
      }
      const dock = await page.getByRole('toolbar', { name: 'Tools' }).boundingBox();
      const panel = await startScreen(page).boundingBox();
      expect(panel && dock ? panel.y + panel.height : Infinity, `clear of the tools at ${label}`).toBeLessThanOrEqual(dock?.y ?? 0);
    }
    // they are a way on too, even the one that is chosen to begin with
    await page.getByRole('button', { name: 'Build', exact: true }).tap();
    await expect(startScreen(page)).toBeHidden();
  });
});
