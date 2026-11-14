import { useEffect } from 'react';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import { useOnlineStatus } from './useOnlineStatus';

const BANNER_HEIGHT = 44;

/**
 * Site-wide, always-visible notice while the device has no internet. Fixed to the top, above every app bar,
 * and pushes the page down by its height (sticky bars are moved below it) so nothing is covered.
 */
export const OfflineBanner = () => {
  const isNewApp = useIsNewAppShell();
  // new Android app only (version_code ≥ 9100); the website and older app builds keep their old behaviour
  const online = useOnlineStatus() || !isNewApp;

  useEffect(() => {
    const root = document.documentElement;
    if (online) {
      root.removeAttribute('data-offline');
      root.style.removeProperty('--offline-banner-h');
      return;
    }
    root.setAttribute('data-offline', '1');
    root.style.setProperty('--offline-banner-h', `${BANNER_HEIGHT}px`);
    return () => {
      root.removeAttribute('data-offline');
      root.style.removeProperty('--offline-banner-h');
    };
  }, [online]);

  if (online) return null;

  return (
    <>
      <style>{`
        html[data-offline] body { padding-top: var(--offline-banner-h); }
        html[data-offline] .sticky.top-0 { top: var(--offline-banner-h) !important; }
      `}</style>
      <div
        role="alert"
        aria-live="polite"
        data-testid="offline-banner"
        style={{ height: BANNER_HEIGHT }}
        className="fixed top-0 inset-x-0 z-[9999] flex items-center justify-center gap-2 bg-red-500 px-4 text-white"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-10-3.3M5 12.9a10 10 0 0 1 3.4-2M19 12.9a10 10 0 0 0-3.2-1.9M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" />
        </svg>
        <span className="text-sm font-bold">اینترنت قطع است</span>
        <span className="text-xs opacity-90">آخرین اطلاعات ذخیره‌شده را می‌بینید</span>
      </div>
    </>
  );
};

export default OfflineBanner;
