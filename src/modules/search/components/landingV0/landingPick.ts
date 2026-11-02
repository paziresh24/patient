/** Pure choices behind the DR-56 doctor rows: which cards qualify and which ones a row shows. */

import { BOOKING_LABEL } from './landingContent';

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

/**
 * One doctor, one place on the page (owner, 2026-10-30): the profile page is the doctor, whatever centre the API card
 * stands for (the same doctor can come back under another centre's id).
 */
export const cardKey = (card: LandingCard) => {
  const path = decoded(
    String(card.url ?? '')
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0],
  ).replace(/\/+$/, '');
  return path || String(card.id ?? card.title ?? '');
};

/**
 * Up to `size` cards in the API's order, skipping cards already shown in an earlier row (`seen`, updated)
 * and, with `diverse`, a second card of a specialty already in this row.
 */
export const pickCards = (
  cards: LandingCard[],
  { size, seen, diverse = false }: { size: number; seen: Set<string>; diverse?: boolean },
) => {
  const picked: LandingCard[] = [];
  const specialties = new Set<string>();
  for (const card of cards) {
    if (picked.length >= size) break;
    const key = cardKey(card);
    // `seen` grows as cards are taken: a card listed twice (the city and all-Iran lists) is shown once.
    if (!key || seen.has(key)) continue;
    if (diverse) {
      const spec = mainSpecialty(card);
      if (spec && specialties.has(spec)) continue;
      specialties.add(spec);
    }
    picked.push(card);
    seen.add(key);
  }
  return picked;
};

/** Under this many reviews people ignore a rating (Hamidi's trust-signal table): it never opens a quality row. */
export const MIN_LEAD_REVIEWS = 3;
const reviewsOf = (card: LandingCard) => {
  const n = Number(card.rates_count);
  return Number.isFinite(n) ? n : 0;
};

/**
 * A quality row («خوش‌برخورد», «محبوب», «کمترین معطلی») opens with a doctor whose rating stands on at least three
 * reviews (owner, 2026-10-31): the first such card moves to the front, every other card keeps its place in the API's
 * order and nobody is dropped. A row where nobody has three reviews is left as it is. `rates_count` is the number the
 * card shows as «(۴۲۰ نظر)».
 */
export const thinRatingNotFirst = <T extends LandingCard>(cards: T[], min = MIN_LEAD_REVIEWS): T[] => {
  if (!cards.length || reviewsOf(cards[0]) >= min) return cards;
  const lead = cards.findIndex(card => reviewsOf(card) >= min);
  if (lead < 0) return cards;
  return [cards[lead], ...cards.slice(0, lead), ...cards.slice(lead + 1)];
};

/**
 * A general practitioner by the first listed specialty. The text search «پزشک عمومی» also brings specialists
 * (live 2026-10-29: «متخصص کودکان» in Mashhad, surgeons and an ENT in Ardakan, a dermatologist in Tehran), which the
 * old specialty route never did.
 */
const GP_WORDS = ['پزشک عمومی', 'دکترای حرفه‌ای پزشکی', 'دکترای حرفه ای پزشکی'];
export const isGeneralPractitioner = (card: LandingCard) => GP_WORDS.some(w => mainSpecialty(card).includes(w));

export type CardFilter = 'recommended_gp' | 'gp' | 'psychologist' | 'recommended_psychologist';
export const qualifies = (card: LandingCard, only?: CardFilter) => {
  if (only === 'gp') return isGeneralPractitioner(card);
  if (only === 'recommended_gp') return isRecommended(card) && isGeneralPractitioner(card);
  if (only === 'psychologist') return isPsychologist(card);
  if (only === 'recommended_psychologist') return isRecommended(card) && isPsychologist(card);
  return true;
};
/** The plain row a «منتخب» row falls back to: the same specialty, without the badge requirement. */
export const fallbackFilter = (only?: CardFilter): CardFilter | undefined =>
  only === 'recommended_gp' ? 'gp' : only === 'recommended_psychologist' ? 'psychologist' : only;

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

type Action = { title?: string; url?: string; outline?: boolean; top_title?: string };
type Badge = { title?: string };

