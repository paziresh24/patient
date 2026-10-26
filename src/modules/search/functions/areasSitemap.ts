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

/** Accepts the array itself or `{ items | rows | data | areas: [...] }` (the API answers `{min_indexable, items}`); anything else is no rows. */
export const rowsOf = (payload: unknown): AreaIndexRow[] => {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    for (const key of ['items', 'rows', 'data', 'areas']) {
      const v = (payload as Record<string, unknown>)[key];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
};

export const areaSitemapUrls = (payload: unknown): string[] => {
  const seen = new Set<string>();
  for (const row of rowsOf(payload)) {
    if (!row || typeof row !== 'object') continue;
    const { city, gexp, area, count, indexable } = row;
    if (![city, gexp, area].every(v => typeof v === 'string' && SLUG.test(v))) continue;
    // The API lists only indexable areas and sends no `indexable` flag; an explicit false still excludes.
    if (indexable === false || typeof count !== 'number' || !(count >= MIN_INDEXABLE_COUNT)) continue;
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
