/**
 * When the lean home hands over to the full home (docs/performance.md §۳.۳۰). The full home is today's page; the lean
 * one only serves a plain patient/anonymous visit in a browser. Anything else switches to the full page in place
 * (`requestFullPage`: the full code loads first, then `_app` renders the same page the full way):
 *
 * - at boot (before idle, no session needed): a device marked as a doctor's (`data-doctor-device`, set before React
 *   from localStorage — mobile doctors were already sent to `/_/` by the inline redirect in `_document`), the new
 *   app shell, the app's web view, an installed PWA (app viewport, `/apphome` home tab);
 * - once the session is known (session island): exactly when today's home would draw something else than the patient
 *   body — the doctor view switcher (`useDoctorViewSwapActive` / `useIsNewDoctorLauncherLoading`), the doctor
 *   redirect loading (`useDoctorHomeRedirectLoading`), or any signed-in doctor identity.
 */
import { requestFullPage } from '@/common/components/layouts/leanPage';
import { useDoctorHomeRedirectLoading } from '@/common/hooks/useDoctorHomeRedirectLoading';
import { hasDoctorIdentity } from '@/common/utils/doctorIdentity';
import { useDoctorViewSwapActive } from '@/modules/doctorHome/hooks/useDoctorViewSwapActive';
import { useIsNewDoctorLauncherLoading } from '@/modules/doctorHome/hooks/useNewDoctorLauncher';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useEffect } from 'react';

export const HandOverWatcher = () => {
  const swapActive = useDoctorViewSwapActive();
  const doctorLauncherLoading = useIsNewDoctorLauncherLoading();
  const redirectLoading = useDoctorHomeRedirectLoading();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const user = useUserInfoStore(state => state.info);
  const doctor = isLogin && hasDoctorIdentity(user);
  useEffect(() => {
    if (swapActive || doctorLauncherLoading || redirectLoading || doctor) requestFullPage();
  }, [swapActive, doctorLauncherLoading, redirectLoading, doctor]);
  return null;
};
