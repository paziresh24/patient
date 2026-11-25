import type * as Sentry from '@sentry/nextjs';

/**
 * Sentry settings shared by the browser, server and edge SDKs.
 * Self-hosted Sentry: https://sentry.p24cloud.ir, org `paziresh24`, project `patient`.
 * The DSN is public by design (every browser gets it), so it is kept in code; the image is built
 * without NEXT_PUBLIC_* build args.
 */
export const SENTRY_DSN = 'https://3ffdc96eb655c8ada2205c9c2e0553a6@sentry.p24cloud.ir/5';

const isDev = process.env.NODE_ENV === 'development';

/**
 * Official guidance: 100% in development; in production a rate tuned to traffic volume (docs default 10%).
 * patient serves ~6.5M requests/day (mobin gateway, 2026-11-24), so 10% would be ~650k transactions/day on
 * our self-hosted Sentry; the Sentry owner (platform) advised starting at 1% and raising it from usage stats.
 */
export const TRACES_SAMPLE_RATE = isDev ? 1.0 : 0.01;

/** Replay: 2% of sessions with an error and 0.1% of the rest (lowered from 100%/1% after filling Sentry S3 on 2026-11-25). */
export const REPLAYS_SESSION_SAMPLE_RATE = isDev ? 0 : 0.001;
export const REPLAYS_ON_ERROR_SAMPLE_RATE = 0.02;

/**
 * Medical site: no cookies (session tokens) and no request/response bodies (patient data) leave
 * the app. The logged-in user's id is set explicitly with Sentry.setUser; nothing else about the user.
 */
export const DATA_COLLECTION: Sentry.BrowserOptions['dataCollection'] = {
  userInfo: false,
  cookies: false,
  httpBodies: [],
};

export const ENVIRONMENT = process.env.NODE_ENV === 'production' ? 'production' : 'development';
