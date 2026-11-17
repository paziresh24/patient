import { drProfileClient } from '@/common/apis/client';
import { browserVisitDeps, sendVisitBeacon, VisitType } from '@/modules/profile/utils/visitBeacon';
import { useCallback } from 'react';

export interface Params {
  serverId: string;
  ownerId: string;
  type: string;
}

// Page views go only to profile-api (drprofile /api/visits, Redis-buffered counter).
// The legacy clinic vicControl path and the GrowthBook flag `profile.visits-beacon` are gone:
// no flag to wait for, so the call is safe on the first render.
export const usePageView = () => {
  const mutate = useCallback((params: Params) => {
    sendVisitBeacon(
      { ownerId: params.ownerId, serverId: params.serverId, type: params.type as VisitType },
      browserVisitDeps(String(drProfileClient.defaults.baseURL ?? 'https://drprofile.paziresh24.com')),
    );
  }, []);

  return { mutate };
};
