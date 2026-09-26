import { GetServerSideProps, GetServerSidePropsContext } from 'next';

/**
 * Cache policy for the client-navigation (`/_next/data/<buildId>/…json`) response.
 *
 * On a client navigation `withCSR` returns constant, user-independent props (only the
 * next-translate namespaces get injected), and the URL already carries the buildId, so the
 * response can never go stale within a build and a deploy invalidates it for free.
 * Letting the browser and the CDN keep it removes the blocking round trip that the pages
 * router otherwise makes before *every* navigation (see docs/performance.md).
 *
 * ⚠️ Only valid while the CSR branch below stays constant. If a page ever needs per-user
 * or per-request data on client navigation, it must not go through `withCSR`.
 */
export const CSR_DATA_CACHE_CONTROL = 'public, max-age=31536000, s-maxage=31536000, immutable';

export const isNextDataRequest = (ctx: GetServerSidePropsContext) => !!ctx.req.url?.startsWith('/_next');

export const withCSR = (next: GetServerSideProps) => async (ctx: GetServerSidePropsContext) => {
  if (isNextDataRequest(ctx)) {
    ctx.res.setHeader('Cache-Control', CSR_DATA_CACHE_CONTROL);
    return {
      props: {},
    };
  }

  return next?.(ctx);
};
