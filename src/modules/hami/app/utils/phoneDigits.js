/**
 * نرمال‌سازی ارقام فارسی/عربی به انگلیسی برای ورودی موبایل و OTP
 */

const FA = "۰۱۲۳۴۵۶۷۸۹";
const AR = "٠١٢٣٤٥٦٧٨٩";

export function normalizeDigitsToEnglish(str) {
  if (str == null || str === "") return "";
  let out = String(str);
  for (let i = 0; i < 10; i += 1) {
    const reFa = new RegExp(FA[i], "g");
    const reAr = new RegExp(AR[i], "g");
    out = out.replace(reFa, String(i)).replace(reAr, String(i));
  }
  return out;
}

/**
 * شماره موبایل ایران را به صورت ۹۱… (۱۰ رقم، بدون صفر ابتدا) برمی‌گرداند.
 */
export function normalizeIranianCell(raw) {
  let s = String(raw).replace(/[\s–—-]/g, "");
  s = normalizeDigitsToEnglish(s);
  if (s.startsWith("+98")) s = s.slice(3);
  if (s.startsWith("0098")) s = s.slice(4);
  if (s.startsWith("98") && s.length >= 10) s = s.slice(2);
  if (s.startsWith("0")) s = s.slice(1);
  if (/^9\d{9}$/.test(s)) return { ok: true, cell: s };
  return { ok: false, cell: s };
}

/**
 * برای نمایش در UI: یک صفر پیش از کد موبایل ایران (مثلاً ۰۹۱۲…).
 * ورودی باید همان شکل بدون صفر ابتدا باشد که به وب‌سرویس می‌رود.
 */
export function formatIranianMobileDisplay(noLeadingZeroCell) {
  const s = String(noLeadingZeroCell ?? "").replace(/\D/g, "");
  if (/^9\d{9}$/.test(s)) return `0${s}`;
  return s || String(noLeadingZeroCell ?? "");
}
