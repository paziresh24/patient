import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';

/**
 * پروفایلِ تدریجی (docs/superpowers/specs/2026-09-28-progressive-profile-design.md).
 *
 * روی ناوبریِ کلاینتی (سرچ ← پروفایل) صفحه اسپینرِ تمام‌صفحه ندارد: هدر از همان فریمِ اول با دادهٔ
 * کارتِ سرچ پر است، بقیهٔ بخش‌ها با اسکلتِ هم‌قد (`aria-busy="true"`) جا می‌گیرند و وقتی داده رسید
 * بدونِ جابه‌جایی (CLS ≈ 0) جایگزین می‌شوند. پزشک‌ها همیشه زنده از نتایج انتخاب می‌شوند.
 */

const LISTING = '/s/tehran/internal/';

/** A tap right after load can land before hydration and do nothing — retry until the URL changes. */
const tapToProfile = async (page: Page, card: Locator) => {
  await expect(async () => {
    if (!/\/dr\//.test(page.url())) await card.tap();
    await page.waitForURL(/\/dr\//, { timeout: 5_000 });
  }).toPass({ timeout: 45_000 });
};

/** Two live doctors from the listing: path + card name (h2). */
const pickDoctors = async (page: Page) => {
  const cards = page.locator('a[href*="/dr/"]:visible:has(h2)');
  await expect(cards.nth(3)).toBeAttached({ timeout: 30_000 });
  const out: { path: string; name: string }[] = [];
  for (const i of [1, 3]) {
    const c = cards.nth(i);
    out.push({
      path: new URL((await c.getAttribute('href'))!, page.url()).pathname,
      name: (await c.locator('h2').first().innerText()).trim(),
    });
  }
  expect(out[0].name).not.toBe(out[1].name);
  return out;
};

/**
 * Client navigation /dr/A → /dr/B keeps the page mounted: flags any frame where B's own render
 * (a new profile <main>, keyed by slug) shows A's name in its head — the "A's header under B's URL"
 * bug. A's old <main> is ignored: Next updates the URL just before it renders the new route.
 */
const watchStaleHead = (page: Page, staleName: string) =>
  page.evaluate(stale => {
    const w = window as any;
    w.__staleHead = false;
    const oldMain = document.querySelector('main[data-progressive]');
    const check = () => {
      const main = document.querySelector('main[data-progressive]');
      if (!main || main === oldMain) return;
      if (main.querySelector(':scope > div:first-child')?.textContent?.includes(stale)) w.__staleHead = true;
    };
    new MutationObserver(check).observe(document.body, { subtree: true, childList: true, characterData: true });
    const tick = () => {
      check();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, staleName);

/** The head column (first child of the profile main; the loaded head carries no section id). */
const HEAD = 'main[data-progressive] > div:first-child';
const headOf = (page: Page) => page.locator(HEAD);

/**
 * Records every text a pending profile ever shows that came from a missing value ("NaN",
 * "undefined", "null", "Infinity") — checked on each DOM change, so a one-frame flash counts too.
 * Also records whether the slow-navigation loader appeared.
 */
const watchPendingText = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    w.__badText = [];
    w.__loader = false;
    const BAD = /(^|[^A-Za-z])(NaN|undefined|null|Infinity)([^A-Za-z]|$)/;
    const check = () => {
      if (document.querySelector('.fixed.bg-opacity-80')) w.__loader = true;
      for (const root of document.querySelectorAll('main[data-progressive], [data-profile-preview]')) {
        const text = (root as HTMLElement).innerText ?? '';
        const hit = BAD.exec(text);
        if (hit) w.__badText.push(text.slice(Math.max(0, hit.index - 30), hit.index + 30));
      }
    };
    new MutationObserver(check).observe(document.body, { subtree: true, childList: true, characterData: true });
  });

const startClsObserver = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    w.__cls = 0;
    w.__shifts = [];
    new PerformanceObserver(list =>
      list.getEntries().forEach((e: any) => {
        if (e.hadRecentInput) return;
        w.__cls += e.value;
        w.__shifts.push({
          value: e.value,
          sources: (e.sources ?? []).map((s: any) => {
            const el = s.node && (s.node.nodeType === 1 ? s.node : s.node.parentElement);
            return {
              section: el?.closest?.('[data-section-id]')?.getAttribute('data-section-id') ?? null,
              tag: el?.tagName ?? null,
              cls: String(el?.className ?? '').slice(0, 80),
              prev: s.previousRect && { y: s.previousRect.y, h: s.previousRect.height },
              curr: s.currentRect && { y: s.currentRect.y, h: s.currentRect.height },
            };
          }),
        });
      }),
    ).observe({ type: 'layout-shift', buffered: false });
  });

