/**
 * The lean home page (docs/performance.md §۳.۳۰) — what `/` renders for a plain browser visit (leanEligibility.ts).
 * Same markup as the full home, much less JS before it is interactive:
 *
 * - static, never hydrated (server HTML only, their code never reaches the browser — server/renderStatic.tsx):
 *   the logo, the shortcuts, the app banner, the SEO line;
 * - the search box: the page's own island, hydrated with the page (searchIsland.tsx, next/dynamic, its chunks in the HTML);
 * - deferred islands (islands/), hydrated after idle or at the first touch, with the click replayed: the header
 *   with the session (getMe, profile menu, login modal, notifications, menus) and `_app`'s per-page work
 *   (GrowthBook, RUM, attribution…; GTM once the boot work is done or at the first interaction), the city script, recent searches, consult promote, footer, bottom bar.
 *
 * Doctors, the app's web view, the new app shell and installed PWAs hand over to the full home (handOver.tsx).
 * The full app's code and the search page's chunks are prefetched early at low priority and evaluated after the
 * islands or at the first touch of the search box, so home → /s does not wait for them.
 */
import { loadFullApp, onFullPage } from '@/common/components/layouts/leanPage';
import { preloadFullHome } from '@/modules/home/views/fullHomeLoader';
import { HomeSeo } from '@/modules/home/views/homeSeo';
import { NextRouter, useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import { FormEvent, memo, Suspense, useCallback, useEffect, useRef } from 'react';
import { markBootSettled, whenBootSettledOrInteraction } from './bootSettled';
import { handOverAtBoot } from './handOverAtBoot';
import {
  BottomNavIsland,
  ConsultIsland,
  FooterIsland,
  HealthAssistantsIsland,
  ISLAND_STAGES,
  LocationScriptIsland,
  RecentIsland,
  SessionHeaderIsland,
} from './islands';
import { ISLAND_CAPTURE_JS, nextIdle, startIslands, whenIslandReady, whenPageIdle } from './islands/island';
import { labHomeRootClass } from './labHomeStyles';
import { StaticPart } from './staticPart';

// next/dynamic with SSR: the island's chunks are script tags of the HTML, ready before hydration, so it hydrates in
// the page's own pass (React.lazy fetched them only once this module ran, ~1.2 s later at CPU ×4). The one
// deliberate exception to "island chunks stay out of the first scripts" (islands/island.tsx): the search box is
// what the page is for.
const SearchIsland = dynamic(() => import(/* webpackChunkName: "lean-search" */ './searchIsland'));

// The full home is what a hand-over renders: have its code before `_app` switches (leanPage.ts).
onFullPage(preloadFullHome);

/**
 * Before any bundle: the form's field is named like the search URL wants it, and its action carries the visitor's
 * city (the HTML is shared by the CDN, so the server cannot put it there).
 */
const PRE_JS = `(function(){var f=document.getElementById('lean-search');if(!f)return;f.querySelectorAll('input[name=searchInput]').forEach(function(i){i.name='text'});
try{var m=document.cookie.match(/(?:^|; )new-city=([^;]*)/);if(m){var c=JSON.parse(decodeURIComponent(m[1]));if(c&&c.en_slug&&c.en_slug!=='ir'&&String(c.id)!=='-1')f.action='/s/'+encodeURIComponent(c.en_slug)+'/';}}catch(e){}})();`;

export interface LeanHomeProps {
  lean: true;
  leanHome: {
    staticKey: string;
    healthAssistantsButton: boolean;
    showConsultServices: boolean;
  };
  themeConfing?: Record<string, unknown>;
  query?: Record<string, unknown>;
  host?: string;
}

let searchRouteWarm: Promise<unknown> | null = null;
/**
 * Everything a navigation to `/s` needs on the client: the full app's code (every page but the lean home renders in
 * it) and the search page's module, fetched *and evaluated* (`priority` → `loadPage`), so Enter or a shortcut only
 * fetches the page's data. Once per page load: in idle after the islands, or at the first touch of the box.
 */
const warmSearchRoute = (router: NextRouter) => {
  searchRouteWarm ??= Promise.all([
    loadFullApp().catch(() => undefined),
    router.prefetch('/s/[[...params]]', undefined, { priority: true }).catch(() => undefined),
  ]);
  return searchRouteWarm;
};

/** The search box slot: a real GET form before JS, the native box once its island hydrated. */
const SearchSlot = memo(() => {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  // the first touch / focus / key in the box: whoever opens it is about to search and needs the search page now,
  // not in idle. Measured: waiting for the first key left Enter → /s ~2.5 s slower than today (the full app was
  // still being evaluated); starting at the tap keeps Enter as fast as today and the panel still opens earlier.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return undefined;
    const events = ['pointerdown', 'touchstart', 'focusin', 'keydown'] as const;
    const onIntent = () => {
      events.forEach(type => form.removeEventListener(type, onIntent, true));
      void warmSearchRoute(router);
    };
    events.forEach(type => form.addEventListener(type, onIntent, { capture: true, passive: true }));
    return () => events.forEach(type => form.removeEventListener(type, onIntent, true));
    // the router is Next's single instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const islandReady = useRef(false);
  const onReady = useCallback(() => {
    islandReady.current = true;
  }, []);
  // Until the island runs, the browser submits the form itself; then the box navigates (client-side) on Enter.
  const onSubmit = useCallback((event: FormEvent) => {
    if (islandReady.current) event.preventDefault();
  }, []);
  return (
    <>
      <form ref={formRef} id="lean-search" action="/s/" method="get" onSubmit={onSubmit} className="contents" role="search">
        <Suspense fallback={null}>
          <SearchIsland onReady={onReady} />
        </Suspense>
        <input type="hidden" name="ref" value="search_suggestion_box" />
        <button type="submit" tabIndex={-1} aria-hidden className="sr-only">
          جستجو
        </button>
      </form>
      <script dangerouslySetInnerHTML={{ __html: PRE_JS }} />
    </>
  );
});
SearchSlot.displayName = 'SearchSlot';

const LeanHome = (props: LeanHomeProps) => {
  const router = useRouter();
  const { staticKey, healthAssistantsButton, showConsultServices } = props.leanHome;

  useEffect(() => {
    if (handOverAtBoot()) return;
    startIslands(ISLAND_STAGES);
    // GrowthBook is not started here: the page's own flags come from the server, and the first client code that
    // reads flags is the session island, which starts GrowthBook when it hydrates (appGlobals.tsx). §۳.۳۱
    // Listen for the first interaction from now on: GTM waits for it or for the end of the chain below (bootSettled.ts).
    void whenBootSettledOrInteraction();
    void whenPageIdle().then(async () => {
      // a failed chunk must not hold back the rest of the chain (GTM waits for its end)
      await import('./leanBoot')
        .then(({ sendHomePageLoad }) => sendHomePageLoad({ healthAssistantsButton }))
        .catch(() => undefined);
      // What today's home does after hydration — the search page's chunks, the full app's code (every other page
      // renders inside it), then the patient routes. The first two start once the header island is in (it is the
      // biggest one), in parallel with the small ones, so a navigation soon after load does not wait for them.
      // The search page's chunks are fetched (low priority, not evaluated) once the header island is in; the full
      // app's chunks are already being prefetched (leanPage.ts). Both are evaluated after the islands, or as soon as
      // somebody types in the box (SearchSlot).
      await Promise.race([whenIslandReady('session-header'), new Promise(resolve => setTimeout(resolve, 6000))]);
      await nextIdle();
      void router.prefetch('/s/[[...params]]').catch(() => undefined);
      await Promise.race([
        Promise.all(ISLAND_STAGES.flat().filter(name => name !== 'health' || healthAssistantsButton).map(whenIslandReady)),
        new Promise(resolve => setTimeout(resolve, 8000)),
      ]);
      await nextIdle();
      const warm = warmSearchRoute(router);
      // its download is low priority: on a slow network GTM does not wait for all of it
      await Promise.race([warm, new Promise(resolve => setTimeout(resolve, 6000))]);
      await nextIdle();
      markBootSettled();
      await warm;
      await nextIdle();
      void import('@/common/utils/warmAppShell').then(m => m.warmAppShell(router));
    });
    // mount only: the islands, analytics and prefetches start once per page load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <HomeSeo query={props.query} host={props.host} />
      <script dangerouslySetInnerHTML={{ __html: ISLAND_CAPTURE_JS }} />
      <div
        data-app-layout=""
        className={`${labHomeRootClass} min-h-screen w-full flex flex-col pb-[calc(4rem_+_env(safe-area-inset-bottom))] md:pb-0`}
      >
        <SessionHeaderIsland themeConfing={props.themeConfing} query={props.query} />
        <div className="flex min-h-0 w-full flex-grow flex-col">
          <LocationScriptIsland />
          <main className="h-[92.3vh] md:mb-0 md:h-[92vh] flex flex-col !pb-44 justify-center items-center p-4 space-y-6 bg-white">
            <StaticPart part="logo" staticKey={staticKey} />
            <div className="flex flex-col items-center w-full gap-3">
              <SearchSlot />
              <RecentIsland />
              {healthAssistantsButton && <HealthAssistantsIsland />}
            </div>
            {showConsultServices && <ConsultIsland />}
            <StaticPart part="shortcuts" staticKey={staticKey} className="contents [&>*]:!mt-6" />
          </main>
          <StaticPart part="promote" staticKey={staticKey} className="contents md:hidden" />
          <StaticPart part="seo" staticKey={staticKey} />
        </div>
        <FooterIsland />
        <BottomNavIsland />
      </div>
    </>
  );
};

export default LeanHome;
