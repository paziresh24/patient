import { search as searchApi } from '@/common/apis/services/search/search';
import { createBoundedCache } from './boundedCache';

/**
 * "Same specialty, same city" block on the doctor profile, built during SSR so its links are in the
 * server HTML (crawlable without JS).
 *
 * - Named doctors only when the profile allows recommending other doctors — the exact gate of the
 *   existing Recommend widget (aside.tsx). Otherwise no search call is made and only the listing link
 *   (/s/{city}/{specialty}/) is shown.
 * - Specialty = the doctor's MAIN expertise (first non-GP entry of expertises.expertises), listed at the
 *   expertise-level route /s/{city}/exp-{slug}/ (group_expertises order is not the main specialty:
 *   a neurosurgeon's first group is neurology, a dermatology resident's is GP). GPs go to
 *   /s/{city}/general-practitioner/. City = the doctor's first physical centre (not another office).
 * - Cost: per-pod cache per (city, specialty) — 10 min for results, 2 min for failures/empty —
 *   hard 400 ms wait, silent skip on failure; a timed-out call still fills the cache in the background.
 */

const IGNORED_CENTER_ID = '5532'; // online-visit pseudo centre (city = ir)
const MAX_LINKS = 8;
export const SIMILAR_DOCTORS_TIMEOUT_MS = 400;

export type SimilarDoctor = { name: string; url: string; expertise?: string };
export type SimilarDoctorsData = {
  cityName: string;
  /** Persian label of the listing, e.g. «متخصصان جراحی مغز و اعصاب در تهران» / «پزشکان عمومی تهران». */
  label: string;
  listUrl: string;
  doctors: SimilarDoctor[];
  /** DR-43: the doctor's neighbourhood listing page(s), only indexable ones (getDoctorAreaLinks). */
  areaLinks?: { label: string; url: string }[];
};
type Target = { route: string; cityName: string; label: string; selfSlug: string };
type Fetcher = (params: { route: string; query?: any; timeout?: number }) => Promise<any>;

const cache = createBoundedCache<SimilarDoctor[]>({
  ttlMs: 10 * 60 * 1000,
  failTtlMs: 2 * 60 * 1000,
  staleMs: 24 * 60 * 60 * 1000,
});

export const __clearSimilarDoctorsCache = () => cache.clear();

const safeDecode = (value: string) => {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
};

const normalizeDrPath = (url: string) => {
  const path = safeDecode(String(url).split(/[?#]/)[0]);
  return path.endsWith('/') ? path : `${path}/`;
};

/** Same condition as the Recommend widget in aside.tsx. */
export const canRecommendOtherDoctors = (props: any): boolean =>
  Boolean(
    props?.information?.should_recommend_other_doctors && props?.centers?.[0] && props?.expertises?.expertises?.[0],
  );

const GP_SLUGS = new Set(['medical', 'general-practitioner', 'general', 'gp']);

const expertiseSlug = (e: any): string => e?.slug ?? e?.expertise?.en_slug ?? e?.expertise_slug ?? e?.en_slug ?? '';
const expertiseName = (e: any): string =>
  String(e?.expertise_name ?? e?.expertise?.name ?? e?.name ?? '').trim();

export const pickSimilarDoctorsTarget = (props: any): Target | null => {
  const center = (props?.centers ?? []).find(
    (c: any) => c?.city_en_slug && c.city_en_slug !== 'ir' && String(c?.id) !== IGNORED_CENTER_ID,
  );
  if (!center) return null;
  const citySlug: string = center.city_en_slug;
  const cityName: string = center.city ?? '';
  const inCity = cityName ? ` در ${cityName}` : '';
  const selfSlug = props?.information?.slug ?? props?.slug ?? '';

  const expertises: any[] = props?.expertises?.expertises ?? [];
  const groups: any[] = props?.expertises?.group_expertises ?? [];

  const main = expertises.find(e => expertiseSlug(e) && !GP_SLUGS.has(expertiseSlug(e)) && expertiseName(e));
  if (main) {
    return {
      route: `${citySlug}/exp-${expertiseSlug(main)}`,
      cityName,
      label: `متخصصان ${expertiseName(main)}${inCity}`,
      selfSlug,
    };
  }

  const isGp =
    expertises.some(e => GP_SLUGS.has(expertiseSlug(e))) ||
    (!expertises.length && groups.some(g => GP_SLUGS.has(g?.en_slug || g?.slug)));
  if (isGp) {
    return {
      route: `${citySlug}/general-practitioner`,
      cityName,
      label: `پزشکان عمومی${cityName ? ` ${cityName}` : ''}`,
      selfSlug,
    };
  }

  const group = groups.find(g => (g?.en_slug || g?.slug) && g?.name);
  if (!group) return null;
  return {
    route: `${citySlug}/${group.en_slug || group.slug}`,
    cityName,
    label: `متخصصان ${group.name}${inCity}`,
    selfSlug,
  };
};

export const mapSimilarDoctors = (searchData: any, selfSlug: string, limit = MAX_LINKS): SimilarDoctor[] => {
  const selfPath = selfSlug ? normalizeDrPath(`/dr/${selfSlug}/`) : '';
  const seen = new Set<string>();
  const out: SimilarDoctor[] = [];
  for (const item of searchData?.search?.result ?? []) {
    if (out.length >= limit) break;
    if (item?.type !== 'doctor' || typeof item?.url !== 'string' || !item.url.startsWith('/dr/')) continue;
    const path = normalizeDrPath(item.url);
    if (path === selfPath || seen.has(path)) continue;
    const displayName = String(item.display_name ?? item.title ?? '').trim();
    if (!displayName) continue;
    seen.add(path);
    const expertise = String(item.display_expertise ?? '').split(',')[0].trim();
    out.push({
      name: [item.prefix, displayName].filter(Boolean).join(' '),
      url: path,
      ...(expertise && { expertise }),
    });
  }
  return out;
};

export const getSimilarDoctorsInCity = async (
  props: any,
  {
    fetcher = searchApi as Fetcher,
    timeoutMs = SIMILAR_DOCTORS_TIMEOUT_MS,
  }: { fetcher?: Fetcher; timeoutMs?: number } = {},
): Promise<SimilarDoctorsData | null> => {
  try {
    const target = pickSimilarDoctorsTarget(props);
    if (!target) return null;
    const { route } = target;
    const base = { cityName: target.cityName, label: target.label, listUrl: `/s/${route}/` };

    if (!canRecommendOtherDoctors(props)) return { ...base, doctors: [] };

    const doctors = await cache.get(
      route,
      async () => {
        const data = await fetcher({ route, query: { ref: 'profile_similar_doctors' }, timeout: 3000 });
        // keep one extra so excluding the viewed doctor still leaves MAX_LINKS
        return mapSimilarDoctors(data, '', MAX_LINKS + 1);
      },
      timeoutMs,
    );

    const selfPath = target.selfSlug ? normalizeDrPath(`/dr/${target.selfSlug}/`) : '';
    return { ...base, doctors: (doctors ?? []).filter(d => d.url !== selfPath).slice(0, MAX_LINKS) };
  } catch {
    return null;
  }
};
