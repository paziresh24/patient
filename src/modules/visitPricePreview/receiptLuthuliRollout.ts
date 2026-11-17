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
import { useEffect, useState } from 'react';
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

/** How long a receipt waits for the decision before it settles on today's design for this view (never switches later). */
export const RECEIPT_ROLLOUT_WAIT_MS = 2500;

/** `<owner>_<server>` from the booking itself (`doctor.id` is the owner id the price list is keyed by). */
export const bookOwnerServer = (turnData: any): string | undefined => {
  const owner = turnData?.doctor?.id;
  if (owner == null || owner === '') return undefined;
  return `${owner}_${turnData?.doctor?.server_id ?? 1}`;
};

export const anyOfficeInRollout = (priceList: any): boolean => listOf(priceList?.centers).some((c: any) => c?.rollout === true);

const QUERY = { retry: 0, refetchOnWindowFocus: false, refetchOnReconnect: false } as const;

/**
 * Whether this booking's office is in Luthuli's rollout, and whether that is still being decided.
 * 1) the doctor's price list, keyed by the booking's own owner/server — at once, no profile needed; a doctor with no
 *    office in the rollout (almost every doctor) is decided «off» by this one answer;
 * 2) only then the doctor's full profile (the booking's slug, else the canonical slug the page resolved) maps the
 *    booking's center to its office.
 * Still undecided after RECEIPT_ROLLOUT_WAIT_MS ⇒ «off» for this receipt, and it stays off: the page never shows one
 * design and then the other.
 */
export const useReceiptLuthuliRollout = (
  turnData: any,
  centerId: string | null | undefined,
  /** the page's canonical-slug resolution: the slug once done (null when none was found) */
  resolved: { done: boolean; slug: string | null | undefined },
  enabled: boolean,
  /** the booking this receipt shows: each booking is decided on its own, once */
  bookingKey?: string | null,
): { on: boolean; pending: boolean } => {
  const ownerServer = enabled && centerId ? bookOwnerServer(turnData) : undefined;
  const priceList = useQuery(['receiptRolloutPriceList', ownerServer], () => getRolloutPriceList(ownerServer as string), {
    ...QUERY,
    enabled: !!ownerServer,
    staleTime: 60 * 1000, // as long as the CDN keeps it: switching an office off reaches an open tab too
  });
  const needOffice = priceList.isSuccess && anyOfficeInRollout(priceList.data);
  const bookSlug: string | undefined = turnData?.doctor?.slug || undefined;
  const profileOpts = { ...QUERY, staleTime: 5 * 60 * 1000 };
  const first = useQuery(['receiptRolloutProfile', bookSlug], () => getProfileData({ slug: bookSlug as string }), {
    ...profileOpts,
    enabled: needOffice && !!bookSlug,
  });
  const firstDone = !bookSlug || first.isSuccess || first.isError;
  const firstOffice = receiptUserCenterId(first.data, centerId);
  const fallbackSlug = resolved.done && resolved.slug && resolved.slug !== bookSlug ? resolved.slug : undefined;
  const second = useQuery(['receiptRolloutProfile', fallbackSlug], () => getProfileData({ slug: fallbackSlug as string }), {
    ...profileOpts,
    enabled: needOffice && firstDone && !firstOffice && !!fallbackSlug,
  });
  const office = firstOffice ?? (fallbackSlug ? receiptUserCenterId(second.data, centerId) : undefined);

  let decided: boolean | undefined;
  if (!ownerServer || priceList.isError || (priceList.isSuccess && !needOffice)) decided = false;
  else if (office) decided = isOfficeInRollout(priceList.data, office);
  // the profile answered for this doctor and the center is not one of its offices: the canonical slug is the same doctor
  else if (needOffice && first.isSuccess && !!profileBody(first.data)) decided = false;
  else if (needOffice && firstDone && resolved.done && (!fallbackSlug || second.isSuccess || second.isError)) decided = false;

  // each booking is decided once: the first answer (or the wait running out ⇒ off) stays for this view, so the page
  // never goes from one design to the loader or to the other; a receipt opened in place of another starts over
  const key = `${bookingKey ?? ''}|${ownerServer ?? ''}|${centerId ?? ''}`;
  const [locked, setLocked] = useState<{ key: string; on: boolean } | null>(null);
  const lockedNow = locked && locked.key === key ? locked : null;
  useEffect(() => {
    if (!enabled || lockedNow || decided === undefined) return;
    setLocked({ key, on: decided });
  }, [enabled, key, decided, lockedNow]);
  const undecided = enabled && !lockedNow && decided === undefined;
  useEffect(() => {
    if (!undecided) return;
    const t = setTimeout(() => setLocked({ key, on: false }), RECEIPT_ROLLOUT_WAIT_MS);
    return () => clearTimeout(t);
  }, [undecided, key]);
  const on = lockedNow ? lockedNow.on : decided === true;
  return { on: enabled && on, pending: undecided };
};
