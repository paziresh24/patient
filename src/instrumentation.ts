import * as Sentry from '@sentry/nextjs';

// Next only loads instrumentation from next to the pages directory: src/ here (src/pages).
// The old root-level instrumentation.ts was never emitted by `next build`; readable server logs
// keep starting from log-bootstrap.cjs (`node -r` in the start command).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('../sentry.server.config');
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('../sentry.edge.config');
  }
}

// Next.js 15+ calls this for server-side request errors; on Next 14 it is unused and
// pages/_error.tsx reports SSR errors instead.
export const onRequestError = Sentry.captureRequestError;
