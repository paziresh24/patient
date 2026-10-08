/**
 * «آیا این هدف می‌تواند فلوهای کاملِ پروفایل/نوبت‌گیری را سرو کند؟»
 *
 * زمینه (همه اندازه‌گیری‌شده، 2026-07-30):
 *  ۱. تست‌های پروفایل و نوبت‌گیری علیهِ production سبزند.
 *  ۲. علیهِ یک `next start`ِ لوکال قرمز می‌شوند — و **دقیقاً همان پزشکان** روی production بخشِ
 *     «برنامه کاری»/«نظرات» را دارند. پس داده‌ی پزشک مقصر نیست.
 *  ۳. HTMLِ SSRِ لوکال آن بخش‌ها را **دارد**، ولی در مرورگر بعد از hydration **حذف** می‌شوند —
 *     چون فراخوانی‌های سمتِ کلاینتِ آن بخش‌ها روی localhost با ۴۰۰/۵۰۳ برمی‌گردند (CORS/allowlist
 *     دامنه). یعنی محیط این فلو را واقعاً سرو نمی‌کند.
 *
 * ⇒ پس چکِ HTML-محور کافی نیست و گیت روی **هدف** بسته می‌شود. این «پنهان‌کردنِ باگ» نیست: چیزی
 * که محیط سرو نمی‌کند قابلِ سنجش نیست، و نتیجه‌ی صادق «skip با دلیل» است نه «قرمزِ گمراه‌کننده».
 *
 * ⚠️ نتیجه‌ی عملیِ مهم: برای گاردِ **قبل/بعدِ** تغییراتِ فرانت روی این فلوها، هدف باید production
 * (یا محیطی با env/allowlist کامل) باشد. تستِ لوکال فقط جستجو و مقایسه‌ی بصری را می‌سنجد.
 * اگر محیطی داشتی که واقعاً کامل است: `E2E_FORCE_FULL_FLOWS=1`.
 */
const PRODUCTION_TARGET = /^https:\/\/(www\.)?paziresh24\.com\/?$/;

/**
 * لوکال روی `https://local.paziresh24.com` (پورت ۴۴۳، در hosts به 127.0.0.1) هم فلوی کامل را سرو
 * می‌کند: APIها این origin را مجاز می‌دانند، پس مشکلِ CORSِ بالا روی آن نیست. اندازه‌گیری
 * 2026-09-28: پروفایل، نوبت‌دهی عمومی و همهٔ real-flows روی این هدف سبز (۱۳ از ۱۳).
 * روی `localhost:<port>` همچنان نه.
 */
const LOCAL_TRUSTED_TARGET = /^https:\/\/local\.paziresh24\.com\/?$/;

export function shouldRunFullFlows(baseURL: string | undefined): boolean {
  if (process.env.E2E_FORCE_FULL_FLOWS === '1') return true;
  if (!baseURL) return false;
  const target = baseURL.replace(/\/$/, '') + '/';
  return PRODUCTION_TARGET.test(target) || LOCAL_TRUSTED_TARGET.test(target);
}

export const FULL_FLOW_SKIP =
  'این هدف فلوی کاملِ پروفایل/نوبت را سرو نمی‌کند (فراخوانی‌های کلاینت روی محیطِ غیر-production ' +
  'رد می‌شوند و بخش‌ها بعد از hydration حذف می‌شوند). علیهِ production اجرا کن، یا اگر محیطت ' +
  'کامل است `E2E_FORCE_FULL_FLOWS=1` بگذار. دلیلِ کامل: e2e/support/capabilities.ts';
