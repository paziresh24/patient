import { createBoundedCache } from '@/modules/profile/functions/boundedCache';
import { areaRouteOf } from './areaPages';

/**
 * DR-43: a 404 on /s/<city>/<specialty>/<area> gets the area dead-end page only when the specialty page of that city
 * answers. That check is one more backend search, and bots make many such 404s, so (review 2026-10-31):
 * - only for a real area route (group specialty: not `exp-`/`q-`, valid slugs) — areaRouteOf;
 * - once per city + specialty per pod (30 min; 5 min for «no»), whatever the area slug, shared while in flight.
 */
const cache = createBoundedCache<boolean>({ ttlMs: 30 * 60 * 1000, failTtlMs: 5 * 60 * 1000, maxEntries: 500 });

export const __clearAreaNotFoundCache = () => cache.clear();

export type ParentExists = (city: string, gexp: string) => Promise<boolean>;

export const areaNotFoundFor = async (params: unknown, parentExists: ParentExists): Promise<{ city: string; gexp: string } | null> => {
  const route = areaRouteOf(params);
  if (!route) return null;
  const exists = await cache
    .get(`${route.city}|${route.gexp}`, () => parentExists(route.city, route.gexp).then(ok => ok || null), 3500)
    .catch(() => null);
  return exists ? { city: route.city, gexp: route.gexp } : null;
};
