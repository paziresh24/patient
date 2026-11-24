import * as Sentry from '@sentry/nextjs';
import {
  DATA_COLLECTION,
  ENVIRONMENT,
  REPLAYS_ON_ERROR_SAMPLE_RATE,
  REPLAYS_SESSION_SAMPLE_RATE,
  SENTRY_DSN,
  TRACES_SAMPLE_RATE,
} from '../sentry.shared';

const enabled = typeof window !== 'undefined' && /(^|\.)paziresh24\.com$/i.test(window.location.hostname);

Sentry.init({
  dsn: SENTRY_DSN,
  // Only real visitors of paziresh24.com: CI e2e runs (http://app:3000) and local builds were sending
  // their errors to the production project.
  enabled,
  environment: ENVIRONMENT,
  tracesSampleRate: TRACES_SAMPLE_RATE,
  dataCollection: DATA_COLLECTION,
  // Send events through our own server so ad-blockers do not drop them (served by serveTunnelIntegration).
  tunnel: true,
  // Session Replay is added after the page has loaded (see loadReplayWhenIdle) — the sample rates below still apply.
  replaysSessionSampleRate: REPLAYS_SESSION_SAMPLE_RATE,
  replaysOnErrorSampleRate: REPLAYS_ON_ERROR_SAMPLE_RATE,
});

// Session Replay (~120KB) is not in the first JS of every page: it is loaded once the page has loaded and the
// main thread is idle, then added to the running client (Sentry's documented lazy-loading of Replay). Every
// session still buffers for replaysOnErrorSampleRate; only errors before it loads come without a replay.
// It masks all text and inputs and blocks media by default — kept that way (patient data).
function loadReplayWhenIdle() {
  const load = () =>
    import('@sentry/replay')
      .then(({ replayIntegration }) => Sentry.addIntegration(replayIntegration()))
      .catch(() => undefined);
  const idle = () =>
    'requestIdleCallback' in window ? window.requestIdleCallback(load, { timeout: 5000 }) : window.setTimeout(load, 2000);
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

if (enabled) loadReplayWhenIdle();

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
