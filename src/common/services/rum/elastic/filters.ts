// Query strings and hashes may carry health data (search text, params): never send them.
const stripQuery = (url?: string) => (url ? url.split('?')[0].split('#')[0] : url);

// "GET https://host/path?q=…" → "GET https://host/path"
const stripSpanName = (name?: string) => (name ? name.replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, '$1') : name);

export function scrubPayload(payload: any) {
  for (const tx of payload.transactions ?? []) {
    if (tx.context?.page) {
      tx.context.page.url = stripQuery(tx.context.page.url);
      tx.context.page.referer = stripQuery(tx.context.page.referer);
    }
    for (const span of tx.spans ?? []) {
      span.name = stripSpanName(span.name);
      if (span.context?.http?.url) span.context.http.url = stripQuery(span.context.http.url);
    }
  }
  for (const error of payload.errors ?? []) {
    if (error.context?.page) {
      error.context.page.url = stripQuery(error.context.page.url);
      error.context.page.referer = stripQuery(error.context.page.referer);
    }
  }
  return payload;
}
