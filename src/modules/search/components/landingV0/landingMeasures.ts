import { LandingCard } from './landingPick';

/**
 * Measured facts of one doctor for the redesigned card (our link): the site's own wait label from the patients' reports
 * (`waiting_time`, e.g. «کمتر از نیم ساعت», over `waiting_time_info.waiting_time_count` reports; the minutes field
 * `average_waiting_time` disagrees with it on live data — 00:01:00 next to 0.58 h — so it is not shown) and the insurances.
 */
export const WAIT_ORDER = ['کمتر از نیم ساعت', 'کمتر از یک ساعت', 'بیشتر از یک ساعت', 'کمتر از دو ساعت', 'بیشتر از دو ساعت'];
export const landingFacts = (card: LandingCard) => {
  const info = (Array.isArray(card.waiting_time_info) ? card.waiting_time_info[0] : card.waiting_time_info) as
    | { waiting_time_count?: number; waiting_time_title?: string }
    | undefined;
  const label = typeof card.waiting_time === 'string' ? card.waiting_time : info?.waiting_time_title;
  const waitLabel = label && WAIT_ORDER.includes(label) ? label : undefined;
  const insurances = Array.isArray(card.insurances) ? (card.insurances as unknown[]).filter((x): x is string => typeof x === 'string') : [];
  return { waitLabel, waitReports: Number(info?.waiting_time_count ?? 0), insurances };
};

/** The online-visit «center» of the booking system (an online turn, not an office). */
export const ONLINE_CENTER = '5532';
export type RowSort = 'rate' | 'wait' | 'soon';
export const ROW_SORTS: { id: RowSort; label: string }[] = [
  { id: 'rate', label: 'بیشترین رضایت' },
  { id: 'wait', label: 'کمترین معطلی' },
  { id: 'soon', label: 'زودترین نوبت' },
];
/** Earliest free in-person turn of a card (`freeturns_info[].freeturn`, unix seconds), or Infinity. */
const earliestTurn = (card: LandingCard) => {
  const turns = Array.isArray(card.freeturns_info) ? (card.freeturns_info as { freeturn?: string | number; center_id?: string }[]) : [];
  // 5532 is the online-visit «center»: an in-person row is sorted by in-person turns only
  const times = turns
    .filter(t => String(t?.center_id ?? '') !== ONLINE_CENTER)
    .map(t => Number(t?.freeturn))
    .filter(t => Number.isFinite(t) && t > 0);
  return times.length ? Math.min(...times) : Infinity;
};
/**
 * Our link: the same cards in another order, from the search data itself — satisfaction (only with 10+ ratings), the
 * site's wait label (10+ reports), the earliest free turn. A card without the measure keeps its place after the others,
 * in the search's own order (a stable sort).
 */
export const sortCards = (cards: LandingCard[], sort: RowSort) => {
  const key = (card: LandingCard) => {
    if (sort === 'rate') return Number(card.rates_count ?? 0) >= 10 ? -Number(card.satisfaction ?? 0) : Infinity;
    if (sort === 'wait') {
      const facts = landingFacts(card);
      return facts.waitReports >= 10 && facts.waitLabel ? WAIT_ORDER.indexOf(facts.waitLabel) : Infinity;
    }
    return earliestTurn(card);
  };
  return cards
    .map((card, i) => ({ card, i, k: key(card) }))
    .sort((a, b) => (a.k === b.k ? a.i - b.i : a.k - b.k))
    .map(x => x.card);
};
