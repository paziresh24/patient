import { useEffect, useState } from "react";

/**
 * بالای گفت‌وگوی جمع‌وجور — از ۲۲ مهر ۱۴۰۵ برای همه روشن است. ?beta=compacttop دیگر کاری نمی‌کند.
 * - سرصفحه‌ی صاف یک‌خطی، نوبت امروز زیر اسم، «وردست» داخل منوی ⋮، بدون کارت جدای نوبت.
 * - پیام خوش‌آمد پذیرش۲۴ مثل یک پیام وسط گفت‌وگو، بدون دکمه‌ی بستن.
 * - پیام بلند سامانه سه خط اول، با «جزئیات بیشتر». فقط نمایش است، متن سرور عوض نمی‌شود.
 * برگشت: revert همین تغییر.
 */
try {
  if (typeof window !== "undefined") localStorage.removeItem("hami_beta_compacttop");
} catch {
  // دسترسی به حافظه‌ی مرورگر نیست، مهم نیست.
}

export const betaCompactTopEnabled = true;

try {
  if (betaCompactTopEnabled && typeof document !== "undefined") document.documentElement.classList.add("beta-compacttop");
} catch {
  // ignore
}

/** صفحه‌ی باریک (همان مرز ۷۶۸ پیکسلِ بقیه‌ی برنامه)، با گوش دادن به تغییر اندازه. */

const NARROW_QUERY = "(max-width: 768px)";

export function useNarrowScreen() {
  const [narrow, setNarrow] = useState(() => {
    try {
      return typeof window !== "undefined" && window.matchMedia(NARROW_QUERY).matches;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia(NARROW_QUERY);
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return narrow;
}
