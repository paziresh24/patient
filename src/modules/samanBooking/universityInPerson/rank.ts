import { UNIVERSITY_OF_CENTER } from './universityCenters';

/**
 * In-person suggestion for a university doctor (owner 2026-11-18): universities complained that the profile
 * of their doctors sent patients to doctors outside the university, on their own site and on paziresh24.com.
 * For a doctor who works at a university center the suggestion is in-person only, inside that university:
 *
 *   1. same expertise,      same center
 *   2. very close expertise, same center
 *   3. same expertise,      another center of the same university
 *   4. very close expertise, another center of the same university
 *
 * and only doctors Saman confirms bookable now AT that university center (the search index's
 * `presence_freeturn` is the doctor's earliest turn anywhere — often his own office — so it cannot say that;
 * seen 2026-11-18: «سپهر کرباسی» first in the mui search, no turn at his university hospital). Nobody bookable
 * → nothing is shown. Pure functions here; the component does the fetching.
 */

export type UniversityTier = 1 | 2 | 3 | 4;

export type UniversityContext = {
  /** Partner key of the university (universities.domain), e.g. `mui`. */
  university: string;
  /** The doctor's own centers that belong to that university. */
  centerIds: string[];
  /** Every center of that university (for tiers 3–4). */
  universityCenterIds: string[];
};

export type UniversityCandidate = {
  hit: any;
  slug: string;
  tier: UniversityTier;
  /** University centers of this doctor where a bookable turn counts (own centers for tiers 1–2). */
  centerIds: string[];
};

const centersOfUniversity = (university: string) =>
  Object.keys(UNIVERSITY_OF_CENTER).filter(id => UNIVERSITY_OF_CENTER[id] === university);

/**
 * The university a doctor works for, from his in-person centers. On a partner site (`partnerKey`) that
 * university wins when the doctor has a center of it; the map stays the source of which centers count.
 * Null = not a university doctor: the regular suggestions apply.
 */
export const universityContext = (
  centers: Array<{ id?: string | number } | null | undefined> | null | undefined,
  partnerKey?: string | null,
): UniversityContext | null => {
  const own = (centers ?? []).map(center => String(center?.id ?? '')).filter(id => !!UNIVERSITY_OF_CENTER[id]);
  if (!own.length) return null;
  const universities = Array.from(new Set(own.map(id => UNIVERSITY_OF_CENTER[id])));
  const university = partnerKey && universities.includes(partnerKey) ? partnerKey : universities[0];
  return {
    university,
    centerIds: own.filter(id => UNIVERSITY_OF_CENTER[id] === university),
    universityCenterIds: centersOfUniversity(university),
  };
};

/** City slug of a center: profile centers carry `city_en_slug`, DrProfile's centers API `city.slug`. */
export const centerCitySlug = (center: any): string | undefined => center?.city_en_slug || center?.city?.slug || undefined;

/** The city of the doctor's first university center — the university-wide hospital search runs there. */
export const universityCity = (centers: any[] | null | undefined, context: UniversityContext | null) =>
  context ? centerCitySlug((centers ?? []).find(center => context.centerIds.includes(String(center?.id)))) : undefined;

/**
 * What the profile's no-booking card suggests (owner 2026-11-18). `local` = the per-profile same-city list
 * (config.ts, explicit owner requests, wins); `university` = in-person doctors of the doctor's university only —
 * no substitute popup, no partner popup, no online-visit banner; otherwise the regular online suggestions, but the
 * online-visit banner never on a partner (university/hospital) site.
 */
export const profileSuggestionMode = ({
  hasLocalConfig,
  university,
  partnerKey,
}: {
  hasLocalConfig: boolean;
  university: UniversityContext | null;
  partnerKey?: string | null;
}) => ({
  local: hasLocalConfig,
  university: !hasLocalConfig && !!university,
  substitutePopup: !hasLocalConfig && !university,
  onlineVisitBanner: !hasLocalConfig && !university && !partnerKey,
});

/** The aside «سایر سرویس دهندگان آنلاین … منتخب مراجعین» (online doctors from anywhere): never for a university doctor. */
export const showAsideOnlineRecommend = (shouldRecommend: unknown, centers: any[] | null | undefined, partnerKey?: string | null) =>
  !!shouldRecommend && !universityContext(centers, partnerKey);

/** The university of one center (the booking page knows the center being booked). */
export const universityContextOfCenter = (centerId: string | number | null | undefined, partnerKey?: string | null) =>
  universityContext([{ id: centerId ?? '' }], partnerKey);

// ---------------------------------------------------------------- expertise

