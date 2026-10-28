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
