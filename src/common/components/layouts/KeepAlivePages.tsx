import { GrowthBookContext } from '@growthbook/growthbook-react';
import * as plasmicHost from '@plasmicapp/host';
import type { NextRouter } from 'next/router';
import { HeadManagerContext } from 'next/dist/shared/lib/head-manager-context.shared-runtime';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import { Context, ReactNode, useContext, useEffect, useRef } from 'react';
import { createKeepAliveShownEmitter, KeepAliveShownContext, KeepAliveShownEmitter } from '@/common/hooks/useKeepAliveShown';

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
  // Target MUST be the real router (never `{}`): `in`/`Object.keys` go to the target, and
  // next/link picks the pages-router call signature via `'beforePopState' in router` — with
  // an empty target it switched to the app-router signature and every card tap hard-navigated
  // to a 404. The live router instance never changes, so pinning it as target is safe.
  // eslint-disable-next-line no-undef -- ES2015 global; this repo's eslint env predates it
  return new Proxy(state.live, {
    get(_target, prop) {
      if (!state.visible && typeof prop === 'string' && prop in state.snapshot) return state.snapshot[prop];
      const value = Reflect.get(state.live, prop);
      return typeof value === 'function' ? value.bind(state.live) : value;
    },
  });
}

/**
 * Context stabilization at the kept-page boundary.
 *
 * Several app-level providers hand out a *new object* on every App render even when nothing
 * changed (Plasmic's GlobalActionsProvider has no memo at all; DataProvider re-wraps on every
 * `data` identity; GrowthBookProvider re-creates `{ growthbook }`). A kept page consumes them
 * everywhere (every Plasmic node), so without this every navigation re-rendered the whole
 * hidden page — measured slower than not keeping it at all.
 *
 * Rule: keep handing out the previous value while its *content* is unchanged. Functions and
 * class instances compare by identity, plain objects/arrays structurally. While hidden the
 * value is frozen outright.
 */

/** Attribute keys that follow the current URL; the kept page's own URL is what matters. */
const URL_ATTRIBUTE_KEYS = new Set(['url', 'host', 'timeZone']); // follow the current URL, or re-set with cosmetic format differences

export function sameContent(a: unknown, b: unknown, depth = 0, path = ''): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (depth > 6) return false;
  const proto = Object.getPrototypeOf(a);
  if (proto !== Object.getPrototypeOf(b)) return false;
  if (Array.isArray(a)) {
    const bArr = b as unknown[];
    return a.length === bArr.length && a.every((v, i) => sameContent(v, bArr[i], depth + 1, path));
  }
  if (proto !== Object.prototype && proto !== null) return false; // class instances: identity only
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const ignore = path.endsWith('attributes') ? URL_ATTRIBUTE_KEYS : null;
  const keys = Object.keys(ao).concat(Object.keys(bo).filter(key => !(key in ao)));
  for (const key of keys) {
    if (ignore?.has(key)) continue;
    if (!sameContent(ao[key], bo[key], depth + 1, key)) return false;
  }
  return true;
}

/**
 * GrowthBook's context is `{ growthbook }`, re-created on every render around the same
 * instance. Consumers only observe *evaluated flag values*, so that is the fingerprint.
 * Attributes are deliberately not part of it: several places (app, Plasmic side effects)
 * keep re-setting them with cosmetic differences (e.g. `timeZone` formats), which used to
 * slip through and re-render the whole kept page. If an attribute change really flips a
 * flag, the evaluated values differ and the page re-renders — as it should.
 */
function growthbookFingerprint(value: any): string {
  const gb = value?.growthbook;
  if (!gb) return 'none';
  const evaluated: Record<string, unknown> = {};
  for (const key of Object.keys(gb.getFeatures?.() ?? {})) {
    try {
      evaluated[key] = gb.getFeatureValue(key, null);
    } catch {
      evaluated[key] = '!';
    }
  }
  return `${gb.ready}|${JSON.stringify(evaluated)}`;
}

/**
 * GrowthBook state is only meaningful for the page whose URL it carries. Around a
 * navigation the `url` attribute flips between pages (the page being left and _app both
 * re-set it; measured ~450ms, seconds on slow phones), flipping URL-targeted flags. While
 * the attribute is not this page's URL, keep the previous value instead of re-rendering
 * the whole kept page for a transient state.
 */
function growthbookUrlIsCurrent(url: unknown): boolean {
  return typeof window === 'undefined' || typeof url !== 'string' || url === window.location.href;
}

type Stabilized = {
  context: Context<any>;
  /** false → the live value is transient; keep the held one */
  trusted?: (value: any) => boolean;
  /** fingerprint of the value's observable state; default: structural comparison */
  fingerprint?: (value: any) => string;
};

const STABILIZED_CONTEXTS: Stabilized[] = [
  { context: (plasmicHost as any).DataContext, trusted: (v: any) => growthbookUrlIsCurrent(v?.Growthbook?.attributes?.url) },
  { context: (plasmicHost as any).GlobalActionsContext },
  // `{ growthbook }` is re-created on every render and the instance is always the same, so
  // compare what consumers actually observe (readiness, features, non-URL attributes).
  {
    context: GrowthBookContext,
    fingerprint: growthbookFingerprint,
    trusted: (v: any) => growthbookUrlIsCurrent(v?.growthbook?.getAttributes?.().url),
  },
].filter(entry => !!entry.context);

