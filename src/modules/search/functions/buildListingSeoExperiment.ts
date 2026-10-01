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
  // trim() does not remove the bidi marks a Persian CMS can leave on either end, and whitespace
  // anywhere inside means the emitted `item` is not the URL the rendered breadcrumb links to.
  const cleaned = href.replace(/[‎‏‪-‮]/g, '').trim();
  if (/\s/.test(cleaned)) return null;
  return /^https?:\/\//i.test(cleaned) ? cleaned : null;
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
 * What the listing page hands to <Seo jsonlds>.
 *
 * This converts ONE shape and refuses to guess about any other. If every element is crumb-shaped —
 * an object whose own keys are a subset of {href, name, @type, @context}, carrying at least href or
 * name — the array is the CMS breadcrumb and becomes a BreadcrumbList. Anything else is passed
 * through byte-identical to what the page ships today, so a route that puts real structured data in
 * `seoInfo.jsonld` keeps it exactly as it had it.
 *
 * Three earlier versions tried to sort the array element by element — on the absence of `@type`,
 * then the absence of `@context`, then the presence of `href`/`name` — and each one misfiled a
 * legitimate document and destroyed output that used to ship. The last was the worst: `name` is on
 * nearly every schema.org type (this repo's own /center/ page emits a MedicalClinic with one), so a
 * document anywhere but last left the page with no JSON-LD at all. Across ~50 sampled live listing
 * routes every `seoInfo.jsonld` is a bare crumb array and none carries a document, so the sorting
 * was solving a case that has never been observed, and paying for it with real regressions. All of
 * it is gone: one positive test over the whole array, and otherwise hands off.
 */
const CRUMB_KEYS = new Set(['href', 'name', '@type', '@context']);

const isCrumbShaped = (item: unknown): boolean => {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const keys = Object.keys(item as object);
  return keys.length > 0 && keys.every(key => CRUMB_KEYS.has(key)) && ('href' in item || 'name' in item);
};

export const listingJsonLds = (jsonld: unknown): object[] => {
  if (!Array.isArray(jsonld) || jsonld.length === 0) return [];
  if (!jsonld.every(isCrumbShaped)) return jsonld as object[];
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
