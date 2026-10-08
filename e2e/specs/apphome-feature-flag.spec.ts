import { expect, test } from '../support/fixtures';
import { mockApphomeFeature } from '../support/apphomeFeature';

for (const scenario of [
  { name: 'missing flag', enabled: undefined, unavailable: false },
  { name: 'disabled flag', enabled: false, unavailable: false },
  { name: 'unavailable GrowthBook', enabled: undefined, unavailable: true },
]) {
  test(`apphome keeps the legacy home with ${scenario.name}`, async ({ page }) => {
    await mockApphomeFeature(page, scenario.enabled, scenario.unavailable);
    await page.goto('/apphome/?application=true&city=karaj');
    await expect(page.locator('[data-apphome-legacy]')).toBeVisible();
    await expect(page.locator('[data-home-search-header]')).toHaveCount(0);
  });
}

test('apphome activates the new home only when the flag is on', async ({ page }) => {
  await mockApphomeFeature(page, true);
  await page.goto('/apphome/?application=true&city=karaj');
  await expect(page.locator('[data-home-search-header]')).toBeVisible();
  await expect(page.locator('[data-apphome-legacy]')).toHaveCount(0);
});
