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
 * All or nothing, deliberately. Earlier versions of this function dropped the crumbs they could not
 * use and renumbered the rest, which publishes a hierarchy that does not exist — «پذیرش۲۴ › پوست و
 * مو» for a page that really sits under «اصفهان». A breadcrumb Google cannot read costs us a rich
 * result; a breadcrumb that lies costs us the trust the rich result is for. So one unusable crumb
 * means no breadcrumb, and nothing is invented to fill a gap.
 *
 * Usable means: a non-empty string `name`, and an absolute http(s) `href` — except on the LAST
 * crumb, where Google explicitly does not require `item` ("If the breadcrumb is the last item in
 * the breadcrumb trail, item is not required"). The href is validated, never rewritten: resolving
 * it against our origin would launder `javascript:`, `data:` and `//evil.com/x` into something that
 * looks like ours.
 */
const crumbName = (name: unknown): string | null =>
  typeof name === 'string' && name.trim() ? name.trim() : null;

const absoluteHttpHref = (href: unknown): string | null => {
  if (typeof href !== 'string') return null;
  const trimmed = href.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
};

export const buildListingBreadcrumbJsonLd = (crumbs: SeoCrumb[] | undefined): object | null => {
  if (!Array.isArray(crumbs) || crumbs.length < 2) return null;
  const itemListElement = [];
  for (let index = 0; index < crumbs.length; index += 1) {
    const name = crumbName(crumbs[index]?.name);
    if (!name) return null;
    const href = absoluteHttpHref(crumbs[index]?.href);
    if (!href && index !== crumbs.length - 1) return null;
    itemListElement.push({ '@type': 'ListItem', position: index + 1, name, ...(href ? { item: href } : {}) });
  }
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement };
};

/**
 * What the listing page hands to <Seo jsonlds>. `seoInfo.jsonld` is typed as an open object array,
 * so a route is free to ship real structured data there; that passes through untouched and only the
 * bare crumb array is converted.
 *
 * Both sides are identified POSITIVELY, by what the object has rather than by what it lacks. Two
 * earlier versions split on the absence of a key — first `@type`, then `@context` — and each time
 * the CMS only had to stamp that key onto its crumbs for the raw {href,name} blob to be waved
 * through as a document, which is the very thing this function exists to delete. A crumb is an
 * object carrying `href` or `name`; anything else that is an object is somebody's document and is
 * not ours to interpret. A crumb that also carries `@context` or `@type` is still a crumb.
 */
const isPlainObject = (item: unknown): item is Record<string, unknown> =>
  !!item && typeof item === 'object' && !Array.isArray(item);

const isCrumbLike = (item: Record<string, unknown>): boolean => 'href' in item || 'name' in item;

export const listingJsonLds = (jsonld: unknown): object[] => {
  if (!Array.isArray(jsonld) || jsonld.length === 0) return [];
  const objects = jsonld.filter(isPlainObject);
  const crumbs = objects.filter(isCrumbLike) as SeoCrumb[];
  const documents = objects.filter(item => !isCrumbLike(item)) as object[];
  const breadcrumb = crumbs.length ? buildListingBreadcrumbJsonLd(crumbs) : null;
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
