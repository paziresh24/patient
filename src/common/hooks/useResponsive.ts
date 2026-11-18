import { useEffect, useState, useSyncExternalStore } from 'react';

const MOBILE_QUERY = '(max-width: 767px)';
const DESKTOP_QUERY = '(min-width: 768px)';

export const isMobileViewport = () => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches;

/**
 * One pair of MediaQueryLists for the whole app instead of `react-responsive`'s per-hook ones.
 * ~150 components on the home page use this hook; each used to rebuild both query strings and
 * register its own matchMedia + listener on every render (~9,000 calls before the home page could
 * hydrate). Same queries, same answers, same re-render on a viewport change. docs/performance.md §۳.۲۳
 */
let mobileList: MediaQueryList | undefined;
let desktopList: MediaQueryList | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

const listen = (list: MediaQueryList) => {
  if (typeof list.addEventListener === 'function') list.addEventListener('change', notify);
  else list.addListener(notify); // Safari < 14
};

const ensureLists = () => {
  if (mobileList || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  mobileList = window.matchMedia(MOBILE_QUERY);
  desktopList = window.matchMedia(DESKTOP_QUERY);
  listen(mobileList);
  listen(desktopList);
};

const subscribe = (listener: () => void) => {
  ensureLists();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// bit 1 = mobile, bit 2 = desktop (a number, so React compares snapshots by value)
const getSnapshot = () => {
  ensureLists();
  return (mobileList?.matches ? 1 : 0) | (desktopList?.matches ? 2 : 0);
};
// Also used while hydrating: the value is masked by `isClient` there anyway, and reading the real lists
// avoids a second, forced re-render of every subscriber right after hydration. On the server the lists
// do not exist, so it is 0.
const getServerSnapshot = getSnapshot;

export const useResponsive = () => {
  const [isClient, setIsClient] = useState(false);
  const matches = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (typeof window !== 'undefined') setIsClient(true);
  }, []);

  // Unchanged contract: false for both until mounted (so the first client render matches the server's).
  return {
    isDesktop: isClient ? (matches & 2) !== 0 : false,
    isMobile: isClient ? (matches & 1) !== 0 : false,
  };
};

export default useResponsive;
