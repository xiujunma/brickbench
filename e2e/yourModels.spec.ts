import { expect, test, type Locator, type Page } from './fixtures';
import { autosaved, counts, freshEditor, reloadEditor, viewportCentre } from './helpers';

const nameBox = (page: Page): Locator => page.getByRole('textbox', { name: 'Model name' });

async function rename(page: Page, name: string): Promise<void> {
  await nameBox(page).fill(name);
  await page.keyboard.press('Enter');
}

/** Places bricks clear of each other, `across` studs' worth of screen from the middle. */
async function place(page: Page, ...across: readonly number[]): Promise<void> {
  const centre = await viewportCentre(page);
  for (const x of across) await page.mouse.click(centre.x + x, centre.y + x / 3);
}

async function openYourModels(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('menuitem', { name: 'Your models…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Your models', exact: true });
  await expect(dialog.getByRole('listitem').first()).toBeVisible();
  return dialog;
}

const card = (dialog: Locator, name: string): Locator => dialog.getByRole('listitem', { name, exact: true });

test.describe('your models', () => {
  test('are all kept, to open, duplicate and delete', async ({ page }) => {
    // starts the editor three times
    test.slow();
    await freshEditor(page);
    // nothing asks before a model is replaced, as none is lost
    const asked: string[] = [];
    page.on('dialog', (dialog) => {
      asked.push(dialog.message());
      void dialog.accept();
    });
    await place(page, 0);
    await rename(page, 'Castle');
    await page.getByRole('button', { name: 'File' }).click();
    await page.getByRole('menuitem', { name: 'New model' }).click();
    await expect(counts(page)).toHaveText('0 bricks');
    await expect(page.getByText('“Castle” is saved in File › Your models.')).toBeVisible();
    await place(page, 0, 160);
    await rename(page, 'Boat');
    await expect(counts(page)).toHaveText('2 bricks');

    // closed right after a change, and opened again
    await reloadEditor(page);
    await expect(nameBox(page)).toHaveValue('Boat');
    await expect(counts(page)).toHaveText('2 bricks');
    let dialog = await openYourModels(page);
    await expect(dialog.getByRole('listitem')).toHaveCount(2);
    await expect(card(dialog, 'Boat')).toContainText('Open now');
    await expect(card(dialog, 'Boat').locator('img')).toBeVisible();
    await expect(card(dialog, 'Castle').locator('img')).toBeVisible();

    await card(dialog, 'Castle').getByRole('button', { name: 'Open' }).click();
    await expect(dialog).toBeHidden();
    await expect(nameBox(page)).toHaveValue('Castle');
    await expect(counts(page)).toHaveText('1 brick');
    expect(asked).toEqual([]);

    dialog = await openYourModels(page);
    await card(dialog, 'Castle').getByRole('button', { name: 'Duplicate' }).click();
    await expect(card(dialog, 'Castle copy')).toContainText('1 brick');
    await card(dialog, 'Boat').getByRole('button', { name: 'Delete Boat' }).click();
    await expect(card(dialog, 'Boat')).toHaveCount(0);
    expect(asked).toEqual([expect.stringContaining('Delete “Boat”?')]);
    await page.keyboard.press('Escape');

    await reloadEditor(page);
    await expect(nameBox(page)).toHaveValue('Castle');
    dialog = await openYourModels(page);
    await expect(dialog.getByRole('listitem')).toHaveCount(2);
    await expect(card(dialog, 'Boat')).toHaveCount(0);
  });

  test('keep both when two tabs change the same one', async ({ page, context }) => {
    // starts the editor twice
    test.slow();
    await freshEditor(page);
    await place(page, 0);
    await rename(page, 'Castle');
    await autosaved(page, 1);
    const other = await context.newPage();
    await freshEditor(other);
    await expect(nameBox(other)).toHaveValue('Castle');

    await page.bringToFront();
    await place(page, 160, -160);
    await autosaved(page, 3);
    await other.bringToFront();
    await place(other, 160);
    await expect(nameBox(other)).toHaveValue('Castle copy');
    await expect(other.getByText(/^“Castle” was changed in another tab too/)).toBeVisible();
    const dialog = await openYourModels(other);
    await expect(card(dialog, 'Castle')).toContainText('3 bricks');
    await expect(card(dialog, 'Castle copy')).toContainText('2 bricks');
    await expect(nameBox(page)).toHaveValue('Castle');
  });
});
