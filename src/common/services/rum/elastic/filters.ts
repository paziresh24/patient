// Query values and hashes may carry health data (search text): never send them.
const stripQuery = (url?: string) => (url ? url.split('?')[0].split('#')[0] : url);

// Our own page and request URLs keep the parameter NAMES (values dropped), so analytics can tell
// a text/semantic search (`?text=`) from a listing. Only these fixed-vocabulary values are kept.
const KEEP_VALUE = new Set(['ref', 'sortBy', 'freeturn', 'page']);
const SAFE_KEY = /^[A-Za-z0-9_.[\]-]{1,40}$/;
const SAFE_VALUE = /^[A-Za-z0-9_.-]{1,64}$/;

const scrubQuery = (query: string) =>
  query
    .split('&')
    .map((p) => {
      const i = p.indexOf('=');
      const key = i < 0 ? p : p.slice(0, i);
      if (!SAFE_KEY.test(key)) return '';
      const value = i < 0 ? '' : p.slice(i + 1);
      return KEEP_VALUE.has(key) && SAFE_VALUE.test(value) ? `${key}=${value}` : `${key}=`;
    })
    .filter(Boolean)
    .join('&');

// "https://host/s/?text=…&ref=box#x" → "https://host/s/?text=&ref=box"
const keepQueryKeys = (url?: string) => {
  if (!url) return url;
  const noHash = url.split('#')[0];
  const q = noHash.indexOf('?');
  if (q < 0) return noHash;
  const query = scrubQuery(noHash.slice(q + 1));
  return query ? `${noHash.slice(0, q)}?${query}` : noHash.slice(0, q);
};

// "GET https://host/path?q=…" → "GET https://host/path"
const stripSpanName = (name?: string) => (name ? name.replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, '$1') : name);

export function scrubPayload(payload: any) {
  for (const tx of payload.transactions ?? []) {
    if (tx.context?.page) {
      tx.context.page.url = keepQueryKeys(tx.context.page.url);
      tx.context.page.referer = stripQuery(tx.context.page.referer);
    }
    for (const span of tx.spans ?? []) {
      span.name = stripSpanName(span.name);
      if (span.context?.http?.url) span.context.http.url = keepQueryKeys(span.context.http.url);
    }
  }
  for (const error of payload.errors ?? []) {
    if (error.context?.page) {
      error.context.page.url = keepQueryKeys(error.context.page.url);
      error.context.page.referer = stripQuery(error.context.page.referer);
    }
  }
  return payload;
}
