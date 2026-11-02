/**
 * بایگانی گفت‌وگو مثل تلگرام. از ۱۱ اکتبر ۲۰۲۶ برای همه روشن است.
 * فقط به‌عنوان راه برگشت روی یک دستگاه: ?beta=archive-off خاموش و ?beta=archive دوباره روشن.
 * برگرداندن برای همه: DEFAULT_ON را false کن.
 */
const STORAGE_KEY = "hami_beta_archive";
const DEFAULT_ON = true;

function readFlag() {
  if (typeof window === "undefined") return DEFAULT_ON;
  try {
    const beta = new URLSearchParams(window.location.search).get("beta");
    if (beta === "archive") localStorage.setItem(STORAGE_KEY, "1");
    else if (beta === "archive-off") localStorage.setItem(STORAGE_KEY, "0");
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
    return DEFAULT_ON;
  } catch {
    return DEFAULT_ON;
  }
}

export const betaArchiveEnabled = readFlag();
