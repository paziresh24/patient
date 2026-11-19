/**
 * Client-side navigation to `/` from a full page: the home's body is its own chunk now (fullHomeLoader.tsx), so it is
 * requested the moment the navigation starts, in parallel with the page chunk — and rendered without an empty frame.
 * docs/performance.md §۳.۳۰
 */
import Router from 'next/router';
import { useEffect } from 'react';
import { preloadFullHome } from './fullHomeLoader';

const isHome = (url: string) => {
  const path = url.split(/[?#]/)[0].replace(/\/+$/, '');
  return path === '' || path === '/en';
};

export const HomeRouteWarmup = () => {
  useEffect(() => {
    const onStart = (url: string) => {
      if (isHome(url)) void preloadFullHome().catch(() => undefined);
    };
    Router.events.on('routeChangeStart', onStart);
    return () => Router.events.off('routeChangeStart', onStart);
  }, []);
  return null;
};
