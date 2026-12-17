import { expect, test } from './fixtures';
import { chooseLibraryPart, counts, freshEditor, savedBricks, spotsAround, viewportCentre } from './helpers';

test.describe('Ball joints', () => {
  test('snaps a towball into its socket; T leans it 15° at a time, ⇧T the other way, and Y to the side', async ({ page }) => {
    // starts the editor and searches the library twice
    test.slow();
    await freshEditor(page);
    await page.getByRole('button', { name: 'Library', exact: true }).click();
    await expect(page.locator('#library-category')).toBeVisible();
    const hint = page.locator('.status-hint');

    // a 2 × 2 plate with a towball socket, on the baseplate
    await chooseLibraryPart(page, '3730');
    const centre = await viewportCentre(page);
    await page.mouse.click(centre.x, centre.y);
    await expect(counts(page)).toHaveText('1 brick');

    // a 2 × 2 plate with a towball snaps into it, straight out of the socket: the hint says T leans it
    await chooseLibraryPart(page, '3731');
    let spot: { x: number; y: number } | null = null;
    for (const at of spotsAround(centre, 120)) {
      await page.mouse.move(at.x, at.y);
      const hinted = (await page.evaluate(() => document.querySelector('.status-hint')?.textContent)) ?? '';
      if (hinted.includes('lean (0°)') && !hinted.includes('No room')) {
        spot = at;
        break;
      }
    }
    expect(spot).not.toBeNull();
    if (!spot) return;
    const steps: readonly (readonly [string, string])[] = [
      ['t', 'lean (15°)'],
      ['t', 'lean (30°)'],
      ['Shift+T', 'lean (15°)'],
      ['Shift+T', 'lean (0°)'],
      // past straight, the other way
      ['Shift+T', 'lean (-15°)'],
      ['t', 'lean (0°)'],
      ['t', 'lean (15°)'],
      // Y to the side, either way, and back to straight
      ['y', 'to the side (15°)'],
      ['Shift+Y', 'to the side (0°)'],
      ['Shift+Y', 'to the side (-15°)'],
      ['y', 'to the side (0°)'],
    ];
    for (const [key, shown] of steps) {
      await page.keyboard.press(key);
      await expect(hint).toContainText(shown);
    }
    await page.mouse.click(spot.x, spot.y);
    await expect(counts(page)).toHaveText('2 bricks');

    // it went on leaning 15° from level, plugged in
    const [, ball] = await savedBricks(page, 2);
    expect(ball?.partId).toBe('ldraw:3731');
    expect(ball?.m?.[4]).toBeCloseTo(Math.cos(Math.PI / 12), 6);
  });
});
