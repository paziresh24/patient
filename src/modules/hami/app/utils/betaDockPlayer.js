/**
 * پخش‌کننده‌ی صوتی چسبیده زیر سرصفحه — از ۲۲ مهر ۱۴۰۵ برای همه روشن است. ?beta=dockplayer دیگر کاری نمی‌کند.
 * نوار نازک تمام‌عرض، بدون کارت شناور. زدن اسم فرستنده به خود همان پیام صوتی می‌برد.
 * برگشت: revert همین تغییر.
 */
try {
  if (typeof window !== "undefined") localStorage.removeItem("hami_beta_dockplayer");
} catch {
  // دسترسی به حافظه‌ی مرورگر نیست، مهم نیست.
}

export const betaDockPlayerEnabled = true;
