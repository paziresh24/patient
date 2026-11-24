/**
 * The lean home's session island: today's site header (profile menu / «ورود», notifications bell, hamburger,
 * mega-menu and sub-menus — the same component, same markup) inside the same providers `_app` gives every page
 * (GrowthBook, Provider = react-query + login modal + EntryPoint/getMe + app bridge + Google One Tap + toasts,
 * Plasmic global contexts = auth/GrowthBook exposures). It also runs what `_app` runs around every page
 * (appGlobals.tsx: GrowthBook load, RUM, attribution, GTM, push, token upgrade, pending-payment sheet, routed
 * scripts, Plus SDK…). Hydrates after idle or at the first touch (island.tsx). docs/performance.md §۳.۳۰
 */
import { GtmScript, useAppGlobalEffects } from '@/common/components/layouts/appGlobals';
import BookingUxIssueRum from '@/common/components/layouts/BookingUxIssueRum';
import DeferredGlobalSheets from '@/common/components/layouts/deferredGlobalSheets';
import Header from '@/common/components/layouts/header';
import NavigationPerf from '@/common/components/layouts/NavigationPerf';
import PlusHostBootstrap from '@/common/components/layouts/plusHostBootstrap';
import Provider from '@/common/components/layouts/provider';
import { RismanSurveyScript } from '@/common/components/layouts/RismanSurveyScript';
import { RoutedExternalScripts } from '@/common/components/layouts/RoutedExternalScripts';
import { growthbook } from '@/common/growthbook/client';
import { GrowthBookProvider } from '@growthbook/growthbook-react';
import { PlasmicRootProvider } from '@plasmicapp/react-web';
import { useRouter } from 'next/router';
import { memo } from 'react';
import GlobalContextsProvider from '../../../../.plasmic/plasmic/paziresh_24/PlasmicGlobalContextsProvider';
import { whenBootSettledOrInteraction } from '../bootSettled';
import { HandOverWatcher } from '../handOver';

// Doctor settings queues: mounted only for a signed-in user, a doctor's device, or a change still waiting (as in fullApp). §۳.۲۶
import SettingsSyncGate from '@/modules/doctorHome/components/settingsSyncGate';

export interface SessionHeaderProps {
  themeConfing?: Record<string, unknown>;
  query?: Record<string, unknown>;
}

// GTM (→ GA, Clarity) and Metrika: once the lean boot work is done or at the first interaction, not at the next idle. §۳.۳۱
const LEAN_GLOBAL_OPTIONS = { gtmGate: whenBootSettledOrInteraction };

/** `_app`'s per-page work (fullApp.tsx MyApp), for the lean page. */
const LeanAppGlobals = memo(({ pageProps }: { pageProps: SessionHeaderProps }) => {
  const router = useRouter();
  const { isGtmDisabled, isGtmReady, isAppCallScreen } = useAppGlobalEffects(router, pageProps, LEAN_GLOBAL_OPTIONS);
  return <GtmScript isGtmDisabled={isGtmDisabled} isGtmReady={isGtmReady} isAppCallScreen={isAppCallScreen} />;
});
LeanAppGlobals.displayName = 'LeanAppGlobals';

const SessionHeader = (props: SessionHeaderProps) => (
  <GrowthBookProvider growthbook={growthbook}>
    <Provider pageProps={props}>
      <GlobalContextsProvider>
        <PlasmicRootProvider disableLoadingBoundary>
          <NavigationPerf />
          <BookingUxIssueRum />
          <DeferredGlobalSheets />
          <SettingsSyncGate />
          {/* data-site-header: hidden by CSS before hydration in the new app (globals.css) — as in the layout. */}
          <div data-site-header className="contents">
            <Header shouldShowBrand={false} shouldShowPromoteApp />
          </div>
          <HandOverWatcher />
          <RismanSurveyScript />
          <RoutedExternalScripts />
          <PlusHostBootstrap />
        </PlasmicRootProvider>
      </GlobalContextsProvider>
    </Provider>
    <LeanAppGlobals pageProps={props} />
  </GrowthBookProvider>
);

export default SessionHeader;

export const preload = () => import('@/common/components/layouts/header/header').then(m => m.preloadHeader());
