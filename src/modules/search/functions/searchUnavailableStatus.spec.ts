import { applySearchUnavailableStatus, isSearchDegraded, isSearchFailed, searchErrorProps, searchFailureOf, shouldAutoRetry } from './searchUnavailableStatus';

const fakeRes = () => {
  const headers: Record<string, string> = {};
  return {
    statusCode: 200,
    headers,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
  };
};

describe('isSearchDegraded', () => {
  it('is true only when the search service flags the result as degraded', () => {
    expect(isSearchDegraded({ search: { total: 0, degraded: true } })).toBe(true);
  });

  it('is false for a real answer, including a genuinely empty one', () => {
    expect(isSearchDegraded({ search: { total: 0, degraded: false } })).toBe(false);
    expect(isSearchDegraded({ search: { total: 12 } })).toBe(false);
    expect(isSearchDegraded(undefined)).toBe(false);
    expect(isSearchDegraded(null)).toBe(false);
  });
});

describe('applySearchUnavailableStatus', () => {
  it('answers 503 + Retry-After + no-store so crawlers retry and the CDN does not keep the empty page', () => {
    const res = fakeRes();
    applySearchUnavailableStatus(res);
    expect(res.statusCode).toBe(503);
    expect(res.headers['retry-after']).toBe('120');
    expect(res.headers['cache-control']).toBe('no-store, max-age=0');
  });
});

describe('isSearchFailed', () => {
  it('is true for the degraded flag and for an error-shaped body without a result', () => {
    expect(isSearchFailed({ search: { total: 0, degraded: true } })).toBe(true);
    expect(isSearchFailed({ error: { message: 'unavailable' } })).toBe(true);
  });

  it('is false for a real answer, including a genuinely empty one', () => {
    expect(isSearchFailed({ search: { total: 0, degraded: false } })).toBe(false);
    expect(isSearchFailed({ search: { total: 3, result: [] }, error: null })).toBe(false);
    expect(isSearchFailed(undefined)).toBe(false);
  });
});

describe('searchFailureOf', () => {
  const axiosErr = (status?: number, code?: string) => ({ isAxiosError: true, code, response: status ? { status } : undefined });

  it('maps 404 and 429 to their own outcomes (unchanged behaviour)', () => {
    expect(searchFailureOf(axiosErr(404))).toBe('not-found');
    expect(searchFailureOf(axiosErr(429))).toBe('rate-limited');
  });

  it('maps every other upstream failure to unavailable instead of a bare 500', () => {
    expect(searchFailureOf(axiosErr(502))).toBe('unavailable');
    expect(searchFailureOf(axiosErr(503))).toBe('unavailable');
    expect(searchFailureOf(axiosErr(400))).toBe('unavailable');
    expect(searchFailureOf(axiosErr(undefined, 'ECONNABORTED'))).toBe('unavailable');
    expect(searchFailureOf(axiosErr(undefined, 'ECONNRESET'))).toBe('unavailable');
  });

  it('leaves real patient bugs (non-axios errors) as bugs', () => {
    expect(searchFailureOf(new TypeError('x is undefined'))).toBe('bug');
  });
});

describe('searchErrorProps', () => {
  it('carries the plain Persian message and the one-shot auto retry flag', () => {
    expect(searchErrorProps()).toEqual({
      error: { statusCode: 503, message: 'خطا در دریافت نتایج. لطفاً دوباره تلاش کنید.', autoRetry: true },
    });
  });
});

describe('shouldAutoRetry', () => {
  const axiosErr = (status?: number, code?: string) => ({ isAxiosError: true, code, response: status ? { status } : undefined });
  it('retries automatically for 5xx, timeout and network errors', () => {
    expect(shouldAutoRetry(axiosErr(502))).toBe(true);
    expect(shouldAutoRetry(axiosErr(503))).toBe(true);
    expect(shouldAutoRetry(axiosErr(undefined, 'ECONNABORTED'))).toBe(true);
  });
  it('does not retry automatically for a persistent 4xx (e.g. a malformed URL)', () => {
    expect(shouldAutoRetry(axiosErr(400))).toBe(false);
    expect(shouldAutoRetry(axiosErr(422))).toBe(false);
  });
  it('searchErrorProps can switch the auto retry off', () => {
    expect(searchErrorProps(false).error.autoRetry).toBe(false);
  });
});
