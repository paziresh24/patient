import * as Sentry from '@sentry/nextjs';
import { DATA_COLLECTION, ENVIRONMENT, SENTRY_DSN, TRACES_SAMPLE_RATE } from './sentry.shared';

Sentry.init({
  dsn: SENTRY_DSN,
  environment: ENVIRONMENT,
  release: process.env.SENTRY_RELEASE || undefined,
  tracesSampleRate: TRACES_SAMPLE_RATE,
  dataCollection: DATA_COLLECTION,
  integrations: [Sentry.serveTunnelIntegration()],
});

