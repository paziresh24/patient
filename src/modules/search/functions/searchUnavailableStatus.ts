type HeaderWritable = { statusCode: number; setHeader: (name: string, value: string) => unknown };

/**
 * search-service marks a response `degraded` when no search backend answered (it still sends
 * HTTP 200 with an empty list so the page stays up for people). Rendered as-is, that empty list
 * looks like a real "0 doctors" answer: crawlers indexed it and the CDN cached it as the page
 * (ghane docs/bug-tickets/search-listing-empty-200-cached.md, 2026-09-18).
 */
export const isSearchDegraded = (searchData: any): boolean => searchData?.search?.degraded === true;

/**
 * Keep rendering the page for people, but tell crawlers and the CDN to come back later
 * instead of storing an empty or error page as this URL's content.
 */
export const applySearchUnavailableStatus = (res: HeaderWritable) => {
  res.statusCode = 503;
  res.setHeader('Retry-After', '120');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
};
