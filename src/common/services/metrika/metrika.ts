/**
 * Yandex Metrika.
 *
 * Two counters:
 * - SITE (97948198): GTM (GTM-P5RPLDP) fires `ym(97948198, "reachGoal", …)` for booking, payment,
 *   online-visit and dashboard goals on every page. Nothing initialised it after the search-page
 *   loader was removed (patient e1fc0a088, 2026-10-26), so each of those tags threw
 *   «ym is not defined»: ~141k RUM errors a day (2026-11-22) and no goals reached Metrika.
 * - SEARCH (98010713): the search pages' own counter (the old Plasmic `loadMetrika` step), with Webvisor.
 *
 * How it loads, so it can never break or slow a page:
 * - `METRIKA_STUB_SCRIPT` is Yandex's own queue stub, inlined in <head> (_document). Every `ym(...)` call —
 *   ours and GTM's — is queued from the first byte and replayed by tag.js, so there is no ReferenceError
 *   even when tag.js is late, blocked or never arrives.
 * - tag.js itself (~220 KB) comes straight from mc.yandex.ru (not through apigw: the old
 *   /third-parties/yandex proxy 504'd because asia's egress cannot reach mc.yandex.ru), and only when GTM is
 *   let in (idle / first interaction on doctor pages) with next/script `lazyOnload`, so it never delays
 *   LCP, hydration or the load event.
 * - Counters are initialised with `defer: true` and page views are sent by hand on every route change
 *   (Next is a SPA). Private screens (messenger, calls) get no page view, and their content is hidden
 *   from Webvisor with Metrika's `ym-hide-content` / `ym-disable-keys` classes.
 */
export const METRIKA_TAG_URL = 'https://mc.yandex.ru/metrika/tag.js';

export const METRIKA_SITE_COUNTER = 97948198;
export const METRIKA_SEARCH_COUNTER = 98010713;

export const METRIKA_STUB_SCRIPT =
  'window.ym=window.ym||function(){(window.ym.a=window.ym.a||[]).push(arguments)};window.ym.l=window.ym.l||1*new Date();';

const BASE_OPTIONS = { defer: true, clickmap: true, trackLinks: true, accurateTrackBounce: true };

const COUNTER_OPTIONS: Record<number, Record<string, unknown>> = {
  [METRIKA_SITE_COUNTER]: { ...BASE_OPTIONS, webvisor: false },
  [METRIKA_SEARCH_COUNTER]: { ...BASE_OPTIONS, webvisor: true },
};

const PRIVATE_CLASSES = ['ym-hide-content', 'ym-disable-keys'];

type YmFn = (...args: unknown[]) => void;

export function isMetrikaPrivatePath(pathname: string): boolean {
  return pathname.startsWith('/_/chats') || pathname.startsWith('/_/calls');
}

export function countersForPath(pathname: string): number[] {
  if (isMetrikaPrivatePath(pathname)) return [];
  const isSearch = pathname === '/s' || pathname.startsWith('/s/');
  return isSearch ? [METRIKA_SITE_COUNTER, METRIKA_SEARCH_COUNTER] : [METRIKA_SITE_COUNTER];
}

const initialised = new Set<number>();
/** Last URL seen (dedupes re-renders) and last public URL sent (the next hit's referer; never a private screen). */
let lastSeenUrl: string | null = null;
let lastPublicUrl: string | null = null;

function ym(): YmFn | undefined {
  if (typeof window === 'undefined') return undefined;
  const fn = (window as unknown as { ym?: YmFn }).ym;
  return typeof fn === 'function' ? fn : undefined;
}

function safe(fn: () => void) {
  try {
    fn();
  } catch {
    /* analytics must never break the page */
  }
}

/** Call on the first render and after every route change. `pathname` is the route pattern, `url` the full URL. */
export function trackMetrikaPage(pathname: string, url: string, firstReferrer = ''): void {
  if (typeof window === 'undefined') return;
  const isPrivate = isMetrikaPrivatePath(pathname);
  safe(() => {
    const body = document.body;
    if (body) PRIVATE_CLASSES.forEach(c => body.classList.toggle(c, isPrivate));
  });

  if (url === lastSeenUrl) return;
  lastSeenUrl = url;
  const call = ym();
  if (!call || isPrivate) return;
  const referer = lastPublicUrl ?? firstReferrer;
  for (const id of countersForPath(pathname)) {
    safe(() => {
      if (!initialised.has(id)) {
        call(id, 'init', COUNTER_OPTIONS[id]);
        initialised.add(id);
      }
      call(id, 'hit', url, { referer });
    });
  }
  lastPublicUrl = url;
}
