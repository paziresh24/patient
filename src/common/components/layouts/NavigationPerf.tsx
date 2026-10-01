import Router from 'next/router';
import getConfig from 'next/config';
import { useEffect } from 'react';
import { markHydrated } from '@/common/hooks/useProgressiveMount';
import { startNextDataPrefetch } from '@/common/services/navigation/nextDataPrefetch';
import { startRouteFade } from '@/common/services/navigation/routeFade';
import { startRouteTransitionRum } from '@/common/services/rum/routeTransition';
import { startUxIssueRum } from '@/common/services/rum/uxIssue';
import { splunkInstance } from '@/common/services/splunk';
import { apiGatewayClient, clinicClient, paziresh24AppClient } from '@/common/apis/client';
import { growthbook } from 'src/pages/_app';

/**
 * Client-side navigation performance: intent prefetch of `/_next/data`, transition RUM,
 * booking-flow problem events, the search ↔ profile fade, and the hydration mark that
 * enables progressive list mounting.
 * Renders nothing. See docs/performance.md.
 */
export default function NavigationPerf() {
  useEffect(() => {
    // Runs after the hydration commit: from now on long lists mount progressively.
    markHydrated();
    const stopPrefetch = startNextDataPrefetch(Router);
    const stopFade = startRouteFade(Router);
    const { publicRuntimeConfig } = getConfig() ?? {};
    // Same gate as reportWebVitals in _app: no RUM from dev/staging.
    const stopRum = publicRuntimeConfig?.IS_PRODUCTION ? startRouteTransitionRum(Router) : () => undefined;
    // Booking-flow problems seen from the browser (slow or failed call, patient left while
    // waiting). Same index and shape as the FactorIssue events. See uxIssue.ts.
    const stopUxIssue = publicRuntimeConfig?.IS_PRODUCTION
      ? startUxIssueRum({
          clients: [clinicClient, apiGatewayClient, paziresh24AppClient],
          getFeature: (key, fallback) => growthbook.getFeatureValue(key, fallback as any) as typeof fallback,
          send: ({ event_type, ...event }) => {
            void splunkInstance('booking').sendEvent({ group: 'UxIssue', type: event_type, event, keepalive: true });
          },
        })
      : () => undefined;
    return () => {
      stopPrefetch();
      stopFade();
      stopRum();
      stopUxIssue();
    };
  }, []);

  return null;
}
