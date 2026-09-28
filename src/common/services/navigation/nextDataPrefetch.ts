import { formatWithValidation } from 'next/dist/shared/lib/router/utils/format-url';
import getAssetPathFromRoute from 'next/dist/shared/lib/router/utils/get-asset-path-from-route';
import { isDynamicRoute } from 'next/dist/shared/lib/router/utils/is-dynamic';
import { searchParamsToUrlQuery } from 'next/dist/shared/lib/router/utils/querystring';
import { removeTrailingSlash } from 'next/dist/shared/lib/router/utils/remove-trailing-slash';
import { getRouteMatcher } from 'next/dist/shared/lib/router/utils/route-matcher';
import { getRouteRegex } from 'next/dist/shared/lib/router/utils/route-regex';

/**
 * Intent prefetch for `getServerSideProps` data.
 *
 * The pages router never prefetches SSP data: `router.prefetch` (fired by `next/link` on
 * hover/touch) only warms JS, and — because `middleware.ts` exists — sends a data request
 * the server deliberately answers with an empty `x-middleware-skip` body. So every
 * navigation still blocks on a fresh `/_next/data/…json` round trip.
 *
 * On a touch/hover of an internal link we fetch the *exact* URL the router is about to
 * fetch, with the same headers. If the page answers with a cacheable response (all
 * `withCSR` pages, profile soft shell) the router's own fetch ~100ms later is served from
 * the browser HTTP cache. Nothing of Next's internal state is touched — the HTTP cache is
 * the only coupling. See docs/performance.md.
 *
 * `buildNextDataHref` mirrors Next 14.1 `router.change()` + `pageLoader.getDataHref()`;
 * its spec pins the output to URLs captured from production. Re-check on a Next upgrade.
 */

type Query = Record<string, string | string[]>;

const INTERNAL_PAGES = /^\/(_app|_error|_document|404|500|api)(\/|$)/;

export function resolvePage(cleanPathname: string, pages: string[]): string | null {
  if (pages.includes(cleanPathname)) return cleanPathname;
  // `sortedPages` is already specificity-sorted, same list the router walks.
  return pages.find(page => isDynamicRoute(page) && getRouteRegex(page).re.test(cleanPathname)) ?? null;
}

export function buildNextDataHref(params: {
  /** pathname + search, as it would appear in the address bar (`/dr/x/?a=1`) */
  asPath: string;
  pages: string[];
  buildId: string;
  locale?: string;
}): { dataHref: string; page: string } | null {
  const { asPath, pages, buildId, locale } = params;
  const url = new URL(asPath, 'http://n');
  const cleanPathname = removeTrailingSlash(url.pathname);
  const page = resolvePage(cleanPathname, pages);
  if (!page || INTERNAL_PAGES.test(page)) return null;

  // router.change(): query from the URL first, then route params assigned on top.
  const query: Query = searchParamsToUrlQuery(url.searchParams) as Query;
  if (isDynamicRoute(page)) {
    let routeMatch: ReturnType<ReturnType<typeof getRouteMatcher>>;
    try {
      routeMatch = getRouteMatcher(getRouteRegex(page))(url.pathname);
    } catch {
      return null; // malformed percent-encoding
    }
    if (!routeMatch) return null;
    Object.assign(query, routeMatch);
  }
  const { search } = new URL(formatWithValidation({ pathname: page, query }), 'http://n');

  // pageLoader.getDataHref({ skipInterpolation: true }): the *as* pathname, locale-prefixed.
  const localized = locale ? `/${locale}${cleanPathname === '/' ? '' : cleanPathname}` : cleanPathname;
  const dataRoute = getAssetPathFromRoute(removeTrailingSlash(localized), '.json');
  return { dataHref: `/_next/data/${buildId}${dataRoute}${search}`, page };
}

type NextWindow = Window & {
  __BUILD_MANIFEST?: { sortedPages?: string[] };
  __SSG_MANIFEST?: Set<string>;
  __NEXT_DATA__?: { buildId?: string };
};

type RouterLike = { locale?: string; locales?: string[]; asPath: string; prefetch?: (url: string) => Promise<void> };

const HOVER_INTENT_MS = 80;

/**
 * Attaches the document-level listeners. Returns a cleanup function.
 * Skips: other origins, new tabs/downloads, same page, SSG pages (Next already prefetches
 * those), Save-Data, and page templates that answered `no-store` once (nothing to gain).
 */
export function startNextDataPrefetch(router: RouterLike): () => void {
  const w = window as NextWindow;
  const requested = new Set<string>();
  const uncacheablePages = new Set<string>();
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;

  const prefetchAnchor = (anchor: HTMLAnchorElement) => {
    try {
      if ((navigator as any)?.connection?.saveData) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download') || anchor.dataset.noDataPrefetch !== undefined) return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin) return;
      const asPath = url.pathname + url.search;
      if (asPath === router.asPath) return;
      const firstSegment = url.pathname.split('/')[1];
      if (router.locales?.includes(firstSegment)) return; // explicit locale switch

      const pages = w.__BUILD_MANIFEST?.sortedPages;
      const buildId = w.__NEXT_DATA__?.buildId;
      if (!pages || !buildId) return;

      const built = buildNextDataHref({ asPath, pages, buildId, locale: router.locale });
      if (!built || requested.has(built.dataHref) || uncacheablePages.has(built.page)) return;
      if (w.__SSG_MANIFEST?.has(built.page)) return;
      requested.add(built.dataHref);

      // The destination's JS too: next/link only prefetches links it renders with prefetch on
      // (viewport-visible, not `prefetch={false}`, not plain <a>/router.push). RUM showed
      // /center/[slug] waiting p75 ~1.2s on its chunks. router.prefetch dedupes by route.
      void router.prefetch?.(asPath)?.catch(() => undefined);

      // Same request shape as Next's fetchRetry(), so the HTTP cache entry is reusable.
      void fetch(built.dataHref, { credentials: 'same-origin', headers: { 'x-nextjs-data': '1' } })
        .then(response => {
          const cacheControl = response.headers.get('cache-control') ?? '';
          if (/no-store/.test(cacheControl)) uncacheablePages.add(built.page);
          if (!response.ok || /no-store/.test(cacheControl)) requested.delete(built.dataHref);
        })
        .catch(() => requested.delete(built.dataHref));
    } catch {
      // Prefetch is best-effort; never let it break a tap.
    }
  };

  const anchorFrom = (event: Event) =>
    (event.target instanceof Element ? event.target.closest('a[href]') : null) as HTMLAnchorElement | null;

  const onTouch = (event: Event) => {
    const anchor = anchorFrom(event);
    if (anchor) prefetchAnchor(anchor);
  };
  const onMouseOver = (event: Event) => {
    const anchor = anchorFrom(event);
    clearTimeout(hoverTimer);
    if (anchor) hoverTimer = setTimeout(() => prefetchAnchor(anchor), HOVER_INTENT_MS);
  };

  const opts = { capture: true, passive: true };
  document.addEventListener('touchstart', onTouch, opts);
  document.addEventListener('mousedown', onTouch, opts);
  document.addEventListener('mouseover', onMouseOver, opts);
  return () => {
    clearTimeout(hoverTimer);
    document.removeEventListener('touchstart', onTouch, opts);
    document.removeEventListener('mousedown', onTouch, opts);
    document.removeEventListener('mouseover', onMouseOver, opts);
  };
}
