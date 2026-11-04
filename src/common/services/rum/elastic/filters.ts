// Query values and hashes may carry health data (search text): never send them as they are.
const stripQuery = (url?: string) => (url ? url.split('?')[0].split('#')[0] : url);

// Our own page and request URLs keep a FIXED set of parameter names, so analytics can tell a
// text/semantic search (`?text=`) from a listing. Every other key is dropped. A value is kept only
// when it matches its allowlist; an unknown value becomes `other`; `text` never keeps its value.
const OWN_HOST = /^https?:\/\/([a-z0-9-]+\.)*paziresh24\.com(:\d+)?(\/|$)/i;
// Keep in step with the app: a new ref / sortBy / turn_type value shows up in RUM as `other` until
// it is added here (observability-es search-stats read these values).
const KNOWN: Record<string, RegExp | null> = {
  text: null,
  ref: /^(search_suggestion_box|search_suggestion_box_qs|search_landing|profile_substitute_doctor)$/,
  sortBy: /^(default_order|clinic_doctor_popular|clinic_doctor_price|rate)$/,
  freeturn: /^(0|1|true|false)$/,
  page: /^\d{1,3}$/,
  turn_type: /^(consult|book)$/,
};

const scrubQuery = (query: string) => {
  const seen = new Set<string>();
  return query
    .split('&')
    .map((p) => {
      const i = p.indexOf('=');
      if (i <= 0) return '';
      const key = p.slice(0, i);
      if (!Object.prototype.hasOwnProperty.call(KNOWN, key) || seen.has(key)) return '';
      const value = p.slice(i + 1);
      const allowed = KNOWN[key];
      if (!allowed) {
        // `text=` only says «the user typed something»; plain listings send it empty too, so an empty one is dropped
        if (!value.replace(/\+|%20/gi, '').trim()) return '';
        seen.add(key);
        return `${key}=`;
      }
      seen.add(key);
      return `${key}=${allowed.test(value) ? value : value ? 'other' : ''}`;
    })
    .filter(Boolean)
    .join('&');
};

// "https://www.paziresh24.com/s/?text=…&ref=search_suggestion_box&x=1#h" → "…/s/?text=&ref=search_suggestion_box"
// Any other host: query and hash removed completely.
const keepQueryKeys = (url?: string) => {
  if (!url || !OWN_HOST.test(url)) return stripQuery(url);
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
