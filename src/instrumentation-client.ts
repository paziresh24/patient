import * as Sentry from '@sentry/nextjs';
import {
  DATA_COLLECTION,
  ENVIRONMENT,
  REPLAYS_ON_ERROR_SAMPLE_RATE,
  REPLAYS_SESSION_SAMPLE_RATE,
  SENTRY_DSN,
  TRACES_SAMPLE_RATE,
} from '../sentry.shared';

Sentry.init({
  dsn: SENTRY_DSN,
  // Only real visitors of paziresh24.com: CI e2e runs (http://app:3000) and local builds were sending
  // their errors to the production project.
  enabled: typeof window !== 'undefined' && /(^|\.)paziresh24\.com$/i.test(window.location.hostname),
  environment: ENVIRONMENT,
  tracesSampleRate: TRACES_SAMPLE_RATE,
  dataCollection: DATA_COLLECTION,
  // Send events through our own server so ad-blockers do not drop them (served by serveTunnelIntegration).
  tunnel: true,
  // Session Replay masks all text and inputs and blocks media by default — kept that way (patient data).
  integrations: [Sentry.replayIntegration()],
  replaysSessionSampleRate: REPLAYS_SESSION_SAMPLE_RATE,
  replaysOnErrorSampleRate: REPLAYS_ON_ERROR_SAMPLE_RATE,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
