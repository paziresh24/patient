import type { Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';

/**
 * باکسِ جستجوی صفحهٔ سرچ (پلاسمیک) دیگر روی هر تغییرِ مسیر از نو ساخته نمی‌شود، فقط وقتی «متن» یا «شهر»
 * عوض شود (`key` در `src/pages/s/[[...params]].tsx`؛ docs/performance.md §۳.۱۴). این تست‌ها دو چیز را
 * قفل می‌کنند: (۱) رفتارِ دیدنیِ باکس بعد از هر مسیرِ واقعیِ کاربر همان قبلی است (متنِ input، بسته‌شدنِ لیستِ
 * پیشنهاد و دیالوگِ شهر، برچسبِ شهر)؛ (۲) remountِ بی‌مورد برنگشته است.
 * فقط موبایل؛ رویدادهای آماری بلاک می‌شوند.
 */

const ANALYTICS = /splunk|\/seapi\/stat|clarity\.ms|googletagmanager|mc\.yandex|goftino/;
const LISTING = '/s/tehran/cardiovascular/';
const BOX = '[data-fragment-component="SearchInput"]';

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!isMobile, 'فقط موبایل');
  await page.route(ANALYTICS, route => route.abort());
});

const mainInput = (page: Page) => page.locator('input[name="searchInput"]').first();
/** Plasmic renders the suggestion layer only while focused: the second input is its own. */
const overlayInput = (page: Page) => page.locator('input[name="searchInput"]').nth(1);

async function openListing(page: Page, url = LISTING) {
  await page.goto(url, { waitUntil: 'load' });
  await expect(mainInput(page)).toBeVisible();
  // let hydration and the first results settle so later route changes are user-like
  await page.waitForTimeout(3000);
}

/** Marks the current input element; true while the very same element is still in the document. */
const markInput = (page: Page) => page.evaluate(() => ((document.querySelector('input[name="searchInput"]') as any).__kept = true));
const inputWasKept = (page: Page) => page.evaluate(() => !!(document.querySelector('input[name="searchInput"]') as any)?.__kept);

test.describe('باکس جستجو بعد از تغییر مسیر', () => {
  test('متن + Enter: آدرس و مقدار input درست، لیست پیشنهاد بسته', async ({ page }) => {
    await openListing(page);
    await mainInput(page).tap();
    await page.keyboard.type('قلب', { delay: 50 });
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/[?&]text=/);
    await expect(mainInput(page)).toHaveValue('قلب');
    await expect(overlayInput(page)).toHaveCount(0);
  });

  test('انتخابِ یک پیشنهاد: متنِ او در input می‌نشیند و لیست بسته می‌شود', async ({ page }) => {
    await openListing(page);
    await mainInput(page).tap();
    await page.keyboard.type('قلب', { delay: 50 });
    const item = page.getByText('قلب اطفال', { exact: true }).first();
    await expect(item).toBeVisible({ timeout: 15_000 });
    await item.tap();
    await expect(page).toHaveURL(/text=/);
    await expect(mainInput(page)).toHaveValue('قلب اطفال');
    await expect(overlayInput(page)).toHaveCount(0);
  });

  test('دیالوگِ شهر: «همه شهرها» دیالوگ را می‌بندد و برچسب و آدرس عوض می‌شود', async ({ page }) => {
    await openListing(page);
    await page.locator(BOX).getByText('تهران', { exact: true }).first().tap();
    const dialog = page.locator('[role=dialog]');
    await expect(dialog).toBeVisible();
    await dialog.getByText('همه شهرها').first().tap();
    await expect(page).toHaveURL(/\/s\/ir\//);
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(BOX).getByText('همه شهر ها')).toBeVisible();
  });

  test('متن در آدرس عوض شود: مقدار input هم عوض می‌شود', async ({ page }) => {
    await openListing(page);
    await expect(mainInput(page)).toHaveValue('');
    await page.evaluate(() => (window as any).next.router.push('/s/tehran/cardiovascular/?text=%D9%82%D9%84%D8%A8'));
    await expect(mainInput(page)).toHaveValue('قلب');
  });

  test('فیلترِ shallow و دستهٔ دیگر: باکس از نو ساخته نمی‌شود (هزینه‌ی remount برنگشته)', async ({ page }) => {
    await openListing(page, `${LISTING}?text=%D9%82%D9%84%D8%A8`);
    await markInput(page);
    await page.evaluate(() =>
      (window as any).next.router.push(`/s/tehran/cardiovascular/?text=%D9%82%D9%84%D8%A8&sortBy=default_order`, undefined, { shallow: true }),
    );
    await page.waitForTimeout(1500);
    expect(await inputWasKept(page)).toBe(true);
    // a non-shallow change with the same text and city is a re-render, not a remount either
    await page.evaluate(() => (window as any).next.router.push('/s/tehran/cardiovascular/?text=%D9%82%D9%84%D8%A8&page=2'));
    await page.waitForTimeout(2500);
    expect(await inputWasKept(page)).toBe(true);
    await expect(mainInput(page)).toHaveValue('قلب');
  });

  test('متنِ جدید: باکس از نو ساخته می‌شود و مقدارِ تازه را می‌گیرد', async ({ page }) => {
    await openListing(page, `${LISTING}?text=%D9%82%D9%84%D8%A8`);
    await markInput(page);
    await page.evaluate(() => (window as any).next.router.push('/s/tehran/cardiovascular/?text=%D9%85%D8%BA%D8%B2'));
    await expect(mainInput(page)).toHaveValue('مغز');
    expect(await inputWasKept(page)).toBe(false);
  });
});
