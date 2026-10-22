/**
 * پاسخ سریع تازه (ردیف پرکاربردها، پیشنهاد هوشمند، نگه داشتن برای ویرایش) از ۱۲ اکتبر ۲۰۲۶ برای همه روشن است.
 * ?beta=qr-off دیگر کاری نمی‌کند. شرط‌های betaQuickReplyEnabled بعداً پاک می‌شوند.
 */
try {
  if (typeof window !== "undefined") localStorage.removeItem("hami_beta_qr");
} catch {
  // دسترسی به حافظه‌ی مرورگر نیست، مهم نیست.
}

export const betaQuickReplyEnabled = true;
