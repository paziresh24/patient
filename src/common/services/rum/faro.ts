import { getWebInstrumentations, initializeFaro } from '@grafana/faro-web-sdk';
import getConfig from 'next/config';

const { publicRuntimeConfig } = getConfig();
const stripQuery = (url?: string) => (url ? url.split('?')[0].split('#')[0] : url);
let started = false;

export function initFaro(): void {
  if (started || typeof window === 'undefined') return;
  const url = publicRuntimeConfig.RUM_FARO_URL;
  // The collector only accepts *.paziresh24.com origins (CORS).
  if (!url || !/(^|\.)paziresh24\.com$/.test(window.location.hostname)) return;
  started = true;
  initializeFaro({
    url,
    app: {
      name: 'patient',
      version: (window as any).__NEXT_DATA__?.buildId,
      environment: publicRuntimeConfig.RUM_FARO_ENV,
    },
    sessionTracking: { samplingRate: Number(publicRuntimeConfig.RUM_FARO_SAMPLE_RATE) },
    instrumentations: getWebInstrumentations({ captureConsole: false }),
    // Never send query strings (search text may be health data).
    beforeSend: item => {
      if (item.meta.page?.url) item.meta.page.url = stripQuery(item.meta.page.url);
      return item;
    },
  });
}
