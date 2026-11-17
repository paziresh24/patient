import { clinicClient, drProfileClient } from '@/common/apis/client';
import formData from '@/common/utils/formData';
import { browserVisitDeps, sendVisitBeacon, VisitType } from '@/modules/profile/utils/visitBeacon';
import { useFeatureIsOn, useGrowthBook } from '@growthbook/growthbook-react';
import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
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

// The pages call mutate() on the first render (SSR data is already there), usually BEFORE the
// GrowthBook definitions are loaded: useFeatureIsOn() is then false and the visit would always take
// the legacy path. So the call waits until GrowthBook is ready; if it never becomes ready (blocked,
// slow, disabled) it falls back to the legacy path after GROWTHBOOK_WAIT_MS so no visit is lost.
export const GROWTHBOOK_WAIT_MS = 3000;

export const usePageView = () => {
  const growthbook = useGrowthBook();
  const useBeacon = useFeatureIsOn(VISITS_BEACON_FLAG);
  const legacy = useMutation(pageView);
  const legacyMutate = legacy.mutate;

  // No GrowthBook instance/disabled => nothing to wait for.
  const ready = !growthbook || growthbook.ready;

  const readyRef = useRef(ready);
  const beaconRef = useRef(useBeacon);
  readyRef.current = ready;
  beaconRef.current = useBeacon;
  const pendingRef = useRef<Params | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dispatch = useCallback(
    (params: Params, beacon: boolean) => {
      if (beacon) {
        sendVisitBeacon(
          { ownerId: params.ownerId, serverId: params.serverId, type: params.type as VisitType },
          browserVisitDeps(String(drProfileClient.defaults.baseURL ?? 'https://drprofile.paziresh24.com')),
        );
        return;
      }
      legacyMutate(params);
    },
    [legacyMutate],
  );

  const flush = useCallback(
    (beacon: boolean) => {
      const params = pendingRef.current;
      if (!params) return;
      pendingRef.current = null;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      dispatch(params, beacon);
    },
    [dispatch],
  );

  // GrowthBook became ready: decide with the real flag value.
  useEffect(() => {
    if (ready) flush(useBeacon);
  }, [ready, useBeacon, flush]);

  // Unmount before ready/timeout: do not drop the visit.
  useEffect(() => () => flush(beaconRef.current), [flush]);

  const mutate = useCallback(
    (params: Params) => {
      if (readyRef.current) {
        dispatch(params, beaconRef.current);
        return;
      }
      pendingRef.current = params;
      if (!timerRef.current) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          flush(readyRef.current ? beaconRef.current : false);
        }, GROWTHBOOK_WAIT_MS);
      }
    },
    [dispatch, flush],
  );

  return { ...legacy, mutate };
};
