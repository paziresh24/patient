import { LandingCard } from './landingPick';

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
