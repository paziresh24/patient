import { applySearchUnavailableStatus, isSearchDegraded } from './searchUnavailableStatus';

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
