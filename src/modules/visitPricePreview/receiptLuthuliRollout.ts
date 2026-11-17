/**
 * Which receipts show the redesign live: the same office rollout as the new payment («آزادسازی حق ویزیت»), decided in
 * Luthuli only (owner 2026-11-17: «لوتولی تصمیم میگیره … هرپزشکی رفت توی رول اوتشون قبض منم برایشون بیاره»).
 *
 * Luthuli keeps the rollout per office (`user_center_id`) and publishes it, without login, as `centers[].rollout` in
 * the doctor's public price list (the one the payment pages read: visitFeeV2/realPrice.ts). The receipt knows the
 * booking's center id; the doctor's full profile maps that center to its `user_center_id` and gives the owner/server
 * the price list is keyed by. Only an explicit `rollout: true` turns it on; a missing field, an unknown office or a
 * failed/slow request keeps today's receipt.
 */
import { useQuery } from '@tanstack/react-query';
import { getProfileData } from '@/common/apis/services/profile/getFullProfile';
import { VISIT_FEE_V2_BASES } from '@/modules/visitFeeV2/visitFeeV2';

const PRICE_LIST_TIMEOUT_MS = 5000;

/** The doctor's profile body (drprofile answers `{ data: {...} }`). */
const profileBody = (profile: any) => (profile && typeof profile === 'object' && profile.data && typeof profile.data === 'object' ? profile.data : undefined);
const listOf = (v: any): any[] => (Array.isArray(v) ? v : []);

/** The office (`user_center_id`) of the booking's center in the doctor's full profile; undefined when not there. */
export const receiptUserCenterId = (profile: any, centerId?: string | null): string | undefined => {
  if (centerId == null || centerId === '') return undefined;
  const center = listOf(profileBody(profile)?.centers).find((c: any) => c && String(c.id) === String(centerId));
  // the same office test as the payment pages (realPrice.ts visitFeeV2Decision): server 1, an office (center_type 1)
  if (!center || String(center.server_id ?? '1') !== '1') return undefined;
  if (center.center_type != null && String(center.center_type) !== '1') return undefined;
  const ucId = center.user_center_id;
  return typeof ucId === 'string' && ucId ? ucId : undefined;
};

/** `<owner>_<server>` the Luthuli price list is keyed by, from the doctor's full profile. */
export const receiptOwnerServer = (profile: any): string | undefined => {
  const body = profileBody(profile);
  const owner = body?.id;
  if (typeof owner !== 'string' || !owner) return undefined;
  return `${owner}_${body.server_id ?? 1}`;
};

/** true only when Luthuli says this office is in the rollout, explicitly. */
export const isOfficeInRollout = (priceList: any, userCenterId?: string): boolean =>
  !!userCenterId && listOf(priceList?.centers).some((c: any) => c?.user_center_id === userCenterId && c.rollout === true);

export const getRolloutPriceList = async (ownerServer: string) => {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), PRICE_LIST_TIMEOUT_MS) : undefined;
  try {
    const r = await fetch(`${VISIT_FEE_V2_BASES.luthuliPublic}/providers/p24-owner-server/${encodeURIComponent(ownerServer)}/price-list`, {
      signal: ctrl?.signal,
    });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
};

/** Whether this booking's office is in Luthuli's rollout (false until both answers are in, and on any failure). */
export const useReceiptLuthuliRollout = (doctorSlug: string | null | undefined, centerId: string | null | undefined, enabled: boolean) => {
  const profile = useQuery(['receiptRolloutProfile', doctorSlug], () => getProfileData({ slug: doctorSlug as string }), {
    enabled: enabled && !!doctorSlug && !!centerId,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const userCenterId = receiptUserCenterId(profile.data, centerId);
  const ownerServer = receiptOwnerServer(profile.data);
  const priceList = useQuery(['receiptRolloutPriceList', ownerServer], () => getRolloutPriceList(ownerServer as string), {
    enabled: enabled && !!ownerServer && !!userCenterId,
    staleTime: 60 * 1000, // as long as the CDN keeps it: switching an office off reaches an open tab too
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return enabled && isOfficeInRollout(priceList.data, userCenterId);
};
