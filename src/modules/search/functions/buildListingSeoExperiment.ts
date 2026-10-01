/**
 * City × specialty listing SEO experiment (ghane DR, owner approval 2026-09-18).
 *
 * Google shows our listing 4th–5th for "<specialty> <big city>" while nobat.ir / doctoreto lead with
 * «بهترین دکتر … <شهر>». This page already has what they don't: live first free slots and review counts.
 * For routes on the GrowthBook allow-list only, the title/description are rebuilt from the live result,
 * and valid BreadcrumbList + ItemList JSON-LD are emitted (the CMS `jsonld` is a bare {href,name} array
 * with no @context/@type, so Google cannot read it). Everything else keeps the CMS template untouched,
 * so the experiment is a page split: treated routes vs matched control routes, compared in Search Console.
 */

type SeoCrumb = { href?: string; name?: string };
type SearchAction = { title?: string; top_title?: string };
type SearchCard = {
  type?: string;
  title?: string;
  prefix?: string;
  url?: string;
  rates_count?: number;
  actions?: SearchAction[];
};

export type ListingSeoExperiment = {
  title: string;
  description: string;
  jsonlds: object[];
};

const ORIGIN = 'https://www.paziresh24.com';
const faNumber = (n: number) => n.toLocaleString('fa-IR');
const stripHtml = (s: string) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/** Path of a listing URL without query/hash, always with a trailing slash. */
export const listingPath = (asPath: string) => {
  const path = asPath.split(/[?#]/)[0];
  return path.endsWith('/') ? path : `${path}/`;
};

/** First free in-person slot text on the page («امروز …» beats «فردا …» beats any date). */
export const earliestSlot = (result: SearchCard[] = []): string | null => {
  const slots = result
    .flatMap(card => card.actions ?? [])
    .filter(action => action.title?.startsWith('نوبت') && action.top_title)
    .map(action => stripHtml(action.top_title as string))
    .filter(text => text.startsWith('اولین نوبت'))
    .map(text => text.replace(/^اولین نوبت\s*:\s*/, ''));
  return slots.find(s => s.startsWith('امروز')) ?? slots.find(s => s.startsWith('فردا')) ?? slots[0] ?? null;
};

/**
 * The CMS ships the listing breadcrumb as a bare [{href,name}] array under the JSON-LD media type,
 * so Google parses it, recognises nothing, and discards it without even logging an error: on
 * 2026-10-01 the Breadcrumbs report counted 236K valid items against 759K indexed pages and `/s/`
 * drew no rich result at all (ghane DR-51). Same data, wrapped so it can be read.
 *
 * A crumb with no `name` is unusable and goes first. Of what survives, a crumb with no `href` is
 * only usable as the LAST one, where Google explicitly does not require `item` ("If the breadcrumb
 * is the last item in the breadcrumb trail, item is not required") — and the last crumb is the
 * current page, the level Google renders. The two passes must run in that order and the second must
 * index into the SURVIVORS: keying "is this the last one?" off the original array means a single
 * piece of trailing junk ({} or a nameless crumb) silently deletes the real last crumb.
 *
 * Fewer than two items is a product call, not a schema rule — Google accepts a one-item list, but a
 * trail showing only «پذیرش۲۴» tells the searcher nothing, so we emit nothing instead.
 */
export const buildListingBreadcrumbJsonLd = (crumbs: SeoCrumb[] | undefined): object | null => {
  if (!Array.isArray(crumbs)) return null;
  const named = crumbs.filter(crumb => crumb?.name);
  const kept = named.filter((crumb, index) => crumb.href || index === named.length - 1);
  if (kept.length < 2) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: kept.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      ...(crumb.href ? { item: absoluteCrumbHref(crumb.href) } : {}),
    })),
  };
};

/** CMS hrefs are absolute today, but `item` must be, so do not rely on that. */
const absoluteCrumbHref = (href: string): string => {
  try {
    return new URL(href, ORIGIN).toString();
  } catch {
    return href;
  }
};

/**
 * What the listing page hands to <Seo jsonlds>. `seoInfo.jsonld` is typed as an open object array,
 * so a route is free to ship real structured data there. Partition rather than choose: anything
 * carrying `@type` is already a document and passes through untouched, everything else is treated
 * as a crumb. A mixed array must not short-circuit — returning it whole would ship the unreadable
 * {href,name} blob this function exists to remove.
 *
 * Returns [] rather than [undefined], which used to render an empty <script type="application/ld+json">
 * on every page whose seoInfo had no jsonld.
 */
export const listingJsonLds = (jsonld: unknown): object[] => {
  if (!Array.isArray(jsonld) || jsonld.length === 0) return [];
  const isObject = (item: unknown): item is Record<string, unknown> => !!item && typeof item === 'object';
  const documents = jsonld.filter(item => isObject(item) && '@type' in item) as object[];
  const crumbs = jsonld.filter(item => isObject(item) && !('@type' in item)) as SeoCrumb[];
  const breadcrumb = buildListingBreadcrumbJsonLd(crumbs);
  return breadcrumb ? [breadcrumb, ...documents] : documents;
};

export const buildListingSeoExperiment = ({
  asPath,
  routes,
  crumbs,
  total,
  result,
}: {
  asPath: string;
  routes: Array<string | null>;
  crumbs: SeoCrumb[] | undefined;
  total: number | undefined;
  result: SearchCard[] | undefined;
}): ListingSeoExperiment | null => {
  if (asPath.includes('?')) return null; // filtered / paginated / text views keep the CMS template
  const path = listingPath(asPath);
  if (!routes.some(route => route && listingPath(route) === path)) return null;

  const city = crumbs?.[1]?.name?.trim();
  const group = crumbs?.[crumbs.length - 1]?.name?.trim();
  if (!city || !group || !crumbs || crumbs.length < 3 || !total) return null;

  const cards = result ?? [];
  const slot = earliestSlot(cards);
  const soonDay = slot?.match(/^(امروز|فردا)/)?.[1];
  const reviews = cards.reduce((sum, card) => sum + (card.rates_count ?? 0), 0);

  const title = `بهترین دکتر ${group} ${city}، نوبت اینترنتی${soonDay ? ` از ${soonDay}` : ''}`;
  const description = [
    `${faNumber(total)} پزشک ${group} در ${city}`,
    slot ? `اولین نوبت خالی: ${slot}` : null,
    reviews > 0 ? `بیش از ${faNumber(reviews)} نظر بیماران` : null,
    'مقایسه و نوبت‌دهی آنلاین در پذیرش۲۴',
  ]
    .filter(Boolean)
    .join(' · ');

  const breadcrumbList = buildListingBreadcrumbJsonLd(crumbs);
  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `بهترین دکتر ${group} ${city}`,
    numberOfItems: total,
    itemListElement: cards
      .filter(card => card.type === 'doctor' && card.url)
      .slice(0, 10)
      .map((card, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${ORIGIN}${encodeURI(decodeURI(card.url as string))}`,
        name: [card.prefix, card.title].filter(Boolean).join(' '),
      })),
  };

  return { title, description, jsonlds: [breadcrumbList, itemList].filter(Boolean) as object[] };
};

export default buildListingSeoExperiment;
