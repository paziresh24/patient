import { searchClient } from '@/common/apis/client';

export type AreaOfParams = { city: string; gexp: string; doctor: string; lat: number; lon: number; timeout?: number };

/**
 * DR-43: the indexable neighbourhood listing page that LISTS this doctor (search-service `area-of`: her own
 * search area_ids; the office pin only breaks a tie), `{ area: null }` when none.
 */
export const areaOf = async ({ city, gexp, doctor, lat, lon, timeout }: AreaOfParams) => {
  const { data } = await searchClient.get('/seapi/v1/search/area-of', { params: { city, gexp, doctor, lat, lon }, timeout });
  return data;
};
