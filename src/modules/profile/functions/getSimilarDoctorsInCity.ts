import { search as searchApi } from '@/common/apis/services/search/search';

/**
 * "Same specialty, same city" doctors for the profile page, fetched during SSR so the links are in
 * the server HTML (crawlable without JS).
 *
 * Cost bounds: one search call per (city, specialty) per CACHE_TTL_MS per pod, a hard timeout
 * (default 800 ms) and a silent skip on any failure — this must never block or break the profile page.
 * A call that times out keeps running in the background and fills the cache for the next request.
 */

const IGNORED_CENTER_ID = '5532'; // online-visit pseudo centre (city = ir)
const MAX_LINKS = 8;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 2000;
export const SIMILAR_DOCTORS_TIMEOUT_MS = 800;

export type SimilarDoctor = { name: string; url: string; expertise?: string };
export type SimilarDoctorsData = {
  cityName: string;
  groupName: string;
  listUrl: string;
  doctors: SimilarDoctor[];
};
type Target = { citySlug: string; cityName: string; groupSlug: string; groupName: string; selfSlug: string };
type Fetcher = (params: { route: string; query?: any; timeout?: number }) => Promise<any>;

const cache = new Map<string, { at: number; doctors: SimilarDoctor[] }>();
const inflight = new Map<string, Promise<SimilarDoctor[] | null>>();

export const __clearSimilarDoctorsCache = () => {
  cache.clear();
  inflight.clear();
};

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

export const pickSimilarDoctorsTarget = (props: any): Target | null => {
  const center = (props?.centers ?? []).find(
    (c: any) => c?.city_en_slug && c.city_en_slug !== 'ir' && String(c?.id) !== IGNORED_CENTER_ID,
  );
  const group = (props?.expertises?.group_expertises ?? []).find((g: any) => g?.en_slug || g?.slug);
  if (!center || !group) return null;
  return {
    citySlug: center.city_en_slug,
    cityName: center.city ?? center.city_name ?? '',
    groupSlug: group.en_slug ?? group.slug,
    groupName: group.name ?? '',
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

const fetchCityGroup = (key: string, route: string, fetcher: Fetcher, timeoutMs: number) => {
  const running = inflight.get(key);
  if (running) return running;
  const promise = fetcher({
    route,
    query: { ref: 'profile_similar_doctors' },
    // network timeout > race timeout so a slow call can still warm the cache for the next request
    timeout: Math.max(timeoutMs * 3, 2000),
  })
    .then(data => {
      // keep one extra so excluding the viewed doctor still leaves MAX_LINKS
      const doctors = mapSimilarDoctors(data, '', MAX_LINKS + 1);
      if (cache.size >= CACHE_MAX_ENTRIES) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(key, { at: Date.now(), doctors });
      return doctors;
    })
    .catch(() => null)
    .finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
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

    let doctors: SimilarDoctor[] | null = null;
    const cached = cache.get(route);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      doctors = cached.doctors;
    } else {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<null>(resolve => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      });
      doctors = await Promise.race([fetchCityGroup(route, route, fetcher, timeoutMs), timeout]);
      if (timer) clearTimeout(timer);
    }
    if (!doctors?.length) return null;

    const selfPath = target.selfSlug ? normalizeDrPath(`/dr/${target.selfSlug}/`) : '';
    const list = doctors.filter(d => d.url !== selfPath).slice(0, MAX_LINKS);
    if (!list.length) return null;
    return {
      cityName: target.cityName,
      groupName: target.groupName,
      listUrl: `/s/${route}/`,
      doctors: list,
    };
  } catch {
    return null;
  }
};
