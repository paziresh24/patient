import { searchClient } from '@/common/apis/client';

export type AreaOfParams = { city: string; gexp: string; lat: number; lon: number; timeout?: number };

/** DR-43: the indexable neighbourhood listing page that holds a point (search-service `area-of`), `{ area: null }` when none. */
export const areaOf = async ({ city, gexp, lat, lon, timeout }: AreaOfParams) => {
  const { data } = await searchClient.get('/seapi/v1/search/area-of', { params: { city, gexp, lat, lon }, timeout });
  return data;
};
