import { test, expect } from '../support/fixtures';
import { LISTING_TEMPLATES } from '../fixtures/test-data';
import { SearchPage } from '../pages/search.page';

test('real profile milestones join route timing and never expose the doctor slug', async ({ page }) => {
  const events: any[] = [];
  await page.addInitScript(() => localStorage.setItem('p24_rum_route_transition', '1'));
  await page.route(/splunk|\/seapi\/stat|clarity\.ms|googletagmanager|mc\.yandex|goftino/, async route => {
    const body = route.request().postDataJSON();
    if (body?.sourcetype === 'profile_readiness' || body?.sourcetype === 'route_transition') events.push(body);
    await route.fulfill({ status: 200, body: '{}' });
  });
  const search = new SearchPage(page);
  await search.gotoListing(LISTING_TEMPLATES.specialtyInCity);
  await search.expectHealthyResults();
  const doctor = page.locator('a[href*="/dr/"]:visible').first();
  const href = await doctor.getAttribute('href');
  await doctor.click();
  await page.waitForURL(/\/dr\//);
  const main = page.locator('main[data-profile-rum-slug]:visible');
  await expect(main.locator('h1')).not.toHaveText('');
  await expect(main.locator('[data-profile-booking-cta]').first()).toBeEnabled();
  await expect.poll(() => events.filter(e => e.sourcetype === 'profile_readiness').length, { timeout: 30_000 }).toBe(2);
  await expect.poll(() => events.some(e => e.sourcetype === 'route_transition' && e.event.to_route === '/dr/[slug]')).toBe(true);
  const readiness = events.filter(e => e.sourcetype === 'profile_readiness').map(e => e.event);
  expect(readiness.map(e => e.milestone).sort()).toEqual(['booking_cta_ready', 'profile_content_ready']);
  const route = events.find(e => e.sourcetype === 'route_transition' && e.event.to_route === '/dr/[slug]').event;
  for (const event of readiness) {
    expect(event.transition_id).toBe(route.transition_id);
    expect(event.elapsed_ms).toBeGreaterThanOrEqual(0);
    expect(Object.keys(event).sort()).toEqual(['build_id', 'connection', 'device', 'elapsed_ms', 'event_group', 'event_type', 'from_route', 'is_application', 'milestone', 'to_route', 'transition_id'].sort());
    expect(JSON.stringify(event)).not.toContain(decodeURIComponent(href!.split('/dr/')[1].split('/')[0]));
  }
});
