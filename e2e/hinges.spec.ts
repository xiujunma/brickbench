import { expect, test } from './fixtures';
import { chooseLibraryPart, counts, findSpot, freshEditor, plugNear, savedBricks, viewportCentre } from './helpers';

test.describe('Hinges that fit only their own other half', () => {
  test('puts an articulated joint together in line and swings it about its pin', async ({ page }) => {
    // starts the editor and searches the library twice
    test.slow();
    await freshEditor(page);
    await page.getByRole('button', { name: 'Library', exact: true }).click();
    await expect(page.locator('#library-category')).toBeVisible();

    // the male half: a 2 × 4 plate with a pin standing up beyond its end, on the baseplate
    await chooseLibraryPart(page, '3639');
    const centre = await viewportCentre(page);
    await page.mouse.click(centre.x, centre.y);
    await expect(counts(page)).toHaveText('1 brick');

    // the female half goes on the pin as sets have it: turned half round, in line, on the ground like the male
    await chooseLibraryPart(page, '3640');
    const onPin = await plugNear(page, centre, /Y\s*0(?![\d.])/, 1);
    expect(onPin).not.toBeNull();
    const [male, female] = await savedBricks(page, 2);
    expect(female?.partId).toBe('ldraw:3640');
    expect([female?.m?.[0], female?.m?.[4], female?.m?.[8]].map((v) => Math.round(v ?? 0))).toEqual([-1, 1, -1]);
    // in line: as wide as the male and where it is across, reaching on from its pin, the male's knuckle within its first cells
    expect(female?.x).toBe(male?.x);
    expect((female?.z ?? 0) - (male?.z ?? 0)).toBe(4);

    // selected, R swings it 15° about the pin, which stands upright: it stays flat on the ground
    await page.keyboard.press('Escape');
    await page.keyboard.press('v');
    const overFemale = await findSpot(page, onPin ?? centre, new RegExp(`X${female?.x} Y0 Z${female?.z}(?![\\d.])`));
    expect(overFemale).not.toBeNull();
    await page.mouse.click(overFemale?.x ?? 0, overFemale?.y ?? 0);
    await expect(counts(page)).toContainText('1 selected');
    await page.keyboard.press('r');
    await expect.poll(async () => Math.abs((await savedBricks(page, 2))[1]?.m?.[0] ?? 1)).toBeCloseTo(Math.cos(Math.PI / 12), 6);
    const swung = (await savedBricks(page, 2))[1];
    expect(swung?.m?.[4]).toBeCloseTo(1, 6);
  });
});
