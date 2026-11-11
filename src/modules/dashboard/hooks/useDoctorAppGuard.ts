import { useIsDoctor } from '@/common/hooks/useIsDoctor';
import { useSecretarySession } from '@/modules/doctorPanel/secretary/useSecretarySession';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import { DoctorAppAccess, decideDoctorAppAccess } from './decideDoctorAppAccess';

export type { DoctorAppAccess } from './decideDoctorAppAccess';


/** Sends a logged-in patient away from a doctor-only page. Render nothing unless the result is `allow`. */
export const useDoctorAppGuard = (redirectTo: string, enabled = true): DoctorAppAccess => {
  const router = useRouter();
  const user = useUserInfoStore(state => state.info);
  const pending = useUserInfoStore(state => state.pending);
  const doctorProfilePending = useUserInfoStore(state => state.doctorProfilePending);
  const isDoctor = useIsDoctor();
  const needsSecretaryCheck = enabled && !pending && !!user?.id && !isDoctor && !doctorProfilePending;
  const { ready: secretaryReady, isSecretary } = useSecretarySession(needsSecretaryCheck);

  const access: DoctorAppAccess = !enabled
    ? 'allow'
    : decideDoctorAppAccess({ userId: user?.id, pending, doctorProfilePending, isDoctor, secretaryReady, isSecretary });

  useEffect(() => {
    if (access === 'deny') router.replace(redirectTo);
  }, [access, redirectTo, router]);

  return access;
};
