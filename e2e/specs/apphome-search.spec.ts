import { expect, test } from '../support/fixtures';
import { mockApphomeFeature } from '../support/apphomeFeature';

test('home embeds city search, keeps controls sticky and filters without leaving home', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Installed mobile layout');
  await mockApphomeFeature(page, true);
  await page.goto('/apphome/?application=true&city=tehran&category=doctor');
  const results = page.locator('[data-home-search-results]');
  await expect(results.locator('a[href*="/dr/"]').first()).toBeVisible({ timeout: 60000 });
  expect(await results.locator('a[href*="/dr/"]').count()).toBeGreaterThan(1);
  await expect(page.getByText('تهران', { exact: true }).first()).toBeVisible();
  await results.locator('a[href*="/dr/"]').nth(4).scrollIntoViewIfNeeded();
  await expect.poll(async () => page.locator('[data-home-search-header]').evaluate(el => el.getBoundingClientRect().top)).toBe(0);
  const headerBottom = await page.locator('[data-home-search-header]').evaluate(el => el.getBoundingClientRect().bottom);
  const filterTop = await page.locator('[data-home-search-filters]').evaluate(el => el.getBoundingClientRect().top);
  expect(Math.abs(filterTop - headerBottom)).toBeLessThan(2);
  await page.getByText('خوش برخورد', { exact: true }).first().click();
  await page.waitForURL(/good_behave_doctor=true/, { timeout: 30000 });
  expect(new URL(page.url()).pathname).toMatch(/^/apphome/?$/);
  expect(new URL(page.url()).searchParams.get('application')).toBe('true');
  expect(new URL(page.url()).searchParams.get('city')).toBe('tehran');
  await expect(results.locator('a[href*="/dr/"]').first()).toBeVisible({ timeout: 60000 });
  await page.goBack();
  await expect.poll(() => new URL(page.url()).searchParams.get('good_behave_doctor')).toBeNull();
  await expect(results.locator('a[href*="/dr/"]').first()).toBeVisible({ timeout: 60000 });
});
