/** Pure choices behind the DR-56 doctor rows: which cards qualify and which ones a row shows. */

export interface LandingCard {
  id?: string;
  title?: string;
  prefix?: string;
  display_expertise?: string;
  badges?: { title?: string }[] | null;
  booked_before?: boolean;
  [key: string]: unknown;
}

const RECOMMENDED_BADGE = 'منتخب پذیرش';
/** DR-02: the personal badge and flag on a no-text search for a visitor with history. */
const PERSONAL_BADGE = 'قبلاً نوبت';
/** The psychology group also lists speech and occupational therapists (ghane DR-56). */
const PSYCHOLOGY_WORDS = ['روانشناس', 'مشاوره', 'روان‌شناس'];

const badgeTitles = (card: LandingCard) => (Array.isArray(card.badges) ? card.badges.map(b => String(b?.title ?? '')) : []);

export const isRecommended = (card: LandingCard) => badgeTitles(card).some(t => t.includes(RECOMMENDED_BADGE));
export const isPersonal = (card: LandingCard) => card.booked_before === true || badgeTitles(card).some(t => t.includes(PERSONAL_BADGE));

/** The first listed specialty: the unit of «one doctor per specialty». */
export const mainSpecialty = (card: LandingCard) =>
  String(card.display_expertise ?? '')
    .split(',')[0]
    .trim();

/** By the first specialty: «کارشناس گفتاردرمانی, … روانشناسی» is a speech therapist (live, Tehran 2026-10-28). */
export const isPsychologist = (card: LandingCard) => PSYCHOLOGY_WORDS.some(w => mainSpecialty(card).includes(w));

/** A «منتخب» row needs at least this many; fewer and it becomes the plain row of that specialty. */
export const MIN_RECOMMENDED = 3;

const keyOf = (card: LandingCard) => String(card.id ?? card.title ?? '');

/**
 * Up to `size` cards in the API's order, skipping cards already shown in an earlier row (`seen`, updated)
 * and, with `diverse`, a second card of a specialty already in this row.
 */
export const pickCards = (cards: LandingCard[], { size, seen, diverse = false }: { size: number; seen: Set<string>; diverse?: boolean }) => {
  const picked: LandingCard[] = [];
  const specialties = new Set<string>();
  for (const card of cards) {
    if (picked.length >= size) break;
    const key = keyOf(card);
    if (!key || seen.has(key)) continue;
    if (diverse) {
      const spec = mainSpecialty(card);
      if (spec && specialties.has(spec)) continue;
      specialties.add(spec);
    }
    picked.push(card);
  }
  picked.forEach(card => seen.add(keyOf(card)));
  return picked;
};

export const qualifies = (card: LandingCard, only?: 'recommended' | 'psychologist' | 'recommended_psychologist') => {
  if (only === 'recommended') return isRecommended(card);
  if (only === 'psychologist') return isPsychologist(card);
  if (only === 'recommended_psychologist') return isRecommended(card) && isPsychologist(card);
  return true;
};

export const fullName = (card: LandingCard) => [card.prefix, card.title].filter(Boolean).join(' ');
/** The Plasmic card links its name and photo through `url.destination` (as the main list does), not `href`. */
export const cardUrl = (card: LandingCard) => ({ destination: String(card.url ?? ''), title: fullName(card) });

const decoded = (u: string) => {
  try {
    return decodeURI(u);
  } catch {
    return u;
  }
};
/** `/dr/x/`, `/dr/x`, `https://www.paziresh24.com/dr/x/` and the percent-encoded link the card renders are one profile. */
export const samePath = (a: string, b: string) => {
  const path = (u: string) => decoded(u.replace(/^https?:\/\/[^/]+/, '')).replace(/\/+$/, '');
  return path(a) === path(b);
};
