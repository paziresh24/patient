import { UNIVERSITY_OF_CENTER } from './universityCenters';

/**
 * In-person suggestion for a university doctor (owner 2026-11-18): universities complained that the profile
 * of their doctors sent patients to doctors outside the university, on their own site and on paziresh24.com.
 * For a doctor who works at a university center the suggestion is in-person only, inside that university.
 *
 * Order (owner 2026-11-19: «بعد مکانی … اگر در خود اصفهان جایگزین بود اول اون بیاد و بعد پزشکان سایر شهرهای نزدیک
 * به ترتیب مسافت»):
 *
 *   1. the doctor's own center (same expertise, then very close expertise)
 *   2. other centers of the university in the same city
 *   3. centers of the university in other cities, nearest first
 *   (same expertise before very close within 2 and 3, then the earliest indexed turn)
 *
 * and only doctors with a REAL free turn at that university center, read the way the booking page reads it
 * (realTurn.ts: free days, then that day's free times — never getFreeTurn, which holds a turn). Saman only picks
 * whom to check: on university servers it is stale both ways (2026-11-19: «سروش جمشیدیان» bookable in Saman, no
 * turn on the booking page). Nobody with a real turn → nothing is shown. Pure functions here; the component fetches.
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
  /** 1 same expertise + own center, 2 close + own center, 3 same + another university center, 4 close + another. */
  tier: UniversityTier;
  /** University centers of this doctor where a turn counts (own centers for tiers 1–2), nearest first. */
  centerIds: string[];
  /** Another center in the doctor's own city (tiers 3–4); own center counts as the same city. */
  sameCity: boolean;
  /** Kilometres from the doctor's own university center to the nearest counted center; null = no location. */
  distanceKm: number | null;
  /**
   * Where it sorts: 0 own center, 1 own city, then 2 + the km of its city (the nearest center of that city), so one
   * city's doctors stay together and cities come nearest first.
   */
  placeRank: number;
  /** The same three facts per counted center (same order as `centerIds`): the center finally shown may be another. */
  places: CenterFacts[];
};

