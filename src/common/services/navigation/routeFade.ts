/**
 * Soft fade between search results and a doctor profile on mobile (owner request, 2026-09-30):
 * docs/performance.md §۳.۲۰.
 *
 * - Search → profile with the navigation preview (first visit, tapped): the preview itself fades in
 *   over the search page (CSS on `[data-profile-preview]`), then the real profile replaces it.
 * - Every other search ↔ profile change (Back to the kept-alive search page, a revisited profile
 *   with no preview): a View Transition crossfades the old screen into the new one.
 *
 * Mobile only, only this pair of routes, never with reduced motion, never for iOS Back (Safari's
 * swipe-back already animates). Browsers without View Transitions simply switch as before. Visual
 * only: no events, no layout change.
 */

type RouterLike = {
  events: { on: (e: any, h: (...a: any[]) => void) => void; off: (e: any, h: (...a: any[]) => void) => void };
};

export type FadeDirection = 'forward' | 'back';

/** Longest the old screen may stay frozen waiting for the new page; past it the switch is instant. */
export const ROUTE_FADE_MAX_WAIT_MS = 500;

const isSearchPath = (path: string) => /^\/s(\/|$)/.test(path);
const isProfilePath = (path: string) => /^\/dr\/[^/]+/.test(path);
const pathOf = (url: string) => {
  try {
    return new URL(url, 'http://n').pathname;
  } catch {
    return url.split(/[?#]/)[0];
  }
};

/** Which fade (if any) a navigation from `fromPath` to `toUrl` gets. */
export function routeFadeDirection(fromPath: string, toUrl: string): FadeDirection | null {
  const to = pathOf(toUrl);
  const from = pathOf(fromPath);
  if (isSearchPath(from) && isProfilePath(to)) return 'forward';
  if (isProfilePath(from) && isSearchPath(to)) return 'back';
  return null;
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
  // The page on screen. Not location.pathname: on Back the address already shows the destination
  // when routeChangeStart fires.
  let currentPath = location.pathname;
  const onPopState = () => {
    popState = true;
  };

  const done = () => {
    finish?.();
    finish = null;
  };
  const onComplete = () => {
    currentPath = location.pathname;
    done();
  };

  const onStart = (url: string, { shallow }: { shallow?: boolean } = {}) => {
    const wasPop = popState;
    popState = false;
    done();
    if (shallow) return;
    const direction = routeFadeDirection(currentPath, url);
    if (!direction || !canAnimate()) return;
    if (direction === 'back' && wasPop && isIOS()) return;
    previewShown = false;
    // After every routeChangeStart listener (the preview marks itself there), before the new page
    // renders: the transition must capture the old screen.
    queueMicrotask(() => {
      if (direction === 'forward' && previewShown) return;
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
    });
  };

  // Capture: before Next's own popstate listener, which starts the route change.
  window.addEventListener('popstate', onPopState, { capture: true });
  router.events.on('routeChangeStart', onStart);
  // routeChangeComplete runs in the commit's microtasks (after the scroll restore): the new screen.
  router.events.on('routeChangeComplete', onComplete);
  router.events.on('routeChangeError', done);
  return () => {
    done();
    window.removeEventListener('popstate', onPopState, { capture: true });
    router.events.off('routeChangeStart', onStart);
    router.events.off('routeChangeComplete', onComplete);
    router.events.off('routeChangeError', done);
  };
}
