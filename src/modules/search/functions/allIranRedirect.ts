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
