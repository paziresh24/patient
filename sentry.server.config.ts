import * as Sentry from '@sentry/nextjs';
import { DATA_COLLECTION, ENVIRONMENT, SENTRY_DSN, TRACES_SAMPLE_RATE } from './sentry.shared';

Sentry.init({
  dsn: SENTRY_DSN,
  environment: ENVIRONMENT,
  release: process.env.SENTRY_RELEASE || undefined,
  tracesSampleRate: TRACES_SAMPLE_RATE,
  dataCollection: DATA_COLLECTION,
  // Answers the browser's tunnel requests (tunnel: true in instrumentation-client.ts), so ad-blockers
  // that block sentry.p24cloud.ir do not hide our users' errors.
  integrations: [Sentry.serveTunnelIntegration()],
});

