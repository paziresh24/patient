import { cardKey, LandingCard } from './landingPick';

/**
 * Our link: the sort chips over the first doctor row (Mohammad 2026-11-12: no office wait, no in-person turn —
 * «نمیخوام تبلیغ ویزیت حضوری کنم»). Every key comes from the search result itself.
 */
export type RowSort = 'rate' | 'reviews' | 'online';
export const ROW_SORTS: { id: RowSort; label: string }[] = [
  { id: 'rate', label: 'بیشترین رضایت' },
  { id: 'reviews', label: 'بیشترین نظر' },
  { id: 'online', label: 'زودترین ویزیت آنلاین' },
];

/** The earliest free online visit of a card (`consult_freeturn`, unix seconds) when it takes online visits, or Infinity. */
const earliestOnline = (card: LandingCard) => {
  if (card.consult_active_booking !== true) return Infinity;
  const at = Number(card.consult_freeturn);
  return Number.isFinite(at) && at > 0 ? at : Infinity;
};

/**
 * The same cards in another order: satisfaction (only with 10+ ratings), the number of ratings, the earliest online visit.
 * A card without the measure keeps its place after the others, in the search's own order (a stable sort).
 */
export const sortCards = (cards: LandingCard[], sort: RowSort) => {
  const key = (card: LandingCard) => {
    if (sort === 'rate') {
      const satisfaction = Number(card.satisfaction);
      return Number(card.rates_count ?? 0) >= 10 && Number.isFinite(satisfaction) ? -satisfaction : Infinity;
    }
    if (sort === 'reviews') return Number(card.rates_count ?? 0) > 0 ? -Number(card.rates_count) : Infinity;
    return earliestOnline(card);
  };
  return cards
    .map((card, i) => ({ card, i, k: key(card) }))
    .sort((a, b) => (a.k === b.k ? a.i - b.i : a.k - b.k))
    .map(x => x.card);
};

/**
 * Our design (`v0m`), the first doctor row (owner 2026-11-17: no sort chips; «زودترین ویزیت آنلاین» but mixed with
 * quality, «مثل بهترین‌ها»). One score per card, every key from the search result itself:
 *  - quality = the satisfaction percent pulled towards 90 by 50 imaginary ratings (a Bayesian average): 99% from 1,416
 *    ratings stays 98.7, 100% from 5 ratings drops to 90.9, so a few happy ratings never beat a long record;
 *  - waiting = 2 points for every hour until the earliest free online visit (`consult_freeturn`), at most 24 (12 hours):
 *    a doctor free in three hours must be 6 points better than one free now to come first.
 * A card that takes no online visit (`consult_active_booking`) goes after the others; ties keep the search's order.
 */
export const BLEND_PRIOR_COUNT = 50;
export const BLEND_PRIOR_MEAN = 90;
export const BLEND_POINTS_PER_HOUR = 2;
export const BLEND_MAX_HOURS = 12;

export const blendScore = (card: LandingCard, nowSeconds: number): number => {
  if (card.consult_active_booking !== true) return -Infinity;
  const count = Math.max(0, Number(card.rates_count) || 0);
  const raw = Number(card.satisfaction);
  const satisfaction = Number.isFinite(raw) && count > 0 ? Math.min(100, Math.max(0, raw)) : BLEND_PRIOR_MEAN;
  const quality = (count * satisfaction + BLEND_PRIOR_COUNT * BLEND_PRIOR_MEAN) / (count + BLEND_PRIOR_COUNT);
  const at = Number(card.consult_freeturn);
  const hours = Number.isFinite(at) && at > 0 ? Math.min(BLEND_MAX_HOURS, Math.max(0, (at - nowSeconds) / 3600)) : BLEND_MAX_HOURS;
  return quality - BLEND_POINTS_PER_HOUR * hours;
};

export const blendCards = (cards: LandingCard[], nowSeconds = Date.now() / 1000) =>
  cards
    .map((card, i) => ({ card, i, s: blendScore(card, nowSeconds) }))
    .sort((a, b) => (a.s === b.s ? a.i - b.i : b.s - a.s))
    .map(x => x.card);

/** our design: «درمانگران <specialty> در <city>» (owner 2026-11-19, tenth round); online: «درمانگران <specialty>» */
/** `_online` kept for the call sites: all Iran online has no city, and no «آنلاین» of our own (owner 2026-11-19) */
export const randomRowTitle = (label: string, cityName: string, _online?: boolean) => `درمانگران ${label}${cityName ? ` در ${cityName}` : ''}`;

