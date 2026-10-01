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
 * A crumb with no `name` is unusable. A crumb with no `href` is only usable as the LAST one, where
 * Google explicitly does not require `item` ("If the breadcrumb is the last item in the breadcrumb
 * trail, item is not required") — and the last crumb is the current page, the level Google renders,
 * so dropping it would be worse than keeping it. Fewer than two crumbs is a trail with nothing to
 * show, so emit nothing rather than markup Google would reject.
 */
export const buildListingBreadcrumbJsonLd = (crumbs: SeoCrumb[] | undefined): object | null => {
  if (!Array.isArray(crumbs)) return null;
  const lastIndex = crumbs.length - 1;
  const kept = crumbs.filter((crumb, index) => crumb?.name && (crumb.href || index === lastIndex));
  if (kept.length < 2) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: kept.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      ...(crumb.href ? { item: crumb.href } : {}),
    })),
  };
};

/**
 * What the listing page hands to <Seo jsonlds>. `seoInfo.jsonld` is typed as an open object array,
 * so a route is free to ship real structured data there; that is passed through untouched and only
 * the bare crumb array is converted. Returns [] rather than [undefined], which used to render an
 * empty <script type="application/ld+json"></script> on every page whose seoInfo had no jsonld.
 */
export const listingJsonLds = (jsonld: unknown): object[] => {
  if (!Array.isArray(jsonld) || jsonld.length === 0) return [];
  const alreadyStructured = jsonld.some(item => item && typeof item === 'object' && '@type' in item);
  if (alreadyStructured) return jsonld as object[];
  const breadcrumb = buildListingBreadcrumbJsonLd(jsonld as SeoCrumb[]);
  return breadcrumb ? [breadcrumb] : [];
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
