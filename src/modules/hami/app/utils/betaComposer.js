/**
 * طرح تازه‌ی حامی حالا برای همه و همیشه روشن است (۱۱ اکتبر ۲۰۲۶، تصمیم مالک).
 * ?beta=off دیگر کاری نمی‌کند و کدهای طرح قدیمی پاک شده‌اند (۱۲ اکتبر ۲۰۲۶).
 */
import "../styles/beta-flat.css";
import "../styles/beta-dialogs.css";
import "../styles/beta-flat-all.css";

const STORAGE_KEY = "hami_beta_composer";

// انتخابِ قدیمیِ «خاموش» روی هر دستگاه پاک می‌شود.
try {
  if (typeof window !== "undefined") localStorage.removeItem(STORAGE_KEY);
} catch {
  // دسترسی به حافظه‌ی مرورگر نیست، مهم نیست.
}

// html.beta-flat is added by HamiApp while the messenger is mounted (and removed after).
