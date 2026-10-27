/**
 * DR-43 — `/sitemap-areas.xml`: the neighbourhood × specialty pages that may be indexed.
 *
 * The rows come from search-service (`GET /seapi/v1/search/areas-index` → `{min_indexable, items:[{city, gexp, area, count, href}]}`).
 * Only indexable rows with enough doctors are listed, so the sitemap never contradicts a page's own
 * `noindex`. No <lastmod>: nothing here knows when a list really changed, and a made-up date teaches
 * Google to ignore the field (same rule as the other listing sitemaps, ghane DR-41).
 */

export const AREAS_INDEX_PATH = '/seapi/v1/search/areas-index';
export const MIN_INDEXABLE_COUNT = 3;
const ORIGIN = 'https://www.paziresh24.com';
const SLUG = /^[a-z0-9-]+$/;

export type AreaIndexRow = { city?: unknown; gexp?: unknown; area?: unknown; count?: unknown; indexable?: unknown };

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The API answers `{min_indexable, items:[...]}`; a bare array is accepted too. Anything else is no rows. */
export const rowsOf = (payload: unknown): AreaIndexRow[] => {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    for (const key of ['items']) {
      const v = (payload as Record<string, unknown>)[key];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
};

/** The API's own threshold when it sends a sane one, else ours — the sitemap must follow the page's `indexable`. */
const minCount = (payload: unknown): number => {
  const v = payload && typeof payload === 'object' ? (payload as Record<string, unknown>).min_indexable : undefined;
  return typeof v === 'number' && Number.isFinite(v) && v >= 1 ? v : MIN_INDEXABLE_COUNT;
};

export const areaSitemapUrls = (payload: unknown): string[] => {
  const min = minCount(payload);
  const seen = new Set<string>();
  for (const row of rowsOf(payload)) {
    if (!row || typeof row !== 'object') continue;
    const { city, gexp, area, count, indexable } = row;
    if (![city, gexp, area].every(v => typeof v === 'string' && SLUG.test(v))) continue;
    // The API lists only indexable areas and sends no `indexable` flag; an explicit false still excludes.
    if (indexable === false || typeof count !== 'number' || !(count >= min)) continue;
    seen.add(`${ORIGIN}/s/${city}/${gexp}/${area}/`);
  }
  return [...seen].sort();
};

export const buildAreasSitemap = (payload: unknown): string => {
  const urls = areaSitemapUrls(payload)
    .map(u => `  <url><loc>${xmlEscape(u)}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls ? `\n${urls}\n` : '\n'}</urlset>\n`;
};
