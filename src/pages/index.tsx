/**
 * `/`: the lean home for a plain browser visit, the full home for everything else (docs/performance.md §۳.۳۰).
 *
 * - Lean (`lean: true` from getServerSideProps, leanEligibility.ts): `_app` renders only this page; its first bundle
 *   is the lean home (modules/labHome/leanHome.tsx), the full home's code is never downloaded.
 * - Full: client-side navigations (withCSR returns `{}`), partner hosts, English, a `?partner:title=`… render the
 *   full home (modules/home/views/fullHome.tsx, behind next/dynamic) inside the full app — exactly today's page.
 *   A lean page also hands over to it at runtime for doctors and the app (handOver.tsx).
 * The server contract is unchanged: same cache header, withServerUtils (theme config, query, host), same flags,
 * same <head> (HomeSeo).
 */
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { getServerSideGrowthBookContext } from '@/common/helper/getServerSideGrowthBookContext';
import { getHost, HeaderBag } from '@/common/utils/getHost';
import { FullHome } from '@/modules/home/views/fullHomeLoader';
import LeanHome, { LeanHomeProps } from '@/modules/labHome/leanHome';
import { isLeanHomeRequest } from '@/modules/labHome/leanEligibility';
import { GrowthBook } from '@growthbook/growthbook-react';
import { GetServerSidePropsContext, NextApiRequest } from 'next/types';

const Home = (props: any) => (props?.lean ? <LeanHome {...(props as LeanHomeProps)} /> : <FullHome {...props} />);

/** `_app` renders a lean page without the global provider tree (leanPage.ts). */
Home.lean = (pageProps: any) => !!pageProps?.lean;

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext, themeConfing: Record<string, unknown>) => {
    // The home page is the same for every visitor (flags are evaluated with the URL only, no
    // user attributes), so the CDN may share it. 1h = the Arvan rule for "/" (seq 3244); once
    // this ships the rule can honour this header (cache_ignore_cc=false) with no hit-rate change.
    context.res.setHeader('Cache-Control', 'public, s-maxage=3600');
    let showPlasmicSuggestion: boolean = true;
    let showPlasmicRecentSearch: boolean = true;
    let showPlasmicOnlineVisit: boolean = false;
    let healthAssistantsButton = false;
    let flagsLoaded = false;
    try {
      const host = getHost(context.req.headers as unknown as HeaderBag);
      const path = context.resolvedUrl;
      const url = `https://${host}${path}`;
      const growthbookContext = getServerSideGrowthBookContext(context.req as NextApiRequest);
      const growthbook = new GrowthBook(growthbookContext);
      growthbook.setAttributes({ url });
      await growthbook.loadFeatures({ timeout: 200 });

      showPlasmicSuggestion = growthbook.isOn('search_plasmic_suggestion');
      showPlasmicRecentSearch = growthbook.isOn('search_plasmic_recent_search');
      showPlasmicOnlineVisit = growthbook.isOn('search_plasmic_online_visit');
      healthAssistantsButton = growthbook.isOn('home-page::health-assistants-button');
      flagsLoaded = true;
    } catch (error) {
      console.error(error);
    }
    const props = {
      fragmentComponents: {
        showPlasmicSuggestion,
        showPlasmicRecentSearch,
        showPlasmicOnlineVisit,
      },
    };

    const lean =
      flagsLoaded &&
      // the Plasmic consult block is only in the full home
      !showPlasmicOnlineVisit &&
      isLeanHomeRequest({
        locale: context.locale,
        defaultLocale: context.defaultLocale,
        themeConfig: themeConfing,
        query: context.query,
      });
    if (!lean) return { props };

    // The static parts' HTML stays on the server (not in __NEXT_DATA__): the render picks it up by key (staticPart.tsx).
    const { renderLeanStatic } = await import('@/modules/labHome/server/renderStatic');
    const staticKey = renderLeanStatic({
      path: context.resolvedUrl,
      flags: { 'home-page::health-assistants-button': healthAssistantsButton },
    });
    return {
      props: {
        ...props,
        lean: true,
        leanHome: {
          staticKey,
          healthAssistantsButton,
          showConsultServices: (themeConfing as { showConsultServices?: boolean })?.showConsultServices ?? true,
        },
      },
    };
  }),
);

export default Home;
