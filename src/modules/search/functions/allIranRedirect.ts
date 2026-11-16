import { ParsedUrlQuery } from 'querystring';

/**
 * `/s/ir/` is the same page as `/s/` and redirects there (2023, 308). The redirect must keep the query:
 * the app itself links `/s/ir/?turn_type=consult&text=…` (booking «پزشکان آنلاین بیشتر», recommend), and
 * dropping it turned a search for «روماتولوژی» online into the bare all-Iran page (owner 2026-10-28).
 */
export const allIranRedirectDestination = (query: ParsedUrlQuery): string => {
  const search = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (key === 'params' || value === undefined) return;
    (Array.isArray(value) ? value : [value]).forEach(v => search.append(key, v));
  });
  const qs = search.toString();
  return qs ? `/s/?${qs}` : '/s';
};

/**
 * Temporary (307), never permanent: a browser keeps a 301/308 with no expiry and stops asking the server, so
 * the query-dropping 308 above stayed in visitors' browsers after the fix (owner 2026-10-28: «نباید ریدایرکت
 * دائمی باشه»). A wrong permanent redirect cannot be taken back from the server.
 */
export const allIranRedirect = (query: ParsedUrlQuery) => ({ destination: allIranRedirectDestination(query), permanent: false });

/** A free-text route segment with no text (`q-`, `q-%20`): search-service answers 400 for it. */
const isEmptyTextSegment = (segment: unknown): boolean => typeof segment === 'string' && /^q-\s*$/.test(segment);

/**
 * `/s/<city>/q-/` carries an empty free-text search: search-service rejects it with 400 and the page went out as a
 * 503 error page (crawlers asked for `/s/ir/q-/` every few seconds: ~20 x 503 a day on the gateway, 2026-11-15/16).
 * The same page without the empty segment is what the visitor meant, so it is a temporary redirect there
 * (the query string stays; `/s/ir/` then lands on `/s/` through allIranRedirect). null = nothing to drop.
 */
export const emptyTextSegmentRedirect = (query: ParsedUrlQuery) => {
  const params = Array.isArray(query.params) ? query.params : query.params ? [query.params] : [];
  if (!params.some(isEmptyTextSegment)) return null;
  const kept = params.filter(segment => !isEmptyTextSegment(segment));
  if (kept.length === 0 || (kept.length === 1 && kept[0] === 'ir')) {
    return allIranRedirect({ ...query, params: ['ir'] });
  }
  const search = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (key === 'params' || value === undefined) return;
    (Array.isArray(value) ? value : [value]).forEach(v => search.append(key, v));
  });
  const qs = search.toString();
  const path = `/s/${kept.map(segment => encodeURIComponent(segment)).join('/')}/`;
  return { destination: qs ? `${path}?${qs}` : path, permanent: false };
};
