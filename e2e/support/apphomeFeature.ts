import type { Page } from '@playwright/test';

/** Control the real GrowthBook SDK response, rather than bypassing feature evaluation. */
export async function mockApphomeFeature(page: Page, enabled?: boolean, unavailable = false) {
  await page.route('**/api/features/**', route => {
    if (unavailable) return route.abort();
    return route.fulfill({
      json: { features: enabled === undefined ? {} : { 'apphome::new-home': { defaultValue: enabled } } },
      headers: { 'access-control-allow-origin': '*' },
    });
  });
}
