import { expect, test } from '../support/fixtures';
import { SearchPage } from '../pages/search.page';
import { LISTING_TEMPLATES } from '../fixtures/test-data';

test.beforeEach(async ({ page }) => {
  await page.route(/splunk|\/seapi\/stat|clarity\.ms|googletagmanager|mc\.yandex|goftino/, route => route.abort());
});

test('inactive online visit opens the sheet without login, over the original invoice', async ({ page }) => {
  const search = new SearchPage(page);
  await search.gotoListing(LISTING_TEMPLATES.specialtyInCity);
  await search.expectHealthyResults();
  const hrefs = await search.uniqueDoctorLinks();
  const slug = new URL(hrefs[0], 'https://www.paziresh24.com').pathname.split('/')[2];
  await page.route(/drprofile\.paziresh24\.com\/api\/doctors\/[^/]+\/centers(?:\?|$)/, route => route.fulfill({ json: [] }));
  await page.route(/drprofile\.paziresh24\.com\/api\/doctors\/[^/]+\/expertise/, route => route.fulfill({ json: [{ expertise: { name: 'پوست' }, groups: [] }] }));
  await page.route(/\/seapi\/v1\/search\/ir(?:\?|$)/, route => route.fulfill({ json: { search: { result: [
    { id: 'original', type: 'doctor', url: hrefs[0], title: 'پزشک فعلی', actions: [{ title: 'ویزیت آنلاین' }] },
    { id: 'alternative', type: 'doctor', url: hrefs[1], title: 'پزشک پیشنهادی', display_expertise: 'پوست', actions: [{ title: 'ویزیت آنلاین', url: '/factor/v2/x/987' }], rates_count: 1, satisfaction: 90 },
  ] } } }));
  await page.goto(`/factor/v2/${slug}/test-service/`);
  await expect(page.getByText('نوبت‌دهی ویزیت آنلاین این پزشک غیرفعال است.').last()).toBeVisible();
  await expect(page.getByText('پزشک پیشنهادی').first()).toBeVisible();
  await expect(page.getByText('پزشک فعلی')).toHaveCount(0);
  await expect(page.locator('input[type="tel"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'پرداخت و آغاز گفتگو', includeHidden: true })).toBeDisabled();
  if (test.info().project.name === 'desktop') await page.locator('#modal').click({ position: { x: 5, y: 5 } });
  else await page.getByRole('button', { name: 'بستن' }).click();
  await expect(page.getByText('پزشک پیشنهادی').first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/s\/tehran\/dermatology/);
  await page.goForward();
  await expect(page.getByText('پزشک پیشنهادی').first()).toBeVisible();
  await page.getByText('پزشک پیشنهادی').first().click();
  await expect(page).toHaveURL(/\/factor\/v2\/x\/987\//);
});

test('availability API failure stays retryable rather than declaring the doctor inactive', async ({ page }) => {
  await page.route(/drprofile\.paziresh24\.com\/api\/doctors\/[^/]+\/centers(?:\?|$)/, route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/factor/v2/test-doctor/test-service/');
  await expect(page.getByText('وضعیت ویزیت آنلاین پزشک دریافت نشد. دوباره تلاش کنید.')).toBeVisible();
  await expect(page.getByText('نوبت‌دهی ویزیت آنلاین این پزشک غیرفعال است.')).toHaveCount(0);
  await expect(page.locator('input[type="tel"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'تلاش دوباره' })).toBeVisible();
});



