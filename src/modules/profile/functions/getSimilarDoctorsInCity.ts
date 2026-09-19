import { search as searchApi } from '@/common/apis/services/search/search';
import { createBoundedCache } from './boundedCache';

/**
 * "Same specialty, same city" block on the doctor profile, built during SSR so its links are in the
 * server HTML (crawlable without JS).
 *
 * - Named doctors only when the profile allows recommending other doctors — the exact gate of the
 *   existing Recommend widget (aside.tsx). Otherwise no search call is made and only the listing link
 *   (/s/{city}/{specialty}/) is shown.
 * - City/specialty slugs come from the profile's own similarLinks (/s/ir/{group}/, /s/{city}/doctor/),
 *   which are the URLs search already serves; group_expertises / centers are the fallback.
 * - Cost: per-pod cache per (city, specialty) — 10 min for results, 2 min for failures/empty —
 *   hard 400 ms wait, silent skip on failure; a timed-out call still fills the cache in the background.
 */

const IGNORED_CENTER_ID = '5532'; // online-visit pseudo centre (city = ir)
const MAX_LINKS = 8;
export const SIMILAR_DOCTORS_TIMEOUT_MS = 400;

export type SimilarDoctor = { name: string; url: string; expertise?: string };
export type SimilarDoctorsData = {
  cityName: string;
  groupName: string;
  listUrl: string;
  doctors: SimilarDoctor[];
};
type Target = { citySlug: string; cityName: string; groupSlug: string; groupName: string; selfSlug: string };
type Fetcher = (params: { route: string; query?: any; timeout?: number }) => Promise<any>;

const cache = createBoundedCache<SimilarDoctor[]>({ ttlMs: 10 * 60 * 1000, failTtlMs: 2 * 60 * 1000 });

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

const linkPaths = (similarLinks: any): string[] =>
  (Array.isArray(similarLinks) ? similarLinks : [])
    .map((item: any) => (typeof item?.link === 'string' ? item.link : ''))
    .map((link: string) => link.replace(/^https?:\/\/[^/]+/, ''))
    .filter(Boolean);

export const pickSimilarDoctorsTarget = (props: any): Target | null => {
  const paths = linkPaths(props?.similarLinks);
  const groups: any[] = props?.expertises?.group_expertises ?? [];
  const centers: any[] = (props?.centers ?? []).filter(
    (c: any) => c?.city_en_slug && c.city_en_slug !== 'ir' && String(c?.id) !== IGNORED_CENTER_ID,
  );

  const groupFromLinks = paths.map(p => p.match(/^\/s\/ir\/([^/]+)\/?$/)?.[1]).find(Boolean);
  const cityFromLinks = paths
    .map(p => p.match(/^\/s\/([^/]+)\/doctor\/?$/)?.[1])
    .find(slug => slug && slug !== 'ir');

  const groupSlug = groupFromLinks ?? groups.map(g => g?.en_slug || g?.slug).find(Boolean);
  const citySlug = cityFromLinks ?? centers[0]?.city_en_slug;
  if (!groupSlug || !citySlug) return null;

  const group = groups.find(g => (g?.en_slug || g?.slug) === groupSlug) ?? groups[0];
  const center = centers.find(c => c.city_en_slug === citySlug);
  return {
    citySlug,
    cityName: center?.city ?? '',
    groupSlug,
    groupName: group?.name ?? '',
    selfSlug: props?.information?.slug ?? props?.slug ?? '',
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
    const route = `${target.citySlug}/${target.groupSlug}`;
    const base = { cityName: target.cityName, groupName: target.groupName, listUrl: `/s/${route}/` };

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
