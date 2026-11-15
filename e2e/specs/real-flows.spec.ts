import type { Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';
import { CITY, LISTING_TEMPLATES } from '../fixtures/test-data';
import { DoctorProfilePage } from '../pages/doctor-profile.page';
import { SearchPage } from '../pages/search.page';
import { FULL_FLOW_SKIP, shouldRunFullFlows } from '../support/capabilities';

/**
 * فلوهای واقعیِ کاربران — استخراج‌شده از Clarity (پروژه‌ی 4zn9fqioi8، ۳ روزِ منتهی به 2026-09-28).
 *
 * چرا این فایل هست: تست‌های دیگر «صفحه‌ها» را می‌سنجند؛ این‌جا «مسیرهایی که کاربرِ واقعی
 * واقعاً می‌رود» سنجیده می‌شوند، به ترتیبِ سهمِ ترافیک. قبل از هر MRِ فرانت اجرا شود
 * (`npm run e2e:real-flows`)؛ قاعده در AGENTS.md پروژه.
 *
 * آنچه Clarity نشان داد (۱.۳ میلیون session، ۹۶٪ موبایل، ۷۵٪ ورودی از گوگل):
 *  - بیشترین ورود: گوگل ← پروفایلِ پزشک (`/dr/<slug>/`)، اغلب تک‌صفحه.
 *  - بعد: گوگل ← بیمارستان/مرکز (`/center/<slug>/`) ← پزشکِ همان مرکز ← نوبت ← قبض.
 *  - بعد: گوگل ← لندینگِ شهر/تخصص (`/s/<city>/<exp>/`) ← پزشک؛ «quick back» در ۱۲.۹٪ sessionها.
 *  - smart eventها: «visit a search result» ۳۲۲ هزار، «Book» ۱۵۴ هزار، «See reviews» ۳۰ هزار.
 *  - ورودِ مستقیم به `/booking/<slug>/` از گوگل، و اپ اندروید (`/apphome/?application=true`).
 *
 * قواعد:
 *  - هیچ دادهٔ شخصی/نامِ پزشکی از Clarity این‌جا نیست؛ پزشک/مرکز در لحظهٔ اجرا از نتایجِ زنده
 *    یا sitemap انتخاب می‌شود.
 *  - رویدادهای آماری و Clarity در این تست‌ها **بلاک** می‌شوند، حتی روی production، تا اجرای
 *    تست دادهٔ واقعیِ محصول را آلوده نکند.
 *  - فقط موبایل (۹۶٪ ترافیک)؛ پروژهٔ دسکتاپ skip می‌شود.
 *  - هیچ تستی نوبت ثبت نمی‌کند و لاگین نمی‌کند.
 */

const ANALYTICS = /splunk|\/seapi\/stat|clarity\.ms|googletagmanager|mc\.yandex|goftino/;

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!isMobile, 'فلوهای واقعی فقط موبایل‌اند (۹۶٪ ترافیک)');
  await page.route(ANALYTICS, route => route.abort());
});

/** پزشکانِ زنده از یک لندینگِ پرترافیک — بدونِ گره‌خوردن به یک پزشکِ خاص. */
async function liveDoctorHrefs(page: Page, count = 6): Promise<string[]> {
  const search = new SearchPage(page);
  await search.gotoListing(LISTING_TEMPLATES.specialtyInCity);
  await search.expectHealthyResults();
  return (await search.uniqueDoctorLinks()).slice(0, count);
}

