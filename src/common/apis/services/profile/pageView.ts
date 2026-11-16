import { clinicClient, drProfileClient } from '@/common/apis/client';
import formData from '@/common/utils/formData';
import { browserVisitDeps, sendVisitBeacon, VisitType } from '@/modules/profile/utils/visitBeacon';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useMutation } from '@tanstack/react-query';
import { useMemo } from 'react';
import { setTerminal } from '../auth/setTerminal';

export interface Params {
  serverId: string;
  ownerId: string;
  type: string;
}

// Legacy path: clinic (p24vclinic) vicControl, writes MySQL directly.
export const pageView = async ({ ownerId, serverId, type }: Params) => {
  await setTerminal();
  return await clinicClient.post(
    `/api/vicControl`,
    formData({
      owner_id: ownerId,
      type: type,
      server_id: serverId,
      gateway: 'web',
    }),
  );
};

// GrowthBook boolean `profile.visits-beacon` (default off) moves a percentage of visitors to the
// buffered counter on profile-api. Same call signature for both, so the pages do not change.
export const VISITS_BEACON_FLAG = 'profile.visits-beacon';

export const usePageView = () => {
  const useBeacon = useFeatureIsOn(VISITS_BEACON_FLAG);
  const legacy = useMutation(pageView);
  const legacyMutate = legacy.mutate;

  const mutate = useMemo(
    () => (params: Params) => {
      if (useBeacon) {
        sendVisitBeacon(
          { ownerId: params.ownerId, serverId: params.serverId, type: params.type as VisitType },
          browserVisitDeps(String(drProfileClient.defaults.baseURL ?? 'https://drprofile.paziresh24.com')),
        );
        return;
      }
      legacyMutate(params);
    },
    [useBeacon, legacyMutate],
  );

  return { ...legacy, mutate };
};
