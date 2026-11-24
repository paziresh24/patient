#!/usr/bin/env node
/**
 * DR-08 (ghane/docs/dev-requests/dr-08-listing-pagespeed.md §۱۲) — گاردِ «حملِ کدِ سنگین در
 * chunkِ initial».
 *
 * چرا وجود دارد: یک کلاسِ باگ تکرار شد — گیتِ runtime دورِ *استفاده* گذاشته شد
 * (مثلاً isPWA() برای Firebase) در حالی که *import* استاتیک ماند، پس webpack
 * کتابخانه را در گرافِ initialِ هر صفحه نگه داشت و مرورگر آن را eager دانلود/parse کرد. این باگ در
 * code review دیده نمی‌شود (کد کاملاً درست به‌نظر می‌رسد) و فقط در خروجیِ build دیدنی است.
 *
 * این اسکریپت همان تستی است که دستی روی production زده شد، ولی خودکار: build-manifestِ واقعی را
 * می‌خواند، فایل‌های initialِ صفحه‌ها را جمع می‌کند و مطمئن می‌شود امضای هیچ‌کدام از پکیج‌های
 * denylist داخلشان نیست.
 *
 * اجرا (بعد از `next build`):
 *   node scripts/check-initial-chunks.js            # پیش‌فرض: .next
 *   node scripts/check-initial-chunks.js --dir .next --max-kb 4500   # یک سقفِ واحد به‌جای PAGE_BUDGET_KB
 *
 * مرزِ اعتبار: این گارد فقط «آیا این پکیج در گرافِ initial هست؟» را جواب می‌دهد. اندازه‌ی کلِ
 * bundle و متریک‌های کاربر (LCP/TBT) کارِ گیتِ Lighthouse در `lighthouserc.js` است — این دو مکمل‌اند.
 */

const fs = require('fs');
const path = require('path');

/** پکیج‌هایی که ثابت شده نباید در گرافِ initialِ صفحاتِ عمومی باشند + امضای قابل‌اتکا در خروجیِ minified. */
const DENYLIST = [
  {
    package: 'firebase / @firebase',
    marker: /@firebase\/(analytics|app|installations)/,
    why: 'فقط داخلِ PWA لازم است (src/firebase/analytics.ts پشتِ گیتِ isPWA()) — باید async بماند',
  },
];

/**
 * صفحاتی که گارد رویشان اعمال می‌شود (پرترافیک‌ترین‌های ورودیِ گوگل و اپ + shell مشترک) و بودجه‌ی
 * حجمِ خامِ JSِ initialِ هر کدام (KB، همان عددی که این اسکریپت چاپ می‌کند).
 *
 * بودجه = اندازه‌ی واقعی بعد از docs/performance.md §۳.۲۳ + حدود ۵٪ جا. هدف این است که هیچ MRای بی‌صدا
 * صفحه را سنگین‌تر نکند (همان اتفاقی که commons را به ۱.۱MB و هر صفحه را به ~۳.۳MB رساند).
 * اگر رشدِ واقعی و لازم است: عدد را در همان MR بالا ببر و دلیلش را در توضیحِ MR بنویس.
 * اگر صفحه سبک‌تر شد: عدد را پایین بیاور تا جای خالی پر نشود.
 */
// 2026-11-24: lean home (§۳.۳۰) and the whole chain measured together, lowered to the new sizes + ~5%. They include
// Sentry (!1130: ~315KB raw on every page — core, browser, replay), which is in `_app`'s first scripts.
const PAGE_BUDGET_KB = {
  '/_app': 820,
  '/': 865,
  '/apphome': 1400,
  '/s/[[...params]]': 2360,
  '/dr/[slug]': 2530,
};
const WATCHED_PAGES = Object.keys(PAGE_BUDGET_KB);

function parseArgs(argv) {
  const args = { dir: '.next', maxKb: 0 };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === '--dir') args.dir = argv[i + 1];
    if (argv[i] === '--max-kb') args.maxKb = Number(argv[i + 1]);
  }
  return args;
}

/**
 * runtimeِ webpack **نامِ همه‌ی chunkها** را نگه می‌دارد — از جمله chunkهای async — تا بتواند
 * هنگامِ نیاز لودشان کند. اسکنِ محتوای این فایل برای denylist false positive می‌دهد.
 */
const RUNTIME_CHUNK = /[\\/]webpack-[^\\/]+\.js$/;

function initialFilesFor(manifest, page) {
  const root = manifest.rootMainFiles || [];
  const app = manifest.pages['/_app'] || [];
  const own = manifest.pages[page] || [];
  return [...new Set([...root, ...app, ...own])].filter(file => file.endsWith('.js'));
}

function main() {
  const { dir, maxKb } = parseArgs(process.argv);
  const manifestPath = path.join(dir, 'build-manifest.json');

  if (!fs.existsSync(manifestPath)) {
    console.error(`✗ ${manifestPath} پیدا نشد — این اسکریپت باید بعد از \`next build\` اجرا شود.`);
    process.exit(2);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const violations = [];
  let failed = false;

  for (const page of WATCHED_PAGES) {
    if (!manifest.pages[page]) {
      console.error(`✗ صفحه‌ی «${page}» در build-manifest نیست — نام صفحه عوض شده؟ گارد بی‌اثر می‌ماند.`);
      process.exit(2);
    }

    const files = initialFilesFor(manifest, page);
    let totalBytes = 0;

    for (const file of files) {
      const full = path.join(dir, file);
      if (!fs.existsSync(full)) continue;
      totalBytes += fs.statSync(full).size;
      if (RUNTIME_CHUNK.test(full)) continue;
      const content = fs.readFileSync(full, 'utf8');
      for (const entry of DENYLIST) {
        if (entry.marker.test(content)) {
          violations.push({ page, file, ...entry });
        }
      }
    }

    const totalKb = Math.round(totalBytes / 1024);
    console.log(`${page}: ${files.length} فایلِ initial، مجموعِ خام ${totalKb}KB`);

    const budgetKb = maxKb || PAGE_BUDGET_KB[page];
    if (budgetKb && totalKb > budgetKb) {
      console.error(`✗ بودجه شکست: ${totalKb}KB > ${budgetKb}KB برای ${page}`);
      failed = true;
    }
  }

  if (violations.length) {
    failed = true;
    console.error('\n✗ کدِ سنگین در گرافِ initial پیدا شد:\n');
    for (const v of violations) {
      console.error(`  • ${v.package}  →  ${v.file}   (صفحه: ${v.page})`);
      console.error(`    چرا مهم است: ${v.why}`);
    }
    console.error(
      '\n  رفعِ معمول: importِ استاتیک را به `next/dynamic` یا `import()` تبدیل کن — گذاشتنِ `if` دورِ\n' +
        '  *استفاده* کافی نیست؛ webpack بر اساسِ *import* تصمیم می‌گیرد.\n'
    );
  }

  if (failed) process.exit(1);
  console.log('\n✓ همه‌ی صفحاتِ پایش‌شده در بودجه‌اند و هیچ پکیجِ denylist در گرافِ initialشان نیست.');
}

main();
