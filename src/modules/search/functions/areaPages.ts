/**
 * DR-43 — neighbourhood × specialty listing pages (`/s/tehran/<specialty>/<area>/`).
 *
 * The API (search-service) is the only thing that decides whether a page is an area page: it answers
 * `area` for `/s/<city>/<specialty>/<area>` and `area_links` for the parent `/s/<city>/<specialty>`.
 * Everything here is inert when neither key is in the response, so a response without them renders
 * exactly the page of today — that is also the rollback (switch the API side off, the pages 404 there).
 */

export type AreaInfo = {
  id: string;
  slug: string;
  name_fa: string;
  name_en?: string | null;
  district_no?: number | null;
  city_slug?: string;
  total?: number;
  /** false ⇒ the page works but is thin (too few doctors): `noindex, follow`, out of links and sitemap. */
  indexable?: boolean;
  /** The API's own directive for the page: `index, follow` or `noindex, follow`. */
  robots?: string;
};

export type AreaLink = { slug: string; name_fa: string; count: number; href?: string };

type Crumb = { name?: unknown };

const SLUG = /^[a-z0-9-]+$/;
const ORIGIN = 'https://www.paziresh24.com';

/** The path of a listing URL without query/hash, always ending in a slash. */
export const cleanListingPath = (asPath: string) => {
  const path = asPath.split(/[?#]/)[0];
  return path.endsWith('/') ? path : `${path}/`;
};

export const isAreaInfo = (value: unknown): value is AreaInfo =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as AreaInfo).slug === 'string' &&
  SLUG.test((value as AreaInfo).slug) &&
  typeof (value as AreaInfo).name_fa === 'string' &&
  (value as AreaInfo).name_fa.trim() !== '';

/**
 * `noindex, follow` for a thin area page and for any query-string variant of an area page; otherwise the
 * API's own directive when it sends a valid one; otherwise undefined (= whatever the page does today).
 */
export const areaRobots = (area: AreaInfo | undefined, asPath = ''): string | undefined => {
  if (!area) return undefined;
  if (asPath.includes('?') || area.indexable === false) return 'noindex, follow';
  return area.robots === 'index, follow' || area.robots === 'noindex, follow' ? area.robots : undefined;
};

/** An area page is its own canonical: never the parent listing, never a query-string variant. */
export const areaCanonicalUrl = (asPath: string) => `${ORIGIN}${cleanListingPath(asPath)}`;

/** `/s/tehran/dermatology/saadat-abad/?page=2` → `/s/tehran/dermatology/`. */
export const parentListingPath = (asPath: string) => {
  const segments = cleanListingPath(asPath).split('/').filter(Boolean);
  return `/${segments.slice(0, -1).join('/')}/`;
};

const crumbName = (jsonld: unknown, indexFromEnd: number): string | null => {
  if (!Array.isArray(jsonld)) return null;
  const crumb = jsonld[jsonld.length - 1 - indexFromEnd] as Crumb | undefined;
  return typeof crumb?.name === 'string' && crumb.name.trim() ? crumb.name.trim() : null;
};

/**
 * Specialty and city names for the link texts. They come from the page's own breadcrumb JSON-LD
 * ([پذیرش۲۴, city, specialty] on the parent, [.., city, specialty, area] on an area page) so the
 * words are the CMS's, not invented here. Null when the shape is not the expected one.
 */
export const listingNames = (jsonld: unknown, isAreaPage: boolean, areaName?: string) => {
  // On an area page the last crumb must be the area itself, else the positions are not what we assume.
  if (isAreaPage && crumbName(jsonld, 0) !== (areaName ?? '').trim()) return null;
  const fromEnd = isAreaPage ? 1 : 0;
  const group = crumbName(jsonld, fromEnd);
  const city = crumbName(jsonld, fromEnd + 1);
  return group && city ? { group, city } : null;
};

/** Links the page may print: valid slug, a name, a positive count; href is always rebuilt from the slug. */
export const usableAreaLinks = (links: unknown, parentPath: string): Array<Required<AreaLink>> => {
  if (!Array.isArray(links)) return [];
  const out: Array<Required<AreaLink>> = [];
  for (const link of links as AreaLink[]) {
    if (!link || typeof link.slug !== 'string' || !SLUG.test(link.slug)) continue;
    if (typeof link.name_fa !== 'string' || !link.name_fa.trim()) continue;
    const count = Number(link.count);
    if (!Number.isFinite(count) || count < 1) continue;
    // Always built from the slug under THIS listing: an API href is never trusted to stay on the page's city/specialty.
    out.push({ slug: link.slug, name_fa: link.name_fa.trim(), count, href: `${parentPath}${link.slug}/` });
  }
  return out;
};
