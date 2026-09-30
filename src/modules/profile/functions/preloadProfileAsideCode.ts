/**
 * Loads the profile aside's lazy chunks ahead of the navigation (pause on / tap of a search card).
 * With the booking data prefetched, these chunks were the only thing the booking card still waited
 * for after the profile committed (`asideChunksReady`, docs/performance.md §۳.۱۷). Code only: no
 * requests to APIs, no analytics. Dynamic import, so the search page's own bundle does not grow.
 */
export function preloadProfileAsideCode(): void {
  import('@/modules/profile/views/aside')
    .then(m => m.preloadAsideChunks())
    .catch(() => undefined);
}
