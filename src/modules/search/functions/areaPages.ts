/**
 * DR-43 — neighbourhood × specialty listing pages (`/s/tehran/<specialty>/<area>/`).
 *
 * The API (search-service) is the only thing that decides whether a page is an area page: it answers
 * `area` for `/s/<city>/<specialty>/<area>` and `area_links` for the parent `/s/<city>/<specialty>`.
 * Everything here is inert when neither key is in the response, so a response without them renders
 * exactly the page of today — that is also the rollback (switch the API side off, the pages 404 there).
 */

import { buildDoctorItemList, listingJsonLds, listingPath } from './buildListingSeoExperiment';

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

/** The path of a listing URL without query/hash, always ending in a slash (one implementation, shared with DR-41). */
export const cleanListingPath = listingPath;

export const isAreaInfo = (value: unknown): value is AreaInfo =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as AreaInfo).slug === 'string' &&
  SLUG.test((value as AreaInfo).slug) &&
  typeof (value as AreaInfo).name_fa === 'string' &&
  (value as AreaInfo).name_fa.trim() !== '';

/**
 * Query keys that only say where a visitor came from. They change nothing in the list, so they must not turn a
 * page into a «filtered variant»: no noindex (the canonical to the clean URL is enough) and no hidden neighbourhood row.
 */
const HARMLESS_QUERY_KEY = /^(utm_.*|gad_.*|mc_.*|pk_.*|version_code|ref|fbclid|gclid|gclsrc|dclid|msclkid|yclid|_ga|_gl|application|download_source)$/i;

const queryOf = (asPath: string) => new URLSearchParams(asPath.split('#')[0].split('?')[1] ?? '');

/** The part of the query that changes the list: filters, sort, text, page — everything that is not tracking. */
export const userQueryString = (asPath: string, { dropPage = false } = {}) => {
  const kept = new URLSearchParams();
  queryOf(asPath).forEach((value, key) => {
    if (HARMLESS_QUERY_KEY.test(key) || (dropPage && key === 'page')) return;
    kept.append(key, value);
  });
  return kept.toString();
};

export const hasUserQuery = (asPath: string) => userQueryString(asPath) !== '';

/** A filter the visitor can remove: not tracking, not the page number, not the default `freeturn=all`. */
export const hasActiveFilter = (asPath: string) => {
  const q = new URLSearchParams(userQueryString(asPath, { dropPage: true }));
  if (q.get('freeturn') === 'all') q.delete('freeturn');
  return q.toString() !== '';
};

/**
 * `noindex, follow` for a thin area page and for a real filtered/sorted/paged variant of an area page (tracking
 * parameters do not count: its canonical is the clean URL); otherwise the API's own directive when it sends a valid one;
 * otherwise undefined (= whatever the page does today).
 */
export const areaRobots = (area: AreaInfo | undefined, asPath = ''): string | undefined => {
  if (!area) return undefined;
  if (hasUserQuery(asPath) || area.indexable === false) return 'noindex, follow';
  return area.robots === 'index, follow' || area.robots === 'noindex, follow' ? area.robots : undefined;
};

/** An area page is its own canonical: never the parent listing, never a query-string variant. */
export const areaCanonicalUrl = (asPath: string) => `${ORIGIN}${cleanListingPath(asPath)}`;

/**
 * The × on the neighbourhood chip: the parent specialty page WITH the visitor's own filters (freeturn, sort, gender…),
 * minus the area segment, the page number and tracking parameters. `/s/tehran/dermatology/saadat-abad/?freeturn=today&utm_x=1&page=2`
 * → `/s/tehran/dermatology/?freeturn=today`.
 */
export const parentListingHref = (asPath: string) => {
  const qs = userQueryString(asPath, { dropPage: true });
  return `${parentListingPath(asPath)}${qs ? `?${qs}` : ''}`;
};

/** What to tell a visitor whose filter emptied a tiny neighbourhood — in the words of the filter they chose. */
export const areaEmptyTitle = (areaName: string, asPath: string, freeturnLabels: Record<string, string>) => {
  const freeturn = queryOf(asPath).get('freeturn');
  if (freeturn === 'today') return `امروز در ${areaName} نوبتی نیست`;
  // own keys only: `?freeturn=constructor` must not print a function
  if (freeturn && freeturn !== 'all' && Object.prototype.hasOwnProperty.call(freeturnLabels, freeturn))
    return `برای «${freeturnLabels[freeturn]}» در ${areaName} نوبتی پیدا نشد`;
  return hasActiveFilter(asPath) ? `با فیلترهای انتخاب‌شده در ${areaName} پزشکی پیدا نشد` : `در ${areaName} پزشکی پیدا نشد`;
};

/** `/s/<city>/<specialty>/<area>` as the route params of a page, or null. */
export const areaRouteOf = (params: unknown): { city: string; gexp: string; area: string } | null => {
  if (!Array.isArray(params) || params.length !== 3) return null;
  const [city, gexp, area] = params as string[];
  return [city, gexp, area].every(v => typeof v === 'string' && SLUG.test(v)) ? { city, gexp, area } : null;
};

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

/**
 * The CMS specialty crumb is sometimes already «پوست و مو در تهران» (or «… تهران»): `bare` is the specialty
 * without the city, `withCity` says the city exactly once. One rule for every text that needs either.
 */
export const specialtyWithCity = (group: string, city: string) => {
  const tail = new RegExp(`(\\s+در)?\\s+${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  const bare = group.replace(tail, '').trim() || group;
  return { bare, withCity: group.endsWith(city) ? group : `${group} ${city}` };
};

/** «بهترین دکتر پوست و مو در سعادت آباد تهران». */
export const areaItemListName = (jsonld: unknown, area: AreaInfo): string | null => {
  const names = listingNames(jsonld, true, area.name_fa);
  if (!names) return null;
  return `بهترین دکتر ${specialtyWithCity(names.group, names.city).bare} در ${area.name_fa} ${names.city}`;
};

/**
 * JSON-LD for the listing page: today's breadcrumb output, plus — on a clean area URL with doctors — an ItemList of
 * the first doctors (Physician + the card's own rating; see buildDoctorItemList). Never throws, never invents.
 */
export const listingPageJsonLds = ({
  jsonld,
  area,
  asPath,
  total,
  result,
}: {
  jsonld: unknown;
  area: AreaInfo | undefined;
  asPath: string;
  total: number | undefined;
  result: unknown[] | undefined;
}): object[] => {
  const base = listingJsonLds(jsonld);
  // a thin page is told `noindex`: it publishes no list claim either
  if (!area || area.indexable === false || asPath.includes('?') || !total) return base;
  const name = areaItemListName(jsonld, area);
  if (!name) return base;
  const itemList = buildDoctorItemList({ name, total, cards: (Array.isArray(result) ? result : []) as any });
  return itemList.itemListElement.length > 0 ? [...base, itemList] : base;
};

/** Same links, for the «محله‌ها» sheet: they carry the visitor's own filters (freeturn, sort…) so choosing a neighbourhood keeps them. */
export const areaSheetLinks = (links: unknown, asPath: string) => {
  const qs = userQueryString(asPath, { dropPage: true });
  return usableAreaLinks(links, cleanListingPath(asPath)).map(l => ({ ...l, href: `${l.href}${qs ? `?${qs}` : ''}` }));
};
