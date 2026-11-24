/**
 * The lean-page switch (docs/performance.md §۳.۳۰). Small on purpose: `_app` imports it on every page.
 *
 * A page may set `Component.lean = (pageProps) => boolean`; when it says yes, `_app` renders only the page (no
 * global provider tree). Every other page gets `FullApp` — the whole tree every page had before.
 *
 * A lean page can later hand over to the full app: `requestFullPage()` loads the full app's chunk (and whatever the
 * page registered with `onFullPage`, e.g. its full body) and only then flips `_app`, so the swap never paints an
 * empty frame. The lean `/` does this for visitors it does not serve itself (a doctor, the app's web view…): from
 * then on the page is exactly today's full page.
 */
import dynamic from 'next/dynamic';
import { useSyncExternalStore } from 'react';
import { preloadDynamic } from '@/common/utils/preloadDynamic';

/**
 * Rendered on the server and preloaded before hydration on every non-lean page (next/dynamic), so nothing changes
 * for them. `preload()` (below) makes its first client render synchronous: next/dynamic otherwise draws one empty
 * frame while it resolves a module that is already there.
 */
// webpackPrefetch: on a lean page the browser fetches the full app's chunks at its lowest priority once `_app` is
// in (`<link rel=prefetch>`, never ahead of the page's own requests); they are evaluated only when needed (below).
export const FullApp = dynamic(() => import(/* webpackChunkName: "full-app", webpackPrefetch: true */ './fullApp'));

let fullAppPromise: Promise<unknown> | null = null;
let fullAppReady = false;
let fullPageRequested = false;
const extraLoaders = new Set<() => Promise<unknown>>();
const listeners = new Set<() => void>();

/** Fetch + evaluate the full app's chunk (idempotent). The lean page calls it in idle, so a navigation to a full page does not wait for it. */
export const loadFullApp = (): Promise<unknown> => {
  fullAppPromise ??= preloadDynamic(FullApp).then(() => {
    fullAppReady = true;
  });
  return fullAppPromise;
};

/** Something the full page needs before the swap (e.g. the page's full body chunk). */
export const onFullPage = (load: () => Promise<unknown>) => {
  extraLoaders.add(load);
};

/** Hand the current lean page over to the full app, once its code is in. */
export const requestFullPage = () => {
  if (fullPageRequested) return;
  fullPageRequested = true;
  void Promise.all([loadFullApp(), ...Array.from(extraLoaders, load => load().catch(() => undefined))])
    .then(() => listeners.forEach(listener => listener()))
    .catch(() => undefined);
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const isFullPageReady = () => fullPageRequested && fullAppReady;

/** true once `requestFullPage()` ran and the code is in. */
export const useFullPageRequested = () => useSyncExternalStore(subscribe, isFullPageReady, () => false);

/** For tests. */
export const __resetLeanPage = () => {
  fullAppPromise = null;
  fullAppReady = false;
  fullPageRequested = false;
  extraLoaders.clear();
};