export type CenterFacts = { id: string; sameCity: boolean; distanceKm: number | null; placeRank: number; city?: string };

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
 * The profile card's link when nobody has a free turn: the page of the doctor's own university center (the
 * hospital's own doctors — inside the university). Undefined without a center slug.
 */
export const universityEmptyLink = (centers: any[] | null | undefined, context: UniversityContext | null) => {
  const center = context ? (centers ?? []).find(item => context.centerIds.includes(String(item?.id)) && item?.slug) : undefined;
  if (!center) return undefined;
  const slug = String(center.slug).replace(/^\/+|\/+$/g, '').replace(/^center\//, '');
  return { title: `همهٔ پزشکان ${String(center.name ?? '').trim() || 'این مرکز'}`, href: `/center/${encodeURIComponent(slug)}/` };
};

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

// ---------------------------------------------------------------- place

export type GeoPoint = { lat: number; lon: number };
type CenterPlace = { point: GeoPoint | null; city?: string };

export const haversineKm = (a: GeoPoint, b: GeoPoint) => {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

/** Search hits' centers carry `map {lat, lon}`, profile centers `location`; 0,0 and 1,1 are placeholders. */
const pointOf = (center: any): GeoPoint | null => {
  const raw = center?.map ?? center?.location;
  const lat = Number(raw?.lat);
  const lon = Number(raw?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (Math.abs(lat) < 1 && Math.abs(lon) < 1) || (lat === 1 && lon === 1)) return null;
  return { lat, lon };
};
const cityOf = (center: any) => norm(center?.city_name ?? center?.city?.name ?? (typeof center?.city === 'string' ? center.city : '')) || undefined;

/** Where every center seen in the search hits is (the doctor's own center is in the hits of his own center's list). */
const placesOf = (hits: any[] | undefined, extra: any[] = []) => {
  const places = new Map<string, CenterPlace>();
  for (const center of [...extra, ...(hits ?? []).flatMap(hit => hit?.centers ?? [])]) {
    const id = String(center?.id ?? '');
    if (!id) continue;
    const known = places.get(id);
    const point = pointOf(center);
    const city = cityOf(center);
    if (!known) places.set(id, { point, city });
    else places.set(id, { point: known.point ?? point, city: known.city ?? city });
  }
  return places;
};

/** Same city: the same city name, or — when a name is missing — closer than this. */
const SAME_CITY_KM = 15;

// ---------------------------------------------------------------- candidates

/**
 * University candidates from the search hits, one per doctor at its best tier, never the doctor himself, never a
 * service listing, only doctors with an indexed future turn at a university center that counts for their tier;
 * ordered own center → same city → other cities nearest first (expertise, then indexed turn, inside each).
 * `ownCenters`: the page's own centers (profile/booking shape) — a location when the hits lack one.
 */
export const universityCandidates = (
  hits: any[] | undefined,
  context: UniversityContext,
  ownExpertises: Expertise[],
  ownSlug: string,
  nowSec: number,
  /** The page's own display name: excludes his other profiles, and decides whether services may be suggested. */
  ownDisplayName?: string,
  ownCenters: any[] = [],
): UniversityCandidate[] => {
  const best = new Map<string, UniversityCandidate & { turn: number }>();
  const own = new Set(context.centerIds);
  const university = new Set(context.universityCenterIds);
  const ownSlugKey = norm(ownSlug);
  const ownPerson = personName(ownDisplayName);
  const ownIsService = !!ownDisplayName && isServiceListing(ownDisplayName);
  const places = placesOf(hits, ownCenters.filter(center => own.has(String(center?.id))));
  const origins = context.centerIds.map(id => places.get(id)).filter(Boolean) as CenterPlace[];
  const originPoint = origins.find(place => place.point)?.point ?? null;
  const originCities = new Set(origins.map(place => place.city).filter(Boolean));
  const distance = (id: string) => {
    const point = places.get(id)?.point;
    return point && originPoint ? haversineKm(originPoint, point) : null;
  };
  const inOwnCity = (id: string) => {
    const city = places.get(id)?.city;
    if (city && originCities.size) return originCities.has(city);
    const km = distance(id);
    return km !== null && km <= SAME_CITY_KM;
  };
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
    let counted: string[];
    if (sameCenter.length) {
      tier = relation === 'same' ? 1 : 2;
      counted = sameCenter;
    } else if (inUniversity.length) {
      tier = relation === 'same' ? 3 : 4;
      counted = inUniversity;
    } else continue;
    // only centers with an indexed future turn count; the nearest of them first
    const withTurn = counted.filter(id => indexedTurnAt(hit, [id], nowSec) !== null);
    const turn = indexedTurnAt(hit, withTurn, nowSec);
    if (turn === null) continue;
    const facts: CenterFacts[] = withTurn
      .map(id => ({
        id,
        sameCity: tier <= 2 || inOwnCity(id),
        distanceKm: tier <= 2 ? 0 : distance(id),
        placeRank: 0,
        city: places.get(id)?.city,
      }))
      .sort((a, b) => Number(b.sameCity) - Number(a.sameCity) || (a.distanceKm ?? Number.MAX_VALUE) - (b.distanceKm ?? Number.MAX_VALUE));
    const candidate = {
      hit,
      slug,
      tier,
      centerIds: facts.map(item => item.id),
      sameCity: facts[0].sameCity,
      distanceKm: facts[0].distanceKm,
      placeRank: 0,
      places: facts,
      turn,
    };
    const previous = best.get(slug);
    if (!previous || tier < previous.tier) best.set(slug, candidate);
  }
  const all = Array.from(best.values());
  // a city's distance = its nearest counted center (two hospitals of one city are one stop for the patient)
  const cityKm = new Map<string, number>();
  for (const fact of all.flatMap(candidate => candidate.places))
    if (fact.city && fact.distanceKm !== null) cityKm.set(fact.city, Math.min(cityKm.get(fact.city) ?? Infinity, fact.distanceKm));
  for (const candidate of all) {
    for (const fact of candidate.places)
      fact.placeRank =
        candidate.tier <= 2 ? 0 : fact.sameCity ? 1 : 2 + ((fact.city ? cityKm.get(fact.city) : undefined) ?? fact.distanceKm ?? 100_000);
    candidate.placeRank = candidate.places[0].placeRank;
  }
  return all
    .sort((a, b) => a.placeRank - b.placeRank || expertiseRank(a) - expertiseRank(b) || a.turn - b.turn)
    .map(({ turn, ...candidate }) => candidate);
};

const expertiseRank = (candidate: Pick<UniversityCandidate, 'tier'>) => (candidate.tier === 1 || candidate.tier === 3 ? 0 : 1);

type Availability = { booking_available?: boolean; nearest_time_slot?: string | null } | null | undefined;
export type SamanStatus = { centers?: { id: string; availability_status?: Availability }[] } | null | undefined;

export type SamanOpenCandidate = UniversityCandidate & { centerId: string };

/**
 * Who is worth a real-turn check: candidates Saman calls bookable at one of their counted centers (the nearest such
 * center), in candidate order; the place facts are that center's. `statuses[i]` belongs to `candidates[i]`;
 * undefined = not answered (skipped).
 */
export const samanOpenCandidates = (candidates: UniversityCandidate[], statuses: SamanStatus[]): SamanOpenCandidate[] =>
  candidates.flatMap((candidate, index) => {
    const open = new Set(
      (statuses[index]?.centers ?? [])
        .filter(center => center?.availability_status?.booking_available === true)
        .map(center => String(center.id)),
    );
    const fact = candidate.places.find(item => open.has(item.id));
    return fact
      ? [{ ...candidate, centerId: fact.id, sameCity: fact.sameCity, distanceKm: fact.distanceKm, placeRank: fact.placeRank }]
      : [];
  });

export type RealTurn = { from: number; serviceId: string } | null;
export type UniversitySuggestion = SamanOpenCandidate & { slot: number; serviceId: string };

/**
 * The suggestions: checked candidates with a real free turn — place first, then expertise, then the sooner real
 * turn — at most `limit`. `turns[i]` belongs to `checked[i]`; undefined = not answered yet or failed (never assumed).
 */
export const realTurnSuggestions = (checked: SamanOpenCandidate[], turns: (RealTurn | undefined)[], limit = 3): UniversitySuggestion[] =>
  checked
    .flatMap((candidate, index) => {
      const turn = turns[index];
      return turn ? [{ ...candidate, slot: turn.from, serviceId: turn.serviceId }] : [];
    })
    // same place and expertise: the sooner real turn first
    .sort((a, b) => a.placeRank - b.placeRank || expertiseRank(a) - expertiseRank(b) || a.slot - b.slot)
    .slice(0, limit);

/** Candidates whose Saman status is read per batch, and at most this many batches. */
export const SAMAN_CHECKED = 8;
export const SAMAN_BATCHES = 3;
/** Saman-open candidates whose real turn is read per view (each read is 2–4 booking requests). */
export const REAL_TURN_CHECKED = 5;
