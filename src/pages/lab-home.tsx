/**
 * LAB (not linked, noindex): the home page with the smallest client JS — perf-ref/rsc-home-plan.md step 1.
 * `lean`: _app renders only this page (no global provider tree). Header, logo, shortcuts, SEO text, footer and
 * bottom nav are server HTML that is never hydrated (StaticPart). The search box is a real GET form from the
 * first paint and becomes the native search box when its island (lazy, Suspense-hydrated) arrives.
 */
import Seo from '@/common/components/layouts/seo';
import { getServerSideGrowthBookContext } from '@/common/helper/getServerSideGrowthBookContext';
import { getHost, HeaderBag } from '@/common/utils/getHost';
import { startLabAnalytics } from '@/modules/labHome/labAnalytics';
import { labStaticStore, StaticPart } from '@/modules/labHome/staticPart';
import { GrowthBook } from '@growthbook/growthbook-react';
import { GetServerSidePropsContext, NextApiRequest } from 'next';
import { FormEvent, lazy, Suspense, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
const ConsultIsland = dynamic(() => import('@/modules/labHome/consultIsland'), { ssr: false });
import { labHomeRootClass } from '@/modules/labHome/labHomeStyles';

// Fetched as soon as this page's code runs (in parallel with hydration), not when hydration reaches it.
const loadSearchIsland = () => import('@/modules/labHome/searchIsland');
const searchIslandChunk = typeof window === 'undefined' ? null : loadSearchIsland();
const SearchIsland = lazy(() => searchIslandChunk ?? loadSearchIsland());

// Before any bundle: the form's field is named like the search URL wants it, and the header's «ورود» works.
const PRE_JS = `(function(){var f=document.getElementById('lab-search');if(f)f.querySelectorAll('input[name=searchInput]').forEach(function(i){i.name='text'});
document.addEventListener('click',function(e){var b=e.target&&e.target.closest&&e.target.closest('[data-static=header] button');if(b&&/ورود/.test(b.textContent||'')){e.preventDefault();e.stopPropagation();location.href='/login/?redirect_url='+encodeURIComponent(location.pathname+location.search);}},true);})();`;

interface Props {
  citySlug: string;
  host: string;
  flags: Record<string, boolean>;
  showConsultServices: boolean;
  staticKey: string;
}

const LabHome = (props: Props) => {
  const islandReady = useRef(false);
  const ctx = props.staticKey;

  const [idle, setIdle] = useState(false);
  useEffect(() => {
    startLabAnalytics();
    const ric = (window as any).requestIdleCallback;
    if (typeof ric === 'function') ric(() => setIdle(true), { timeout: 2000 });
    else setTimeout(() => setIdle(true), 1500);
  }, []);

  // Until the island runs, the browser submits the form itself; then the box navigates (client-side) on Enter.
  const onSubmit = (event: FormEvent) => {
    if (islandReady.current) event.preventDefault();
  };

  return (
    <>
      <Seo
        title="نوبت دهی پزشکی، سامانه نوبت دهی اینترنتی بیمارستان و پزشکان"
        description="پذیرش24، دکتر آنلاین و نوبت دهی سریع از بهترین پزشکان ، درمانگاه ها ، کلینیک ها و بیمارستان های کشور."
        noIndex
        host={props.host}
      />
      <div data-app-layout="" className={`${labHomeRootClass} min-h-screen w-full flex flex-col pb-[calc(4rem_+_env(safe-area-inset-bottom))] md:pb-0`}>
        <StaticPart part="header" staticKey={ctx} />
        <div className="flex min-h-0 w-full flex-grow flex-col">
          <main className="h-[92.3vh] md:mb-0 md:h-[92vh] flex flex-col !pb-44 justify-center items-center p-4 space-y-6 bg-white">
            <StaticPart part="logo" staticKey={ctx} />
            <div className="flex flex-col items-center w-full gap-3">
              <form
                id="lab-search"
                action={`/s/${props.citySlug ? `${props.citySlug}/` : ''}`}
                method="get"
                onSubmit={onSubmit}
                className="contents"
                role="search"
              >
                <input type="hidden" name="ref" value="search_suggestion_box" />
                <Suspense fallback={null}>
                  <SearchIsland onReady={() => (islandReady.current = true)} />
                </Suspense>
                <button type="submit" tabIndex={-1} aria-hidden className="sr-only">
                  جستجو
                </button>
              </form>
              <script dangerouslySetInnerHTML={{ __html: PRE_JS }} />
              {/* recent searches (Plasmic RecentSearch, from localStorage) would go here: not in the lab yet */}
              <div className="lg:w-[50rem] w-full" />
            </div>
            {props.showConsultServices && idle && <ConsultIsland />}
            <StaticPart part="shortcuts" staticKey={ctx} className="contents [&>*]:!mt-6" />
          </main>
          <StaticPart part="promote" staticKey={ctx} className="contents md:hidden" />
          <StaticPart part="seo" staticKey={ctx} />
        </div>
        <StaticPart part="footer" staticKey={ctx} />
        <StaticPart part="bottomNav" staticKey={ctx} />
      </div>
    </>
  );
};

LabHome.lean = true;

export const getServerSideProps = async (context: GetServerSidePropsContext) => {
  context.res.setHeader('Cache-Control', 'private, no-store');
  const host = getHost(context.req.headers as unknown as HeaderBag);
  let citySlug = '';
  try {
    const city = JSON.parse(decodeURIComponent(context.req.cookies['new-city'] ?? ''));
    if (city?.en_slug && city.en_slug !== 'ir' && city.id !== '-1') citySlug = String(city.en_slug);
  } catch {}
  const flags: Record<string, boolean> = {};
  let showConsultServices = false;
  try {
    const growthbook = new GrowthBook(getServerSideGrowthBookContext(context.req as NextApiRequest));
    growthbook.setAttributes({ url: `https://${host}/` });
    await growthbook.loadFeatures({ timeout: 300 });
    flags['home-page::health-assistants-button'] = growthbook.isOn('home-page::health-assistants-button');
    showConsultServices = (growthbook.getFeatureValue(`theme-config:${host}`, {}) as any)?.showConsultServices ?? true;
  } catch {}
  // The static parts' HTML stays on the server (not in __NEXT_DATA__): the render below picks it up by key.
  const { renderAllStatic } = await import('@/modules/labHome/server/renderStatic');
  const staticKey = Math.random().toString(36).slice(2);
  const store = labStaticStore();
  store.set(staticKey, renderAllStatic({ path: context.resolvedUrl, flags }));
  setTimeout(() => store.delete(staticKey), 30_000);
  return { props: { citySlug, host, flags, showConsultServices, staticKey } };
};

export default LabHome;
