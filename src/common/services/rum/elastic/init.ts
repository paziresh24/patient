import { init, type ApmBase } from '@elastic/apm-rum';
import getConfig from 'next/config';
import { scrubPayload } from './filters';

// The APM server only accepts these origins (CORS); elsewhere (p24cloud.ir,
// white-label, localhost, e2e) the agent must not start at all.
const ALLOWED_HOST = /^(www\.)?paziresh24\.com$/;

let apm: ApmBase | undefined;

export function initElasticRum(initialRouteName: string): ApmBase | undefined {
  if (apm || typeof window === 'undefined') return apm;
  const { publicRuntimeConfig: c } = getConfig();
  if (!c?.ELASTIC_APM_RUM_SERVER_URL || !ALLOWED_HOST.test(window.location.hostname)) return;

  apm = init({
    serverUrl: c.ELASTIC_APM_RUM_SERVER_URL,
    serviceName: c.ELASTIC_APM_RUM_SERVICE_NAME,
    serviceVersion: (window as any).__NEXT_DATA__?.buildId,
    environment: c.ELASTIC_APM_RUM_ENVIRONMENT,
    transactionSampleRate: Number(c.ELASTIC_APM_RUM_SAMPLE_RATE),
    // Route pattern, never the real URL (doctor names / search text stay out).
    pageLoadTransactionName: initialRouteName,
    // Route changes are started by hand from Next router events (see _app.tsx);
    // the auto 'history' transaction would start at pushState, after data loading.
    disableInstrumentations: ['history'],
    centralConfig: false,
    logLevel: 'warn',
  });
  apm.addFilter(scrubPayload);
  return apm;
}

export const getElasticRum = () => apm;
