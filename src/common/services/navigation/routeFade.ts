/**
 * Soft fade between pages on mobile (owner request, 2026-09-30): docs/performance.md §۳.۲۰.
 *
 * - Search → doctor profile with the navigation preview (first visit, tapped): the preview itself
 *   fades in over the search page (CSS on `[data-profile-preview]`), then the real profile replaces it.
 * - Every other client navigation to another page: a View Transition crossfades the old screen into
 *   the new one. It starts at Next's `beforeHistoryChange` — the new page's data is ready and React
 *   has not rendered it yet (measured: the old snapshot is taken before the new page's DOM exists) —
 *   so the old screen is never held while data loads; at most ROUTE_FADE_MAX_WAIT_MS while the new
 *   page renders.
 *
 * Mobile only; never with reduced motion, for shallow/query-only changes, or for iOS Back (Safari's
 * swipe-back already animates). Browsers without View Transitions switch as before. Visual only: no
 * events, no layout change.
 */

type RouterLike = {
  events: { on: (e: any, h: (...a: any[]) => void) => void; off: (e: any, h: (...a: any[]) => void) => void };
};

/** Longest the old screen may stay while the new page renders; past it the switch is instant. */
export const ROUTE_FADE_MAX_WAIT_MS = 500;

const pathOf = (url: string) => {
  let path: string;
  try {
    path = new URL(url, 'http://n').pathname;
  } catch {
    path = url.split(/[?#]/)[0];
  }
  try {
    path = decodeURI(path);
  } catch {}
  return path.replace(/\/+$/, '') || '/';
};

/** A navigation to another page (not a query/hash change on the same one) gets the fade. */
export function shouldRouteFade(fromPath: string, toUrl: string): boolean {
  return pathOf(fromPath) !== pathOf(toUrl);
}

let previewShown = false;
/** ProfileNavigationPreview: this navigation shows the preview, which fades in on its own. */
export const markNavigationPreviewShown = () => {
  previewShown = true;
};

const canAnimate = () =>
  typeof document !== 'undefined' &&
  typeof (document as any).startViewTransition === 'function' &&
  !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches &&
  !window.matchMedia?.('(min-width: 1024px)').matches;

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

export function startRouteFade(router: RouterLike): () => void {
  let finish: (() => void) | null = null;
  let popState = false;
  // Whether the navigation in progress came from Back/Forward (set at routeChangeStart).
  let pendingFromPop = false;
  // The page on screen. Not location.pathname: on Back the address already shows the destination.
  let currentPath = location.pathname;

  const onPopState = () => {
    popState = true;
  };
  const done = () => {
    finish?.();
    finish = null;
  };

  const onStart = () => {
    pendingFromPop = popState;
    popState = false;
    previewShown = false;
    done();
  };

  const onBeforeHistoryChange = (as: string, { shallow }: { shallow?: boolean } = {}) => {
    if (shallow || !shouldRouteFade(currentPath, as) || !canAnimate()) return;
    if (pendingFromPop && isIOS()) return;
    if (previewShown) return; // search → profile: the preview already faded in
    let resolve!: () => void;
    const changed = new Promise<void>(r => (resolve = r));
    const timer = setTimeout(() => resolve(), ROUTE_FADE_MAX_WAIT_MS);
    finish = () => {
      clearTimeout(timer);
      resolve();
    };
    try {
      (document as any).startViewTransition(() => changed);
    } catch {
      done();
    }
  };

  const onComplete = () => {
    currentPath = location.pathname;
    done();
  };

  // Capture: before Next's own popstate listener, which starts the route change.
  window.addEventListener('popstate', onPopState, { capture: true });
  router.events.on('routeChangeStart', onStart);
  router.events.on('beforeHistoryChange', onBeforeHistoryChange);
  // routeChangeComplete runs in the commit's microtasks (after the scroll restore): the new screen.
  router.events.on('routeChangeComplete', onComplete);
  router.events.on('routeChangeError', done);
  return () => {
    done();
    window.removeEventListener('popstate', onPopState, { capture: true });
    router.events.off('routeChangeStart', onStart);
    router.events.off('beforeHistoryChange', onBeforeHistoryChange);
    router.events.off('routeChangeComplete', onComplete);
    router.events.off('routeChangeError', done);
  };
}
