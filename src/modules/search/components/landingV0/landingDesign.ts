import { useEffect, useState } from 'react';
import { useDoctorCardLiveFlag } from '../productCard/doctorCardV2/config';

/**
 * Which design of the new landing this browser draws: Mr. Ghane's (`v0`) or Mohammad's («our link»: `v0m`, or a browser that
 * opened `?doctor_card_live=`). The arm is decided once in `LandingV0Top` (landingVariant) and kept here for every part of the
 * page that changes with it (rows, tiles, the SEO box), so the whole page is one design. Nothing is stored in the browser:
 * the search result cards and the doctor-card experiment never see this (their own flags stay untouched).
 */
let ownArm = false;
const listeners = new Set<() => void>();

export const setLandingOwnArm = (on: boolean) => {
  if (ownArm === on) return;
  ownArm = on;
  listeners.forEach(listener => listener());
};

/** tests only */
export const __resetLandingOwnArm = () => {
  ownArm = false;
  listeners.clear();
};

export const useLandingOwnArm = (): boolean => {
  const [on, setOn] = useState(ownArm);
  useEffect(() => {
    const listener = () => setOn(ownArm);
    listeners.add(listener);
    listener();
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return on;
};

/** Mohammad's design: drawn into `v0m`, or our preview link (`?doctor_card_live=`, a tester, never counted in an arm). */
export const useLandingOwnDesign = (): boolean => {
  const link = !!useDoctorCardLiveFlag();
  const arm = useLandingOwnArm();
  return link || arm;
};
