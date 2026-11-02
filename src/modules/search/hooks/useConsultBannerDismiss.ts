import { getCookie, setCookie } from 'cookies-next';
import { useCallback, useEffect, useState } from 'react';

export const CONSULT_BANNER_COOKIE = 'closeConsultBanner';
/** «۲ ماه» — کاربری که بنر را بست تا دو ماه آن را نمی‌بیند. */
export const CONSULT_BANNER_MAX_AGE = 60 * 24 * 60 * 60;

/**
 * بنر برای SSR نمایش داده می‌شود (LCP — DR-08 §۱۸)؛ کوکی فقط سمت کلاینت خوانده می‌شود و اگر
 * بسته شده بود بنر بعد از mount برداشته می‌شود.
 */
export const useConsultBannerDismiss = () => {
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    setDismissed(!!getCookie(CONSULT_BANNER_COOKIE));
  }, []);
  const dismiss = useCallback(() => {
    setCookie(CONSULT_BANNER_COOKIE, '1', { maxAge: CONSULT_BANNER_MAX_AGE, path: '/' });
    setDismissed(true);
  }, []);
  return { dismissed, dismiss };
};