function StableContext({ entry, frozen, children }: { entry: Stabilized; frozen: boolean; children: ReactNode }) {
  const live = useContext(entry.context);
  const held = useRef(live);
  const heldFingerprint = useRef(entry.fingerprint?.(live));
  if (!frozen && held.current !== live && (entry.trusted?.(live) ?? true)) {
    const nextFingerprint = entry.fingerprint?.(live);
    const same = entry.fingerprint
      ? held.current?.growthbook === live?.growthbook && heldFingerprint.current === nextFingerprint
      : sameContent(held.current, live);
    if (!same) {
      held.current = live;
      heldFingerprint.current = nextFingerprint;
    }
  }
  return <entry.context.Provider value={held.current}>{children}</entry.context.Provider>;
}

function StabilizeContexts({ frozen, children }: { frozen: boolean; children: ReactNode }) {
  const tree = STABILIZED_CONTEXTS.reduceRight<ReactNode>(
    (inner, entry) => (
      <StableContext entry={entry} frozen={frozen}>
        {inner}
      </StableContext>
    ),
    children,
  );
  return <>{tree}</>;
}

const sameInputs = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

const inertHeadManager = { mountedInstances: new Set(), updateHead: () => undefined };

type KeptPage = {
  /** what the element was built from; unchanged → the same element is reused */
  pageInputs: unknown;
  route: string;
  asPath: string;
  element: ReactNode;
  routerState: KeptRouterState;
  keptRouter: NextRouter;
  hiddenAt: number | null;
  /** bumped to force a fresh mount (expired while hidden) */
  generation: number;
};

function KeepAliveSlot({
  visible,
  returning,
  keptRouter,
  children,
}: {
  visible: boolean;
  /** the render that shows the page again: keep contexts frozen for this one render, so
   * transient app state from the page being left (e.g. its GrowthBook attributes) cannot
   * trigger a full re-render; later renders compare against the pre-hide values as usual */
  returning: boolean;
  keptRouter: NextRouter;
  children: ReactNode;
}) {
  const headManager = useContext(HeadManagerContext);
  const shown = useRef<KeepAliveShownEmitter | null>(null);
  if (!shown.current) shown.current = createKeepAliveShownEmitter();

  // After the page is committed visible again: let it redo what used to run on remount
  // (analytics events that must behave exactly as before — see useKeepAliveShown).
  useEffect(() => {
    if (returning) shown.current?.emit();
  }, [returning]);

  return (
    <RouterContext.Provider value={keptRouter}>
      <KeepAliveShownContext.Provider value={shown.current}>
        <HeadManagerContext.Provider value={visible ? headManager : (inertHeadManager as any)}>
          <StabilizeContexts frozen={!visible || returning}>
            <div data-keep-alive={visible ? 'visible' : 'hidden'}>
              {children}
            </div>
          </StabilizeContexts>
        </HeadManagerContext.Provider>
      </KeepAliveShownContext.Provider>
    </RouterContext.Provider>
  );
}

export default function KeepAlivePages({
  router,
  renderPage,
  pageInputs,
}: {
  router: NextRouter;
  renderPage: () => ReactNode;
  /**
   * The identity of what renderPage() depends on (Next's page Component + pageProps).
   * _app re-renders for its own reasons (user store, network status, …); rebuilding the
   * page element then re-renders the whole kept page for nothing — which happened right
   * after returning and cost multi-second locks. Same inputs → same element.
   */
  pageInputs?: unknown[];
}) {
  // The kept router must wrap the *public* router (what useRouter() returns: methods are own
  // properties), not _app's `props.router` (the Router class instance: methods on the
  // prototype). Consumers destructure it — useSearchRouting does `{ query, ...router }` — and
  // object rest copies own properties only, so with the class instance `router.push` was gone
  // and every search filter silently threw.
  const publicRouter = useContext(RouterContext) ?? router;
  const kept = useRef<KeptPage | null>(null);
  const scroll = useRef<{ asPath: string; y: number } | null>(null);
  const keepable = KEEP_ALIVE_ROUTES.has(router.pathname);
  let returningRender = false;

  if (keepable) {
    const prev = kept.current;
    const expired = !!prev?.hiddenAt && Date.now() - prev.hiddenAt > KEEP_ALIVE_MAX_HIDDEN_MS;
    const fresh = !prev || expired;
    // Back to the exact URL it was hidden at: reuse the same element so React bails out and
    // nothing re-renders. Any other case renders normally with the new props/query.
    const returning = !fresh && prev.hiddenAt !== null && prev.asPath === router.asPath;
    returningRender = returning;
    const routerState: KeptRouterState = fresh ? { live: publicRouter, visible: true, snapshot: {} } : prev.routerState;
    routerState.live = publicRouter;
    routerState.visible = true;
    routerState.snapshot = snapshotRouter(router);
    kept.current = {
      route: router.pathname,
      asPath: router.asPath,
      pageInputs,
      element:
        returning || (!fresh && sameInputs(prev.pageInputs, pageInputs) && prev.asPath === router.asPath)
          ? prev.element
          : renderPage(),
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
        <KeepAliveSlot
          key={`${kept.current.route}#${kept.current.generation}`}
          visible={keepable}
          returning={returningRender}
          keptRouter={kept.current.keptRouter}
        >
          {kept.current.element}
        </KeepAliveSlot>
      )}
      {!keepable && renderPage()}
    </>
  );
}