const norm = (value: unknown) =>
  String(value ?? '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[‌‎‏]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Degrees of a physician who treats (not a technician/therapist); compared by name — ids differ per source. */
// «دکترای تخصصی» is a PhD (immunology, …), not a physician — it must not stand in for one (2026-11-18 live check).
const PHYSICIAN_DEGREES = ['متخصص', 'فوق تخصص', 'فلوشیپ', 'پزشک عمومی', 'دکترای حرفه ای', 'دکترای حرفه‌ای', 'جراح'];
/** Placeholder expertises/groups that say nothing about the field (a «نامشخص» entry tied glaucoma to immunology). */
const GENERIC = new Set(['نامشخص', 'سایر', 'پزشکی', 'کرونا ویروس']);
const PEDIATRIC = /اطفال|کودکان|نوزادان/;
const SURGICAL = /جراح/;

export type Expertise = { name: string; group?: string; degree?: string };

/**
 * One doctor's expertises as {name, primary group, degree}. Search hits carry
 * `expertises[].{expertise.name, expertise_groups[].name, degree.name}`; the profile carries
 * `expertises[].{expertise_name, degree_name}` + top-level `group_expertises`. Only the FIRST group counts:
 * every expertise also sits in catch-all groups («کرونا ویروس» joins ENT with internal medicine).
 */
export const expertisesOf = (source: any): Expertise[] => {
  const list: any[] = Array.isArray(source?.expertises) ? source.expertises : [];
  const specific = (value: unknown) => {
    const text = norm(value);
    return text && !GENERIC.has(text) ? text : undefined;
  };
  const fallbackGroup = specific(source?.group_expertises?.[0]?.name);
  return list
    .map(item => ({
      name: specific(item?.expertise?.name ?? item?.expertise_name ?? item?.name) ?? '',
      group: specific(item?.expertise_groups?.[0]?.name ?? item?.expertise_group_name) ?? fallbackGroup,
      degree: norm(item?.degree?.name ?? item?.degree_name) || undefined,
    }))
    .filter(item => !!item.name);
};

const isPhysician = (degree?: string) => !degree || PHYSICIAN_DEGREES.some(name => degree.startsWith(name));

const sameKind = (a: Expertise[], b: Expertise[]) => {
  const text = (list: Expertise[]) => list.map(item => item.name).join(' ');
  const physician = (list: Expertise[]) => list.some(item => isPhysician(item.degree));
  return (
    physician(a) === physician(b) &&
    PEDIATRIC.test(text(a)) === PEDIATRIC.test(text(b)) &&
    SURGICAL.test(text(a)) === SURGICAL.test(text(b))
  );
};

/** 'same' | 'close' | null — how the candidate's expertise relates to the doctor's own. */
export const expertiseRelation = (own: Expertise[], candidate: Expertise[]): 'same' | 'close' | null => {
  if (!own.length || !candidate.length) return null;
  const ownNames = new Set(own.map(item => item.name));
  if (candidate.some(item => ownNames.has(item.name)) && sameKind(own, candidate)) return 'same';
  // «Close» = the same field's generalist and its subspecialist: one side's expertise IS the shared group's name
  // (glaucoma fellow ↔ «چشم پزشکی»; pediatric GI ↔ «کودکان»). A group alone is too wide: «استخوان و مفاصل» holds
  // rheumatology and orthopedics, «گوارش و معده» liver-transplant surgery (2026-11-18 live check).
  if (!sameKind(own, candidate)) return null;
  const field = (text?: string) => (text ?? '').replace(/[،,]/g, ' ').replace(/\s+/g, ' ').trim();
  const close = own.some(mine =>
    candidate.some(
      theirs =>
        !!mine.group &&
        mine.group === theirs.group &&
        (field(mine.name) === field(mine.group) || field(theirs.name) === field(theirs.group)),
    ),
  );
  return close ? 'close' : null;
};

// ---------------------------------------------------------------- candidates

export const hitSlug = (hit: any) => {
  const raw = hit?.slug || hit?.url;
  const last = typeof raw === 'string' ? raw.split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '' : '';
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

/**
 * Hospitals list services as doctor records («درمانگاه جنرال چشم», «ام آر آی بیمارستان …», «سی تی اسکن») — not a
 * doctor to suggest on a doctor's page; on a service's own page another service of the same kind is the match.
 */
const SERVICE_TITLE = /(?:^|[\s،,.-])(?:درمانگاه|کلینیک|پلی\s*کلینیک|لیزر|نوبت|اتاق\s*عمل|تزریق|ویزیت|ام\s*آر\s*آی|سی\s*تی|اسکن|ماموگرافی|سونو\s*گرافی|رادیولوژی|تصویربرداری|آزمایشگاه|فیزیوتراپی)(?![؀-ۿ])/;
export const isServiceListing = (title: unknown) => {
  const name = norm(title).replace(/\([^)]*\)?/g, ' ').trim();
  return !name || SERVICE_TITLE.test(name);
};

const hitCenterIds = (hit: any): string[] => (hit?.centers ?? []).map((center: any) => String(center?.id ?? ''));

/**
 * The index's own turn time at one of `centerIds`, in seconds — a pre-filter only (none of 68 candidates
 * without one was bookable in Saman, 2026-11-18); Saman decides.
 */
export const indexedTurnAt = (hit: any, centerIds: string[], nowSec: number) => {
  const times: number[] = (hit?.freeturns_info ?? [])
    .filter((info: any) => centerIds.includes(String(info?.center_id)))
    .map((info: any) => Number(info?.freeturn ?? 0))
    .filter((time: number) => time > nowSec);
  return times.length ? Math.min(...times) : null;
};

/** «دکتر سپهر کرباسی» → «سپهر کرباسی»: one person may have two profiles (two slugs) — never suggest him to himself. */
const personName = (title: unknown) =>
  norm(title)
    .replace(/\([^)]*\)?/g, ' ')
    .replace(/^دکتر\s+/, '')
    .replace(/[آأإ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Tiered candidates from the search hits (same-center lists first, then university-wide lists), one per
 * doctor at its best tier, never the doctor himself, never a service listing, only doctors with an indexed
 * future turn at a university center that counts for their tier.
 */
export const universityCandidates = (
  hits: any[] | undefined,
  context: UniversityContext,
  ownExpertises: Expertise[],
  ownSlug: string,
  nowSec: number,
  /** The page's own display name: excludes his other profiles, and decides whether services may be suggested. */
  ownDisplayName?: string,
): UniversityCandidate[] => {
  const best = new Map<string, UniversityCandidate & { turn: number }>();
  const own = new Set(context.centerIds);
  const university = new Set(context.universityCenterIds);
  const ownSlugKey = norm(ownSlug);
  const ownPerson = personName(ownDisplayName);
  const ownIsService = !!ownDisplayName && isServiceListing(ownDisplayName);
  for (const hit of hits ?? []) {
    if (hit?.type && hit.type !== 'doctor') continue;
    const slug = hitSlug(hit);
    const title = hit?.title ?? hit?.display_name;
    if (!slug || norm(slug) === ownSlugKey || (ownPerson && personName(title) === ownPerson)) continue;
    if (isServiceListing(title) !== ownIsService) continue;
    const relation = expertiseRelation(ownExpertises, expertisesOf(hit));
    if (!relation) continue;
    const centers = hitCenterIds(hit);
    const sameCenter = centers.filter(id => own.has(id));
    const inUniversity = centers.filter(id => university.has(id));
    let tier: UniversityTier;
    let centerIds: string[];
    if (sameCenter.length) {
      tier = relation === 'same' ? 1 : 2;
      centerIds = sameCenter;
    } else if (inUniversity.length) {
      tier = relation === 'same' ? 3 : 4;
      centerIds = inUniversity;
    } else continue;
    const turn = indexedTurnAt(hit, centerIds, nowSec);
    if (turn === null) continue;
    const previous = best.get(slug);
    if (!previous || tier < previous.tier) best.set(slug, { hit, slug, tier, centerIds, turn });
  }
  // Within a tier, the earliest indexed turn first: only the first SAMAN_CHECKED are confirmed, and the index's
  // soonest turns are the likeliest to be bookable now (Isfahan: 40+ candidates per specialty, 2026-11-18).
  return Array.from(best.values())
    .sort((a, b) => a.tier - b.tier || a.turn - b.turn)
    .map(({ turn, ...candidate }) => candidate);
};

type Availability = { booking_available?: boolean; nearest_time_slot?: string | null } | null | undefined;
export type SamanStatus = { centers?: { id: string; availability_status?: Availability }[] } | null | undefined;

export type BookableSuggestion = UniversityCandidate & { centerId: string; slot: string | null };

/**
 * Keep candidates Saman confirms bookable now at one of their counted centers; within a tier the earliest
 * turn first. `statuses[i]` belongs to `candidates[i]`; undefined = not answered (skipped, never assumed).
 */
export const bookableSuggestions = (candidates: UniversityCandidate[], statuses: SamanStatus[], limit = 3): BookableSuggestion[] => {
  const out: BookableSuggestion[] = [];
  candidates.forEach((candidate, index) => {
    const centers = statuses[index]?.centers ?? [];
    const open = centers
      .filter(center => candidate.centerIds.includes(String(center?.id)) && center?.availability_status?.booking_available === true)
      .map(center => ({ centerId: String(center.id), slot: center.availability_status?.nearest_time_slot ?? null }))
      .sort((a, b) => slotMs(a.slot) - slotMs(b.slot));
    if (open.length) out.push({ ...candidate, ...open[0] });
  });
  return out.sort((a, b) => a.tier - b.tier || slotMs(a.slot) - slotMs(b.slot)).slice(0, limit);
};

const slotMs = (slot?: string | null) => {
  const ms = slot ? Date.parse(slot) : NaN;
  return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER;
};

/** Candidates confirmed with Saman per batch (tier, then earliest indexed turn), and at most this many batches. */
export const SAMAN_CHECKED = 8;
export const SAMAN_BATCHES = 3;
