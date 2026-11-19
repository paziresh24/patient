import { useEffect } from 'react';
import { useRouter } from 'next/router';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import { useFloatingNavRequests } from '@/common/components/layouts/bottomNavigation/floatingBottomNavigation';
import { useOnlineStatus } from './useOnlineStatus';

/** Floating nav: 58px pill + 12px gap (floatingBottomNavigation.tsx); the notice floats 10px above it. */
const ABOVE_NAV = 'calc(80px + env(safe-area-inset-bottom, 0px))';
const NO_NAV = 'calc(16px + env(safe-area-inset-bottom, 0px))';

/**
 * New app only: a small floating notice while the device has no internet. It never covers a header and never moves
 * the page: it floats above the bottom nav (or near the bottom edge on pages without one). The messenger shows its own
 * «منتظر اتصال…» in its header, so the notice is not repeated there. <html data-offline> is what the write guard
 * (mutationGuard.ts) reads.
 */
export const OfflineBanner = () => {
  const isNewApp = useIsNewAppShell();
  const online = useOnlineStatus() || !isNewApp;
  const navShown = useFloatingNavRequests(state => state.count > 0 && state.suppressed === 0);
  const { asPath } = useRouter();
  const inMessenger = /^\/_\/chats(\/|$|\?)/.test(asPath);

  useEffect(() => {
    const root = document.documentElement;
    if (online) {
      root.removeAttribute('data-offline');
      return;
    }
    root.setAttribute('data-offline', '1');
    return () => root.removeAttribute('data-offline');
  }, [online]);

  if (online || inMessenger) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      style={{ bottom: navShown ? ABOVE_NAV : NO_NAV }}
      className="pointer-events-none fixed left-1/2 z-[9999] flex h-9 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#2b2f33]/90 px-3.5 text-[13px] font-medium text-white shadow-lg backdrop-blur-sm"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-10-3.3M5 12.9a10 10 0 0 1 3.4-2M19 12.9a10 10 0 0 0-3.2-1.9M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" />
      </svg>
      <span>بدون اینترنت</span>
    </div>
  );
};

export default OfflineBanner;
