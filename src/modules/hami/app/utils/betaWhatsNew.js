/**
 * راهنمای «تازه‌ها» (آزمایشی): ?beta=whatsnew روی همان دستگاه روشن و ?beta=whatsnew-off خاموش.
 * فهرست راهنماها در src/onboarding/tips.js است. انتشار برای همه: DEFAULT_ON را true کن.
 */
const STORAGE_KEY = "hami_beta_whatsnew";
const DEFAULT_ON = false;

function readFlag() {
  if (typeof window === "undefined") return DEFAULT_ON;
  try {
    const beta = new URLSearchParams(window.location.search).get("beta");
    if (beta === "whatsnew") localStorage.setItem(STORAGE_KEY, "1");
    else if (beta === "whatsnew-off") localStorage.setItem(STORAGE_KEY, "0");
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
    return DEFAULT_ON;
  } catch {
    return DEFAULT_ON;
  }
}

export const betaWhatsNewEnabled = readFlag();
