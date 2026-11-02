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

/**
 * A search that failed upstream, in either shape: the 200 `degraded` flag, or (should search-service
 * ever answer 503 itself) a body that carries an `error` and no `search` result.
 */
export const isSearchFailed = (searchData: any): boolean =>
  isSearchDegraded(searchData) || (!!searchData?.error && !searchData?.search);

export type SearchFailure = 'not-found' | 'rate-limited' | 'unavailable' | 'bug';

/**
 * What a thrown search fetch means for the page. 404 and 429 keep their own pages; any other answer
 * from upstream (4xx/5xx, timeout, network) is "unavailable" — shown as an error state, not a bare 500.
 * Only a non-axios error (a bug in patient itself) stays a 500.
 */
export const searchFailureOf = (error: any): SearchFailure => {
  if (!error?.isAxiosError) return 'bug';
  const status = error.response?.status;
  if (status === 404) return 'not-found';
  if (status === 429) return 'rate-limited';
  return 'unavailable';
};

export const SEARCH_ERROR_MESSAGE = 'خطا در دریافت نتایج. لطفاً دوباره تلاش کنید.';

/**
 * Whether the error state retries by itself. A persistent client error (e.g. 400 from a malformed URL)
 * will answer the same again, so it keeps the message and the manual button only. 5xx, timeout and
 * network errors may be transient — and so may a 400 from the infrastructure (2026-09-27), which is why
 * those still get the 503 + error state; only the automatic reload is withheld.
 */
export const shouldAutoRetry = (error: any): boolean => {
  const status = error?.response?.status;
  return !(typeof status === 'number' && status >= 400 && status < 500);
};

/** Props of the error state: the page shell stays, the list is replaced by a message + retry. */
export const searchErrorProps = (autoRetry = true) => ({
  error: { statusCode: 503, message: SEARCH_ERROR_MESSAGE, autoRetry },
});
