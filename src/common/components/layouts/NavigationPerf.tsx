import Router from 'next/router';
import getConfig from 'next/config';
import { useEffect } from 'react';
import { startNextDataPrefetch } from '@/common/services/navigation/nextDataPrefetch';
import { startRouteTransitionRum } from '@/common/services/rum/routeTransition';

/**
 * Client-side navigation performance: intent prefetch of `/_next/data` + transition RUM.
 * Renders nothing. See docs/performance.md.
 */
export default function NavigationPerf() {
  useEffect(() => {
    const stopPrefetch = startNextDataPrefetch(Router);
    const { publicRuntimeConfig } = getConfig() ?? {};
    // Same gate as reportWebVitals in _app: no RUM from dev/staging.
    const stopRum = publicRuntimeConfig?.IS_PRODUCTION ? startRouteTransitionRum(Router) : () => undefined;
    return () => {
      stopPrefetch();
      stopRum();
    };
  }, []);

  return null;
}