test.describe('فلوهای واقعی کاربران (Clarity)', () => {
  test('۱. گوگل ← پروفایلِ پزشک (ورودِ مستقیم) ← «دریافت نوبت»', async ({ page, baseURL }) => {
    // «دریافت نوبت» داده-وابسته است: پزشکی که فقط ویزیت آنلاین دارد این دکمه را ندارد (2026-11-15: نفرِ اولِ پوستِ تهران
    // فقط‌آنلاین شد و این تست روی MRِ بی‌ربط قرمز ماند). invariant: «حداقل یکی از چند پزشکِ اول» دکمه را دارد.
    const hrefs = await liveDoctorHrefs(page, 4);
    const profile = new DoctorProfilePage(page);
    let hasBooking = false;
    for (const href of hrefs) {
      // مثلِ ورود از گوگل: صفحهٔ تازه، بدونِ تاریخچهٔ داخلی
      await page.goto('about:blank');
      await page.goto(href, { waitUntil: 'domcontentloaded' });
      await expect(profile.name).toBeVisible({ timeout: 30_000 });
      await expect(profile.name).not.toHaveText('');
      hasBooking = await profile.bookingButton
        .waitFor({ state: 'visible', timeout: 15_000 })
        .then(() => true)
        .catch(() => false);
      if (hasBooking) break;
    }
    expect(hasBooking, 'هیچ‌کدام از ۴ پزشکِ اول دکمهٔ «دریافت نوبت» نداشت').toBe(true);

    test.skip(!shouldRunFullFlows(baseURL), FULL_FLOW_SKIP);
    await profile.bookingButton.click();
    // پزشکِ چندمطبی اول «انتخاب مرکز درمانی» را باز می‌کند؛ کاربر مرکزی با نوبتِ خالی را می‌زند.
    const centerSheet = page.getByText('انتخاب مرکز درمانی').first();
    const outcome = await Promise.race([
      page.waitForURL(/\/booking\/|\/factor\//, { timeout: 45_000 }).then(() => 'navigated' as const),
      centerSheet.waitFor({ timeout: 45_000 }).then(() => 'sheet' as const),
    ]);
    if (outcome === 'sheet') {
      await page.getByText(/اولین نوبت خالی/).first().click();
      await page.waitForURL(/\/booking\/|\/factor\//, { timeout: 45_000 });
    }
  });

  test('۲. گوگل ← بیمارستان ← پزشکِ همان مرکز', async ({ page, request }) => {
    // مرکز از sitemap (همان چیزی که گوگل ایندکس می‌کند)، نه نامِ هاردکد.
    const xml = await (await request.get('https://ravi-apis.paziresh24.com/p24sitemap-centers-001.xml')).text();
    const hospitals = [...xml.matchAll(/<loc>https:\/\/www\.paziresh24\.com([^<]+)<\/loc>/g)]
      .map(m => m[1])
      .filter(path => decodeURIComponent(path).startsWith('/center/بیمارستان'))
      .slice(0, 10);
    expect(hospitals.length, 'sitemap مراکز بیمارستانی ندارد').toBeGreaterThan(0);

    const tried: string[] = [];
    for (const path of hospitals) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      tried.push(decodeURIComponent(path));
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 30_000 });
      const doctor = page.locator('a[href*="/dr/"]:visible').first();
      // هر مرکزی پزشکِ نوبت‌دهی ندارد ⇒ کاندیدِ بعدی
      if (!(await doctor.waitFor({ timeout: 10_000 }).then(() => true).catch(() => false))) continue;
      await doctor.click();
      await page.waitForURL(/\/dr\//, { timeout: 45_000 });
      await expect(new DoctorProfilePage(page).name).toBeVisible({ timeout: 30_000 });
      return;
    }
    expect(false, `هیچ مرکزی پزشکِ قابلِ کلیک نداشت:\n${tried.join('\n')}`).toBe(true);
  });

  test('۳. گوگل ← لندینگِ شهر/تخصص ← دو فیلتر ← پزشک ← Back ← پزشکِ دیگر', async ({ page }) => {
    const search = new SearchPage(page);
    await search.gotoListing(LISTING_TEMPLATES.specialtyInCity);
    await search.expectHealthyResults();

    // فیلترها باید روی هم جمع شوند، با یک بار زدن
    await page.getByText('خوش برخورد', { exact: true }).first().click();
    await page.waitForURL(/good_behave_doctor=true/, { timeout: 30_000 });
    await search.expectHealthyResults();
    await page.waitForTimeout(1000);
    await page.getByText('محبوب', { exact: true }).first().click();
    await page.waitForURL(/popular_doctor=true/, { timeout: 30_000 });
    expect(page.url()).toContain('good_behave_doctor=true');
    // دو فیلتر با هم ممکن است واقعاً کمتر از ۵ پزشک بدهد؛ «حداقل یک نتیجه» کافی است.
    await expect(page.locator('a[href*="/dr/"]:visible').nth(1)).toBeVisible({ timeout: 30_000 });

    const listUrl = page.url();
    // بلافاصله بعد از تغییرِ URL، لیستِ فیلترِ قبلی هنوز روی صفحه است و نتایجِ تازه چند ثانیه
    // بعد می‌رسند؛ صبر تا لیست دو بار پشتِ سرِ هم یکی باشد.
    let before: string[] = [];
    await expect
      .poll(
        async () => {
          const now = await search.uniqueDoctorLinks();
          const stable = now.length > 0 && JSON.stringify(now) === JSON.stringify(before);
          before = now;
          return stable;
        },
        { timeout: 30_000, intervals: [1500] },
      )
      .toBe(true);
    await page.locator('a[href*="/dr/"]:visible').first().click();
    await page.waitForURL(/\/dr\//, { timeout: 45_000 });
    await expect(new DoctorProfilePage(page).name).toBeVisible({ timeout: 30_000 });

    // quick back (۱۲.۹٪ sessionها): همان لیست با همان فیلترها
    await page.goBack();
    await page.waitForURL(url => url.href === listUrl, { timeout: 30_000 });
    // همان پزشکان (ترتیبِ دو کارتِ مجاور گاهی جابه‌جا می‌شود — مجموعه مهم است، نه ترتیب)
    const sorted = (list: string[]) => [...list].sort();
    await expect.poll(async () => sorted(await search.uniqueDoctorLinks()), { timeout: 30_000 }).toEqual(sorted(before));

    // مقایسهٔ چند پزشک (sessionهای ۳ تا ۷ صفحه‌ای)
    const second = before[1];
    await page.locator(`a[href="${second}"]:visible`).first().click();
    await page.waitForURL(/\/dr\//, { timeout: 45_000 });
    expect(decodeURIComponent(page.url())).toContain(decodeURIComponent(second).split('?')[0]);
  });

  test('۴. کارتِ نتیجه ← «نوبت‌دهی» (smart event «Book»)', async ({ page, baseURL }) => {
    test.skip(!shouldRunFullFlows(baseURL), FULL_FLOW_SKIP);
    const search = new SearchPage(page);
    await search.gotoListing(LISTING_TEMPLATES.specialtyInCity);
    await search.expectHealthyResults();
    const book = page.locator('a[href*="/factor/"]:visible').first();
    await expect(book).toBeVisible();
    await book.click();
    await page.waitForURL(/\/factor\/|\/booking\/|\/login/, { timeout: 45_000 });
    await expect(page.locator('body')).not.toContainText(/404|صفحه.*پیدا نشد/);
  });

  test('۵. ورودِ مستقیم به صفحهٔ نوبت‌دهی (`/booking/<slug>/`)', async ({ page, baseURL }) => {
    test.skip(!shouldRunFullFlows(baseURL), FULL_FLOW_SKIP);
    const [href] = await liveDoctorHrefs(page, 1);
    const slug = href.split('/dr/')[1].split('/')[0];
    const response = await page.goto(`/booking/${slug}/`, { waitUntil: 'domcontentloaded' });
    expect(response?.status() ?? 0).toBeLessThan(500);
    // یا مرحلهٔ نوبت‌دهی رندر می‌شود یا کاربر به پروفایل برمی‌گردد (هر دو در Clarity دیده شد)
    await expect(async () => {
      const onBooking = await page.getByText(/انتخاب زمان نوبت|انتخاب مرکز|انتخاب خدمت|نوبت/).first().isVisible();
      expect(onBooking || /\/dr\//.test(page.url())).toBe(true);
    }).toPass({ timeout: 45_000 });
  });

  test('۶. صفحهٔ اصلی ← جستجو از نوارِ بالا ← نتایج ← پزشک', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const search = new SearchPage(page);
    await search.searchFor('متخصص پوست');
    await search.expectHealthyResults();
    await page.locator('a[href*="/dr/"]:visible').first().click();
    await page.waitForURL(/\/dr\//, { timeout: 45_000 });
  });

  test('۷. «نمایش نتایج بیشتر» نتایج را اضافه می‌کند', async ({ page }) => {
    const search = new SearchPage(page);
    await search.gotoListing(LISTING_TEMPLATES.specialtyInCity);
    await search.expectHealthyResults();
    const before = (await search.uniqueDoctorLinks()).length;
    await page.getByText('نمایش نتایج بیشتر', { exact: false }).first().click();
    await expect.poll(async () => (await search.uniqueDoctorLinks()).length, { timeout: 30_000 }).toBeGreaterThan(before);
  });

  test('۸. اپ اندروید: `/apphome/?application=true` و تب‌های پایین', async ({ page }) => {
    await page.goto('/apphome/?application=true', { waitUntil: 'domcontentloaded' });
    for (const tab of ['خانه', 'جستجو', /^نوبت[ ‌]های من$/]) {
      await expect(page.getByText(tab, { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    }
    await page.getByText('جستجو', { exact: true }).first().click();
    await page.waitForURL(/\/s\//, { timeout: 30_000 });
  });

  test('۹. لندینگِ شهر ← انتخابِ تخصص (سرچ به سرچ، غیر-shallow)', async ({ page }) => {
    await page.goto(`/s/${CITY}/`, { waitUntil: 'domcontentloaded' });
    const specialty = page.locator(`a[href^="/s/${CITY}/"]:visible`).first();
    await expect(specialty).toBeVisible({ timeout: 30_000 });
    const href = (await specialty.getAttribute('href')) ?? '';
    await specialty.click();
    await page.waitForURL(url => decodeURIComponent(url.pathname) === decodeURIComponent(href.split('?')[0]), { timeout: 30_000 });
    await new SearchPage(page).expectHealthyResults();
  });
});
