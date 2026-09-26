import type { NextRouter } from 'next/router';
import { HeadManagerContext } from 'next/dist/shared/lib/head-manager-context.shared-runtime';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import { ReactNode, useContext, useEffect, useRef } from 'react';

/**
 * Keep-alive for selected pages (pages router).
 *
 * Why (docs/performance.md §۳.۵): Next unmounts the current page on every navigation, so
 * going Back from a doctor profile rebuilds the whole search page from scratch — ~5s of
 * main thread on a mid-range phone. Instead we keep the search page mounted but hidden
 * (`display: none`) while the user is elsewhere, and simply show it again on return:
 * no render, same results, same scroll position. Same idea as tab/feed retention in
 * native apps.
 *
 * While hidden the page must not react to the rest of the app:
 * - its router reads a **snapshot of its own URL/query** (see createKeptRouter), so
 *   `useRouter()`-driven effects (search params, fetching) never see the profile's URL;
 * - it gets an **inert head manager**, so its <Head> tags (title, canonical, …) leave
 *   the document head instead of leaking into the next page.
 * `router.events` subscriptions still reach it (methods are forwarded to the real router).
 */

/** Route templates (`router.pathname`) that stay alive when navigated away from. */
export const KEEP_ALIVE_ROUTES = new Set(['/s/[[...params]]']);

/** Hidden longer than this → dropped on return and rebuilt fresh (stale results). */
export const KEEP_ALIVE_MAX_HIDDEN_MS = 10 * 60 * 1000;

const SNAPSHOT_KEYS = [
  'pathname',
  'route',
  'query',
  'asPath',
  'basePath',
  'isReady',
  'isFallback',
  'isPreview',
  'isLocaleDomain',
  'locale',
  'locales',
  'defaultLocale',
  'domainLocales',
] as const;

export function snapshotRouter(router: NextRouter): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {};
  for (const key of SNAPSHOT_KEYS) {
    const value = (router as any)[key];
    snapshot[key] = key === 'query' ? { ...(value as object) } : value;
  }
  return snapshot;
}

export type KeptRouterState = { live: NextRouter; visible: boolean; snapshot: Record<string, unknown> };

/**
 * Router given to the kept page. Its identity never changes: switching the context value
 * would re-render every `useRouter()`/`next/link` consumer in the (hidden) page — hundreds
 * of Plasmic nodes, measured at ~10s on CPU x4. Instead it reads live values while visible
 * and the last visible snapshot while hidden. Methods/events always go to the live router.
 */
export function createKeptRouter(state: KeptRouterState): NextRouter {
  // eslint-disable-next-line no-undef -- ES2015 global; this repo's eslint env predates it
  return new Proxy({} as NextRouter, {
    get(_target, prop) {
      if (!state.visible && typeof prop === 'string' && prop in state.snapshot) return state.snapshot[prop];
      const value = Reflect.get(state.live, prop);
      return typeof value === 'function' ? value.bind(state.live) : value;
    },
  });
}

const inertHeadManager = { mountedInstances: new Set(), updateHead: () => undefined };

type KeptPage = {
  route: string;
  asPath: string;
  element: ReactNode;
  routerState: KeptRouterState;
  keptRouter: NextRouter;
  hiddenAt: number | null;
  /** bumped to force a fresh mount (expired while hidden) */
  generation: number;
};

function KeepAliveSlot({ visible, keptRouter, children }: { visible: boolean; keptRouter: NextRouter; children: ReactNode }) {
  const headManager = useContext(HeadManagerContext);
  return (
    <RouterContext.Provider value={keptRouter}>
      <HeadManagerContext.Provider value={visible ? headManager : (inertHeadManager as any)}>
        <div data-keep-alive={visible ? 'visible' : 'hidden'} style={{ display: visible ? 'contents' : 'none' }}>
          {children}
        </div>
      </HeadManagerContext.Provider>
    </RouterContext.Provider>
  );
}

export default function KeepAlivePages({ router, renderPage }: { router: NextRouter; renderPage: () => ReactNode }) {
  const kept = useRef<KeptPage | null>(null);
  const scroll = useRef<{ asPath: string; y: number } | null>(null);
  const keepable = KEEP_ALIVE_ROUTES.has(router.pathname);

  if (keepable) {
    const prev = kept.current;
    const expired = !!prev?.hiddenAt && Date.now() - prev.hiddenAt > KEEP_ALIVE_MAX_HIDDEN_MS;
    const fresh = !prev || expired;
    // Back to the exact URL it was hidden at: reuse the same element so React bails out and
    // nothing re-renders. Any other case renders normally with the new props/query.
    const returning = !fresh && prev.hiddenAt !== null && prev.asPath === router.asPath;
    const routerState: KeptRouterState = fresh ? { live: router, visible: true, snapshot: {} } : prev.routerState;
    routerState.live = router;
    routerState.visible = true;
    routerState.snapshot = snapshotRouter(router);
    kept.current = {
      route: router.pathname,
      asPath: router.asPath,
      element: returning ? prev.element : renderPage(),
      routerState,
      keptRouter: fresh ? createKeptRouter(routerState) : prev.keptRouter,
      hiddenAt: null,
      generation: (prev?.generation ?? 0) + (expired ? 1 : 0),
    };
    if (expired) scroll.current = null; // fresh page starts at the top
  } else if (kept.current) {
    kept.current.routerState.visible = false;
    if (kept.current.hiddenAt === null) kept.current.hiddenAt = Date.now();
  }

  useEffect(() => {
    const onStart = () => {
      if (KEEP_ALIVE_ROUTES.has(router.pathname)) scroll.current = { asPath: router.asPath, y: window.scrollY };
    };
    // After Next's own scroll handling (it may scroll to top), put the user back where they were.
    const onComplete = () => {
      if (KEEP_ALIVE_ROUTES.has(router.pathname) && scroll.current?.asPath === router.asPath) {
        window.scrollTo(0, scroll.current.y);
      }
    };
    router.events.on('routeChangeStart', onStart);
    router.events.on('routeChangeComplete', onComplete);
    return () => {
      router.events.off('routeChangeStart', onStart);
      router.events.off('routeChangeComplete', onComplete);
    };
  }, [router]);

  return (
    <>
      {kept.current && (
        <KeepAliveSlot key={`${kept.current.route}#${kept.current.generation}`} visible={keepable} keptRouter={kept.current.keptRouter}>
          {kept.current.element}
        </KeepAliveSlot>
      )}
      {!keepable && renderPage()}
    </>
  );
}
