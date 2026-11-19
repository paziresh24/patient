import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useEffect, useState } from 'react';
import { getDoctorMedicalCode } from '@/common/apis/services/doctor/getDoctorMedicalCode';
import {
  isPlainCouncilNumber,
  toVerifiedRole,
  useRoleBadgePreview,
  type ProfileRoleResponse,
} from '@/modules/profile/utils/providerRolePreview';

/** Mohr's nursing service answers from its own copy of the Nursing Council registry (never the live site). */
export const PROVIDER_ROLE_URL = 'https://mohr.paziresh24.com/api/v1/nurses/profile-role';

export const fetchVerifiedProviderRole = async (code: string, firstName: string, lastName: string) => {
  const { data } = await axios.get<ProfileRoleResponse>(PROVIDER_ROLE_URL, {
    params: { membership_code: code.trim(), first_name: firstName, last_name: lastName },
    timeout: 4000,
  });
  return toVerifiedRole(data);
};

/** GrowthBook kill switch (owner rollout 2026-11-19): turning `profile::nurse-badge-off` ON hides the badge for everyone, no build. */
export const NURSE_BADGE_KILL_SWITCH = 'profile::nurse-badge-off';

/**
 * Asks Mohr once per profile whether the registry confirms this number + name as a nurse.
 * `rollout: true` (profile + booking, owner 2026-11-19: 100%) → every viewer, unless the kill switch is on;
 * otherwise only the personal preview (`?role_badge_navid=1`). Client only (after mount), so the server HTML is
 * unchanged. Any doubt or error → null → today's page.
 */
export const useVerifiedProviderRole = (params: {
  medicalCode?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  /** Booking page: no code in its data, so (preview only) the code is read from drprofile by slug. */
  slug?: string | null;
  /** Profile and booking: on for everyone (kill switch aside). The search card never passes it. */
  rollout?: boolean;
}) => {
  const previewOn = useRoleBadgePreview();
  const killed = useFeatureIsOn(NURSE_BADGE_KILL_SWITCH);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const preview = params.rollout ? mounted && !killed : previewOn;
  const firstName = String(params.firstName ?? '').trim();
  const lastName = String(params.lastName ?? '').trim();
  const givenCode = String(params.medicalCode ?? '').trim();
  const slug = String(params.slug ?? '').trim();
  const { data: slugCode } = useQuery(['provider-role-code', slug], () => getDoctorMedicalCode(slug).then(r => r.medical_code), {
    enabled: preview && !givenCode && !!slug,
    staleTime: 24 * 60 * 60 * 1000,
    retry: 0,
    refetchOnWindowFocus: false,
  });
  const code = givenCode || String(slugCode ?? '').trim();
  const enabled = preview && isPlainCouncilNumber(code) && !!firstName && !!lastName;
  const { data } = useQuery(['provider-role', code, firstName, lastName], () => fetchVerifiedProviderRole(code, firstName, lastName), {
    enabled,
    staleTime: 24 * 60 * 60 * 1000,
    retry: 0,
    refetchOnWindowFocus: false,
  });
  const role = enabled ? data ?? null : null;
  /** The council number, only once the registry confirmed this person (booking shows it under the name). */
  return { preview, role, code: role ? code : null };
};
