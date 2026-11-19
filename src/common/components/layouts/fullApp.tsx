// The whole app tree every page had in _app until the lean-page split: _app now loads this through
// next/dynamic (rendered on the server, its chunk preloaded before hydration) for every page except the
// ones marked `Component.lean = true`. Body unchanged. perf-ref/rsc-home-plan.md
import dynamic from 'next/dynamic';
import ErrorBoundary from "@/common/components/layouts/errorBoundary";
import PlusHostBootstrap from "@/common/components/layouts/plusHostBootstrap";
// Pending-payment sheet + visit-price preview bar, loaded only when they could show (tiny, no extra commit).
import DeferredGlobalSheets from "@/common/components/layouts/deferredGlobalSheets";
import Provider from "@/components/layouts/provider";
import { GrowthBookProvider } from "@growthbook/growthbook-react";
import { PlasmicRootProvider } from "@plasmicapp/react-web";
import { Hydrate } from "@tanstack/react-query";
import type { AppProps as NextAppProps } from "next/app";
import { NextParsedUrlQuery } from "next/dist/server/request-meta";
import Head from "next/head";
import { NextRouter } from "next/router";
import { useMemo } from "react";
import GlobalContextsProvider from "../../../../.plasmic/plasmic/paziresh_24/PlasmicGlobalContextsProvider";
import NavigationPerf from "@/common/components/layouts/NavigationPerf";
import BookingUxIssueRum from "@/common/components/layouts/BookingUxIssueRum";
import KeepAlivePages from "@/common/components/layouts/KeepAlivePages";
import GlobalAudioHost from "@/modules/hami/app/components/GlobalAudioHost";
import { FloatingBottomNavigation } from "@/common/components/layouts/bottomNavigation/floatingBottomNavigation";
import { RismanSurveyScript } from "@/common/components/layouts/RismanSurveyScript";
import { RoutedExternalScripts } from "@/common/components/layouts/RoutedExternalScripts";
import useIsNewAppShell from "@/common/hooks/useIsNewAppShell";
// Doctor settings queues: mounted only for a signed-in user, a doctor's device, or a change still waiting. §۳.۲۶
import SettingsSyncGate from "@/modules/doctorHome/components/settingsSyncGate";
import { growthbook } from "@/common/growthbook/client";
import { GtmScript, useAppGlobalEffects } from "@/common/components/layouts/appGlobals";
import { HomeRouteWarmup } from "@/modules/home/views/homeRouteWarmup";

type withQueryProps = {
  query: NextParsedUrlQuery;
};
type AppProps = Omit<
  NextAppProps<withQueryProps & Record<string, unknown>>,
  "Component"
> & {
  Component: NextAppProps["Component"] & {
    getLayout?: (
      page: React.ReactElement,
      router: NextRouter
    ) => React.ReactNode;
  };
};
function MyApp(props: AppProps) {
  const { Component, pageProps, router } = props;
  const { isApplication, isAppCallScreen, isGtmDisabled, isGtmReady } = useAppGlobalEffects(router, pageProps);
  const isNewAppShell = useIsNewAppShell();
  const getLayout = Component.getLayout ?? (page => page);
  // The providers + page, memoized on exactly what they read from this component: the page, its props
  // and the router state. MyApp re-renders for reasons of its own — the GTM switch below, the login
  // store (read only by the effects above), useApplication / network status — and each of those used
  // to re-render the whole page (~300 components; 3 extra full renders right after hydration of the
  // home page, ~1s on a mid-range phone, while taps did nothing). The page still re-renders on
  // navigation and router updates as before; stores and contexts reach their consumers directly.
  // docs/performance.md §۳.۲۳
  const tree = useMemo(
    () => (
      <GrowthBookProvider growthbook={growthbook}>
        <Provider pageProps={pageProps}>
          <GlobalContextsProvider>
            <PlasmicRootProvider disableLoadingBoundary>
              <NavigationPerf />
              <HomeRouteWarmup />
              <BookingUxIssueRum />
              <DeferredGlobalSheets />
              <SettingsSyncGate />
              <Hydrate state={pageProps.dehydratedState}>
                <GlobalAudioHost>
                <KeepAlivePages
                  router={router}
                  pageInputs={[Component, pageProps]}
                  renderPage={() => getLayout(<Component {...pageProps} />, router)}
                />
                <FloatingBottomNavigation />
                {isNewAppShell && !isAppCallScreen && <AppWaitSheet />}
                </GlobalAudioHost>
              </Hydrate>
              {!isAppCallScreen && <RismanSurveyScript />}
              {!isAppCallScreen && <RoutedExternalScripts />}
              {!isAppCallScreen && <PlusHostBootstrap />}
            </PlasmicRootProvider>
          </GlobalContextsProvider>
        </Provider>
      </GrowthBookProvider>
    ),
    // `router` is Next's single mutable instance: its fields are the real inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Component, pageProps, router, router.asPath, router.pathname, router.query, router.isReady, router.isPreview, router.locale, isAppCallScreen, isNewAppShell],
  );
  return (
    <ErrorBoundary>
      {tree}
      <Head>
        <meta
          name="viewport"
          content={`viewport-fit=cover, width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=${isApplication ? "1.0" : "5.0"}`}
        />
      </Head>
      <GtmScript isGtmDisabled={isGtmDisabled} isGtmReady={isGtmReady} isAppCallScreen={isAppCallScreen} />
    </ErrorBoundary>
  );
}
const AppWaitSheet = dynamic(() => import('@/modules/doctorWait/components/appWaitSheet'), { ssr: false });
// A preview build (never production) relies on this module's import-time fetch/XHR rewrite running
// before the first API call, so there it stays a static import exactly as before. The condition is a
// build-time constant: production bundles drop this require entirely.
if (process.env.NEXT_PUBLIC_VISIT_PRICE_PREVIEW === '1') require('@/modules/visitPricePreview/visitPricePreview');

export default MyApp;

