import { expect, test } from '../support/fixtures';
import { LISTING_TEMPLATES } from '../fixtures/test-data';
import { SearchPage } from '../pages/search.page';

/**
 * مسیرِ بحرانی — «سرچ ← پروفایل ← Back» با keep-alive (docs/performance.md §۳.۵).
 *
 * صفحه‌ی سرچ موقعِ رفتن به پروفایل unmount نمی‌شود، فقط مخفی می‌شود. چیزهایی که این‌جا
 * می‌تواند بشکند و unit test نمی‌بیند: head/عنوانِ صفحه‌ی مخفی که به پروفایل نشت کند، اسکرول
 * که برنگردد، و router نگه‌داشته‌شده که بعد از Back دیگر push نکند (فیلترها بی‌صدا از کار
 * بیفتند — یک بار دقیقاً همین اتفاق افتاد).
 *
 * روی buildی که keep-alive ندارد (مثلاً production قبل از deploy) skip می‌شود.
 */
test.describe('برگشت به سرچ (keep-alive)', () => {
  test('Back همان نتایج و اسکرول را نشان می‌دهد و صفحه بعدش زنده است', async ({ page, isMobile }) => {
    const search = new SearchPage(page);
    await search.gotoListing(LISTING_TEMPLATES.specialtyInCity);
    await search.expectHealthyResults();
    test.skip(
      (await page.locator('[data-keep-alive]').count()) === 0,
      'این build keep-alive ندارد',
    );

    const before = await search.uniqueDoctorLinks();
    // تا کارتی پایین‌تر اسکرول کنیم تا برگشتِ اسکرول معنا داشته باشد. خودِ همان کارت را
    // می‌زنیم: click در Playwright اول عنصر را به دید می‌آورد و کارتِ دیگری اسکرول را عوض می‌کرد.
    const target = page.locator('a[href*="/dr/"]:visible').nth(12);
    await target.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const scrollY = await page.evaluate(() => window.scrollY);
    expect(scrollY).toBeGreaterThan(300);
    await target.click();
    await page.waitForURL(/\/dr\//, { timeout: 45_000 });

    // صفحه‌ی سرچ زنده ولی مخفی است، و head آن به پروفایل نشت نکرده
    await expect(page.locator('[data-keep-alive="hidden"]')).toHaveCount(1);
    const profileTitle = await page.title();
    expect(profileTitle).not.toBe('');

    await page.goBack();
    await page.waitForURL(/\/s\//, { timeout: 30_000 });
    await expect(page.locator('[data-keep-alive="visible"]')).toHaveCount(1);
    await search.expectHealthyResults();
    expect(await search.uniqueDoctorLinks()).toEqual(before);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollY - 50);
    expect(await page.title()).not.toBe(profileTitle);

    // فیلترها روی هم جمع می‌شوند، با یک بار زدن (یک بار router نگه‌داشته‌شده query کهنه
    // می‌خواند و هر فیلتر قبلی را پاک می‌کرد، کاربر فکر می‌کرد باید دو بار بزند)
    // (چیپ‌های فیلتر فقط در لی‌اوت موبایل‌اند؛ دسکتاپ فیلترها را در سایدبار با برچسب دیگری دارد.)
    if (isMobile) {
      await page.getByText('خوش برخورد', { exact: true }).first().click();
      await page.waitForURL(/good_behave_doctor=true/, { timeout: 30_000 });
      await search.expectHealthyResults();
      await page.waitForTimeout(1000); // کاربر واقعی هم بین دو فیلتر نتیجه را می‌بیند
      await page.getByText('محبوب', { exact: true }).first().click();
      await page.waitForURL(/popular_doctor=true/, { timeout: 30_000 });
      expect(page.url()).toContain('good_behave_doctor=true');
      await search.expectHealthyResults();
    }

    // صفحه‌ی برگشته هنوز ناوبری می‌کند (router نگه‌داشته‌شده push دارد)
    const again = page.locator('a[href*="/dr/"]:visible').first();
    const href = await again.getAttribute('href');
    await again.click();
    await page.waitForURL(url => decodeURIComponent(url.pathname).includes(decodeURIComponent(href ?? '').split('?')[0]), {
      timeout: 45_000,
    });
  });

  test('گوشی کم‌حافظه: صفحه نگه داشته نمی‌شود و Back مثل قبل از نو می‌سازد', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 1, configurable: true }));
    const search = new SearchPage(page);
    await search.gotoListing(LISTING_TEMPLATES.specialtyInCity);
    await search.expectHealthyResults();
    test.skip((await page.locator('[data-keep-alive]').count()) === 0, 'این build keep-alive ندارد');

    await page.locator('a[href*="/dr/"]:visible').first().click();
    await page.waitForURL(/\/dr\//, { timeout: 45_000 });
    await expect(page.locator('[data-keep-alive]')).toHaveCount(0);

    await page.goBack();
    await page.waitForURL(/\/s\//, { timeout: 30_000 });
    await search.expectHealthyResults();
  });
});
