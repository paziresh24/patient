import { drProfileClient } from '@/common/apis/client';
import { isPWA } from '@/common/utils/isPwa';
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
      {
        ownerId: params.ownerId,
        serverId: params.serverId,
        type: params.type as VisitType,
        // The Android app is a TWA: it cannot be told apart server-side (same Chrome user-agent),
        // so the page says so. Same rule as isPWA() used elsewhere (standalone / android-app:// referrer).
        gateway: isPWA() ? 'app' : 'web',
      },
      browserVisitDeps(String(drProfileClient.defaults.baseURL ?? 'https://drprofile.paziresh24.com')),
    );
  }, []);

  return { mutate };
};