const isOnline = (a: Action) => String(a.title ?? '').includes('آنلاین') || String(a.url ?? '').startsWith('/factor/');

/**
 * The card's buttons like the search results (owner, 2026-10-29: «اولویت با ویزیت آنلاین»): the online visit first
 * and filled, the booking hollow beside it, on both landings. The no-text route sends both filled (two equal blue
 * buttons competed); a doctor with one kind of turn gets that one, filled. «نوبت‌دهی» is the office's word: the
 * patient's is «دریافت نوبت».
 */
export const cardActions = (actions: unknown, allOutline = false): Action[] => {
  const list = (Array.isArray(actions) ? actions : []) as Action[];
  const ordered = [...list.filter(isOnline), ...list.filter(a => !isOnline(a))];
  return ordered.map((a, i) => ({
    ...a,
    ...(/^نوبت[\u200c ]?دهی$/.test(String(a.title ?? '').trim()) ? { title: BOOKING_LABEL } : {}),
    // the hollow-button group of the button split (landingVariant `ctaStyle`): every button hollow
    outline: allOutline || i > 0,
  }));
};

/**
 * A doctor's `display_address` is «city,address» (often the city again): the first one, the city said once. On the
 * landing of that city (`hereCity`) the city is left out: the line is there to say which part of town (owner,
 * 2026-10-30).
 */
export const cardAddress = (raw: unknown, hereCity = ''): string => {
  const first = firstAddress(raw);
  const comma = first.indexOf(',');
  const city = comma < 0 ? '' : first.slice(0, comma).trim();
  let rest = comma < 0 ? first : first.slice(comma + 1).trim();
  if (city && !rest.startsWith(city)) rest = `${city}، ${rest}`;
  // the city as a word only: «تهرانپارس» is a part of Tehran, not Tehran (review 2026-10-30)
  if (hereCity && rest.startsWith(hereCity) && /^($|[\s،,])/.test(rest.slice(hereCity.length)))
    rest = rest.slice(hereCity.length).replace(/^[\s،,]+/, '');
  return rest;
};

/** One of `list` at random (`rnd` for tests). */
export const pickRandom = <T>(list: T[], rnd: () => number = Math.random): T | undefined =>
  list.length ? list[Math.min(list.length - 1, Math.floor(rnd() * list.length))] : undefined;

/** The card's badges without the ones the row's title already says. */
export const shownBadges = (badges: unknown, hide: string[] = []): Badge[] =>
  ((Array.isArray(badges) ? badges : []) as Badge[]).filter(b => !hide.some(h => String(b?.title ?? '').includes(h)));

/** `view` of a centre as the API writes it: 981, «3K», «1204K», «1.2M». */
export const viewsOf = (raw: unknown): number => {
  const m = String(raw ?? '')
    .trim()
    .match(/^([\d.]+)\s*([KkMm]?)$/);
  if (!m) return 0;
  return Number(m[1]) * (m[2] ? (m[2].toLowerCase() === 'k' ? 1e3 : 1e6) : 1);
};

/**
 * A hospital or clinic, not a doctor's own office (Mashhad 2026-10-29: three «مطب دکتر …» with a few thousand
 * visits opened the list above hospitals with a million) and not the platform's own service pages
 * («ویزیت آنلاین پذیرش24», «پشتیبانی پذیرش24» in Tehran).
 */
export const isHospitalOrClinic = (title: unknown): boolean => {
  const t = String(title ?? '').trim();
  return !!t && !/^مطب/.test(t) && !/پذیرش\s*(24|۲۴)/.test(t);
};

/** The most visited hospitals and clinics first. */
export const rankCenters = <T extends { title?: string; view?: unknown }>(centers: T[], size: number): T[] =>
  centers
    .filter(c => isHospitalOrClinic(c.title))
    .map((c, i) => ({ c, i, v: viewsOf(c.view) }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .slice(0, size)
    .map(x => x.c);

/** `display_address` joins a centre's addresses with «|» and often starts with one: the first real address. */
export const firstAddress = (raw: unknown): string =>
  String(raw ?? '')
    .split('|')
    .map(x => x.trim())
    .find(Boolean) ?? '';
