import { useEffect, useState } from 'react';

/**
 * Personal preview of the «who is this provider» badge (nurse vs doctor), owner 2026-11-17.
 *
 * Off for everyone. A viewer opts in for their own browser with `?role_badge_navid=1` on any page (kept in
 * localStorage + a cookie) and opts out with `?role_badge_navid=0`. Client only: false on the server and on the
 * first client render, so nobody else's HTML, cache or speed changes.
 */
export const ROLE_BADGE_PARAM = 'role_badge_navid';
const COOKIE_RE = new RegExp(`(?:^|;\\s*)${ROLE_BADGE_PARAM}=on`);

function write(on: boolean) {
  try {
    if (on) window.localStorage.setItem(ROLE_BADGE_PARAM, 'on');
    else window.localStorage.removeItem(ROLE_BADGE_PARAM);
  } catch {
    /* storage blocked: the cookie still carries it */
  }
  document.cookie = on ? `${ROLE_BADGE_PARAM}=on; path=/; max-age=2592000; samesite=lax` : `${ROLE_BADGE_PARAM}=; path=/; max-age=0`;
}

export function isRoleBadgePreviewOn(): boolean {
  if (typeof window === 'undefined') return false;
  const q = new URLSearchParams(window.location.search).get(ROLE_BADGE_PARAM);
  if (q === '1' || q === 'on') write(true);
  if (q === '0' || q === 'off') {
    write(false);
    return false;
  }
  try {
    if (window.localStorage.getItem(ROLE_BADGE_PARAM) === 'on') return true;
  } catch {
    /* ignore */
  }
  return COOKIE_RE.test(document.cookie);
}

export function useRoleBadgePreview() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(isRoleBadgePreviewOn()), []);
  return on;
}

export type NurseFieldKey = 'nursing' | 'operating_room' | 'anesthesia' | 'emergency';

/** A provider the Nursing Council registry confirmed (number + exact name). Nothing else ever gets a badge. */
export type VerifiedProviderRole = {
  role: 'nurse';
  fieldKey: NurseFieldKey;
  fieldLabel: string;
};

export const NURSE_NUMBER_LABEL = 'شماره نظام پرستاری';

/** Only a plain number can be a Nursing Council number; «م-…», «ف-…», «…ر» belong to other councils. */
export const isPlainCouncilNumber = (code?: string | null): boolean => /^[0-9۰-۹٠-٩]{3,10}$/.test(String(code ?? '').trim());

export const nurseCodeDisplay = (code: string): string => code.trim();

/** Line under the badge: the registry field, and that the person is a member of the Nursing Council. */
export const nurseRoleLine = (role: VerifiedProviderRole): string =>
  role.fieldKey === 'nursing' ? 'عضو سازمان نظام پرستاری' : `کارشناس ${role.fieldLabel} · عضو سازمان نظام پرستاری`;

/** Mohr's answer → a badge only when it is a full «verified nurse» with a field we know; anything else → null. */
export type ProfileRoleResponse = {
  data?: { verified?: boolean; role?: string | null; field_key?: string | null; field_label?: string | null };
};

const FIELD_KEYS: NurseFieldKey[] = ['nursing', 'operating_room', 'anesthesia', 'emergency'];

export const toVerifiedRole = (body: ProfileRoleResponse | null | undefined): VerifiedProviderRole | null => {
  const d = body?.data;
  if (!d || d.verified !== true || d.role !== 'nurse') return null;
  if (!FIELD_KEYS.includes(d.field_key as NurseFieldKey) || !d.field_label) return null;
  return { role: 'nurse', fieldKey: d.field_key as NurseFieldKey, fieldLabel: d.field_label };
};


/** Online-visit card line for a verified nurse: «… تماس با این پزشک …» → «… تماس با این پرستار …». Nothing else changes. */
export const toNurseWording = (text: string): string =>
  text && text.includes('با این پزشک') ? text.split('با این پزشک').join('با این پرستار') : text;

/**
 * Claimed profile = not bulk, by the profile page's own rule (assembleProfile `isBulk`): every center inactive (status 2)
 * or no service with working hours. Unknown centers → not claimed (no tick rather than a wrong one).
 */
export const isClaimedByCenters = (
  centers?: Array<{ status?: unknown; has_bookable_services?: unknown; services?: Array<{ hours_of_work?: unknown }> }> | null,
) => {
  if (!Array.isArray(centers) || centers.length === 0) return false;
  // booking's centers (drprofile doctor-centers) carry no services list, only `has_bookable_services`
  const hasHours = (c: { has_bookable_services?: unknown; services?: Array<{ hours_of_work?: unknown }> }) =>
    c?.has_bookable_services === true || (c?.services ?? []).some(s => !!s?.hours_of_work);
  const bulk = centers.every(c => c?.status === 2) || !centers.some(hasHours);
  return !bulk;
};