/** our design, «online now»: what the row asks and keeps (tenth round; tehran and mashhad: 40 of the first 50 qualify) */
export const ONLINE_NOW_TITLE = 'درمانگران آنلاین';
export const onlineNowQualifies = (card: LandingCard, nowSeconds: number) => {
  const at = Number(card.consult_freeturn);
  return (
    card.consult_active_booking === true &&
    Number.isFinite(at) &&
    at > 0 &&
    at - nowSeconds <= 30 * 60 &&
    Number(card.rates_count ?? 0) >= 50 &&
    Number(card.satisfaction ?? 0) >= 95
  );
};

/**
 * Our design, «درمانگران آنلاین» (owner 2026-11-19, eleventh round). The row, page-wide and order-independent:
 *  1. only doctors free online within 30 minutes, 50+ ratings, 95%+ satisfaction (`onlineNowQualifies`), and none shown in any
 *     other part of the page (`exclude`: every other row's doctors, the visitor's bookmarks);
 *  2. ranked by satisfaction pulled towards 90% by 50 imaginary ratings (many reviews beat a few);
 *  3. ties: the earlier free slot, then the search's own order;
 *  4. at most two doctors of one specialty, so the row is not all GPs.
 */
export const ONLINE_NOW_PER_SPECIALTY = 2;
/**
 * The specialty a card counts under for «two per specialty» (twelfth round): the search's own group of its first expertise
 * (`expertises[0].expertise_groups[0].name`, e.g. «کلیه و مجاری ادراری» for both a urologist and a urology resident);
 * without one, its title without the degree («متخصص»، «دانشجوی تخصص»، «کارشناس ارشد» …), first one only.
 */
const DEGREE = /^(دانشجوی\s+)?(فوق\s+تخصص|فلوشیپ|متخصص|تخصص|دکترای\s+تخصصی|دکترای|دکتری|کارشناس\s+ارشد|کارشناس|پزشک)\s*/;
export const specialtyKey = (card: LandingCard) => {
  const expertises = (card as { expertises?: { expertise_groups?: { name?: string }[] }[] }).expertises;
  const group = Array.isArray(expertises) ? expertises[0]?.expertise_groups?.[0]?.name : undefined;
  if (group) return String(group).trim();
  let title = String(card.display_expertise ?? '').split(/[,،]/)[0].trim();
  for (let i = 0; i < 3 && DEGREE.test(title); i++) title = title.replace(DEGREE, '').trim();
  return title.replace(/^(بیماریهای|بیماری‌های|بیماری های)\s+/, '');
};
const quality = (card: LandingCard) => {
  const count = Math.max(0, Number(card.rates_count) || 0);
  const raw = Number(card.satisfaction);
  const satisfaction = Number.isFinite(raw) && count > 0 ? Math.min(100, Math.max(0, raw)) : BLEND_PRIOR_MEAN;
  return (count * satisfaction + BLEND_PRIOR_COUNT * BLEND_PRIOR_MEAN) / (count + BLEND_PRIOR_COUNT);
};
export const onlineNowRow = (cards: LandingCard[], exclude: Set<string>, size: number, nowSeconds = Date.now() / 1000) => {
  const perSpecialty = new Map<string, number>();
  const taken = new Set<string>();
  return cards
    .map((card, i) => ({ card, i, q: quality(card), at: Number(card.consult_freeturn) }))
    .filter(({ card }) => onlineNowQualifies(card, nowSeconds) && !exclude.has(cardKey(card)))
    .sort((a, b) => b.q - a.q || a.at - b.at || a.i - b.i)
    .filter(({ card }) => {
      const key = cardKey(card);
      const specialty = specialtyKey(card);
      const n = perSpecialty.get(specialty) ?? 0;
      if (taken.has(key) || n >= ONLINE_NOW_PER_SPECIALTY) return false;
      taken.add(key);
      perSpecialty.set(specialty, n + 1);
      return true;
    })
    .slice(0, size)
    .map(x => x.card);
};

/**
 * How many items fit in `rows` wrapped lines when one more item (`last`, «مشاهده همه») must still close the last line:
 * lines are filled in order, an item that does not fit starts the next line. Our design, round 14 (2026-11-20): the
 * specialties as two quiet lines of small pills, every one in sight, «مشاهده همه (N)» always the last.
 */
export const fitRows = (widths: number[], last: number, width: number, gap: number, rows = 2): number => {
  const lines = (list: number[]) => {
    let line = 1;
    let x = 0;
    for (const w of list) {
      if (x === 0) x = w;
      else if (x + gap + w <= width) x += gap + w;
      else {
        line += 1;
        x = w;
      }
    }
    return line;
  };
  for (let k = widths.length; k > 0; k -= 1) if (lines([...widths.slice(0, k), last]) <= rows) return k;
  return 0;
};