test.describe('پروفایل تدریجی', () => {
  test.use({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'فقط موبایل (۴۱۲px) — ارتفاعِ اسکلت‌ها برای همین عرض اندازه شده');
  });

  test('از سرچ به پروفایل: بدون اسپینر تمام‌صفحه، هدر از همان فریم اول، CLS صفر', async ({ page }) => {
    await page.goto(LISTING);
    // هر کارت چند لینک دارد؛ لینکِ نام (h2) را می‌زنیم.
    const card = page.locator('a[href*="/dr/"]:visible:has(h2)').nth(2);
    await card.scrollIntoViewIfNeeded();
    const name = (await card.locator('h2').first().innerText()).trim();
    expect(name.length).toBeGreaterThan(2);
    await startClsObserver(page);
    await watchPendingText(page);
    // شبکهٔ کند، تا تکه‌ها با فاصلهٔ قابلِ دیدن برسند
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 200_000, uploadThroughput: 100_000 });
    await tapToProfile(page, card);
    await expect(page.locator('h1', { hasText: name }).or(page.getByText(name)).first()).toBeVisible({ timeout: 1500 });
    await expect(page.locator('main .animate-spin, main [data-testid="loading"]')).toHaveCount(0);
    await expect(page.locator('[aria-busy="true"]').first()).toBeAttached();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
    // در حالت در انتظار هیچ‌جا «NaN/undefined/null» نمایش داده نشده و لودینگ تمام‌صفحه هم نیامده
    const { badText, loader } = await page.evaluate(() => ({ badText: (window as any).__badText, loader: (window as any).__loader }));
    expect(badText).toEqual([]);
    expect(loader).toBe(false);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await page.waitForTimeout(1000);
    const { cls, shifts } = await page.evaluate(() => ({ cls: (window as any).__cls, shifts: (window as any).__shifts }));
    test.info().annotations.push({ type: 'cls', description: `${cls} ${JSON.stringify(shifts)}` });
    expect(cls, JSON.stringify(shifts)).toBeLessThan(0.01);
  });

  test('برگشت به پروفایلِ دیده‌شده بدونِ اسکلت رندر می‌شود', async ({ page }) => {
    await page.goto(LISTING);
    const card = page.locator('a[href*="/dr/"]:visible').first();
    await tapToProfile(page, card);
    // Wait for the profile itself to mount first: right after the URL changes nothing is busy yet,
    // so a bare "0 skeletons" check would pass before the profile even started loading.
    await expect(page.locator('main[data-progressive] [data-section-id]').first()).toBeAttached({ timeout: 30_000 });
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
    await page.goBack();
    await page.waitForURL(/\/s\//);
    await page.goForward();
    await page.waitForURL(/\/dr\//);
    // No skeleton may appear at any point in the first second (MutationObserver catches brief flashes
    // that a single count check could miss, without a timing-sensitive 300ms bound).
    const sawSkeleton = await page.evaluate(
      () =>
        new Promise<boolean>(resolve => {
          if (document.querySelector('[aria-busy="true"]')) return resolve(true);
          const mo = new MutationObserver(() => {
            if (document.querySelector('[aria-busy="true"]')) {
              mo.disconnect();
              resolve(true);
            }
          });
          mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-busy'] });
          setTimeout(() => {
            mo.disconnect();
            resolve(false);
          }, 1000);
        }),
    );
    expect(sawSkeleton).toBe(false);
  });

  test('پروفایل A ← برگشت به سرچ ← پروفایل B: هدرِ B هیچ‌وقت نامِ A را نشان نمی‌دهد', async ({ page }) => {
    await page.goto(LISTING);
    const [a, b] = await pickDoctors(page);
    await tapToProfile(page, page.locator(`a[href*="/dr/"]:visible:has(h2)`).nth(1));
    await expect(headOf(page)).toContainText(a.name, { timeout: 30_000 });
    await page.goBack();
    await page.waitForURL(/\/s\//);
    await watchStaleHead(page, a.name);
    const cardB = page.locator('a[href*="/dr/"]:visible:has(h2)').nth(3);
    await cardB.scrollIntoViewIfNeeded();
    await tapToProfile(page, cardB);
    await expect(headOf(page)).toContainText(b.name, { timeout: 30_000 });
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
    expect(await page.evaluate(() => (window as any).__staleHead)).toBe(false);
  });

  test('پروفایل A ← router.push به پروفایل B: هدرِ B هیچ‌وقت نامِ A را نشان نمی‌دهد', async ({ page }) => {
    await page.goto(LISTING);
    const [a, b] = await pickDoctors(page);
    await tapToProfile(page, page.locator(`a[href*="/dr/"]:visible:has(h2)`).nth(1));
    await expect(headOf(page)).toContainText(a.name, { timeout: 30_000 });
    await watchStaleHead(page, a.name);
    await page.evaluate(u => (window as any).next.router.push(u), b.path);
    await page.waitForURL(u => decodeURI(u.pathname) === decodeURI(b.path), { timeout: 30_000 });
    await expect(headOf(page)).toContainText(b.name, { timeout: 30_000 });
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
    expect(await page.evaluate(() => (window as any).__staleHead)).toBe(false);
  });

  test('اسلاگِ قدیمی هنوز ریدایرکت می‌شود', async ({ page, baseURL }) => {
    await page.goto(LISTING);
    // نامزدِ ریدایرکت را زنده می‌سازیم: اسلاگِ نتیجه بدونِ پسوندِ عددی («-1/») اغلب 301 است.
    const hrefs = await page.locator('a[href*="/dr/"]').evaluateAll(as => as.map(a => new URL((a as HTMLAnchorElement).href).pathname));
    const candidates = [...new Set(hrefs.filter(h => /-\d+\/$/.test(h)).map(h => h.replace(/-\d+\/$/, '/')))].slice(0, 10);
    let from: string | null = null;
    for (const c of candidates) {
      const r = await page.request.get(new URL(c, baseURL).toString(), { maxRedirects: 0 });
      if ([301, 302, 307, 308].includes(r.status())) {
        from = c;
        break;
      }
    }
    test.skip(!from, 'هیچ اسلاگِ ریدایرکت‌شونده‌ای در نتایج پیدا نشد');
    await page.evaluate(u => (window as any).next.router.push(u), from!);
    await page.waitForURL(u => u.pathname.startsWith('/dr/') && u.pathname !== from, { timeout: 30_000 });
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
  });

  test('اسلاگِ ناموجود ← صفحهٔ خطا، نه اسکلتِ بی‌پایان', async ({ page }) => {
    await page.goto(LISTING);
    await page.evaluate(() => (window as any).next.router.push('/dr/%D8%AF%DA%A9%D8%AA%D8%B1-%D9%86%D8%A7%D9%85%D9%88%D8%AC%D9%88%D8%AF-xyz/'));
    await expect(page.getByText(/یافت نشد|404/).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  });
});
