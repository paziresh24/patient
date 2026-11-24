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
