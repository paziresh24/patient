import { useEffect, useState } from 'react';

/**
 * Light part of the new search card: deciding which state a card is in, and the risman lookup for state 5.
 * ProductCard imports only this file for every visitor; the card itself (doctorCardV2.tsx) is a separate chunk that
 * only a browser with ?doctor_card_v2= on ever loads.
 */
export interface DoctorCardV2Action {
  title?: string;
  url?: string;
  top_title?: string;
  outline?: boolean;
}

export interface DoctorCardV2Center {
  id?: string;
  name?: string;
  city_name?: string;
  center_type?: number;
  /** مطبِ پزشک در این مرکز (فهرستِ قیمتِ لوتولی با همین کلید) */
  user_center_id?: string;
  server_id?: number | string;
}

/* ---------- کدام حالتِ طرح ---------- */

/** حالت‌های طرح: ۱ both · ۲ online_only · ۳ clinic · ۴ hospital · ۵ external · ۶ no_booking · ۷ expert_both · phone (نوبت‌دهیِ تلفنی، وقتی ریسمان پزشک را در سامانه‌ی دیگری نمی‌شناسد). */
export type DoctorCardV2Kind = 'both' | 'expert_both' | 'online_only' | 'clinic' | 'hospital' | 'phone' | 'external' | 'no_booking';

const ONLINE_TITLE = 'ویزیت آنلاین';
export const isOnline = (a?: DoctorCardV2Action) => a?.title === ONLINE_TITLE;
const isPhoneBooking = (a?: DoctorCardV2Action) => /تلفنی/.test(a?.title ?? '');
const isInPersonBooking = (a?: DoctorCardV2Action) => !!a && !isOnline(a) && /نوبت[\s‌]*دهی/.test(a.title ?? '') && !isPhoneBooking(a);
const isInfoOnly = (a?: DoctorCardV2Action) => /آدرس و اطلاعات بیشتر/.test(a?.title ?? '');
export const inPersonCenters = (centers?: DoctorCardV2Center[]) => (centers ?? []).filter(c => c && c.center_type !== 3 && c.id !== '5532');
const isHospitalOnly = (centers?: DoctorCardV2Center[]) => {
  const list = inPersonCenters(centers);
  return list.length > 0 && list.every(c => c.center_type === 2);
};

/**
 * PlasmicProductCard asks risman whether the doctor books on another platform exactly in this case: on a
 * paziresh24 host, the first button is outlined and has no text above it.
 */
export const mayBeExternal = (actions?: DoctorCardV2Action[] | null) =>
  Array.isArray(actions) && actions.length > 0 && !!actions[0]?.outline && !actions[0]?.top_title;

/**
 * The design state the card's own data asks for, or null when the data has a shape the design does not cover
 * (that card keeps the current design). External booking is decided later on the client (`external`).
 */
export const cardKind = (
  actions?: DoctorCardV2Action[] | null,
  centers?: DoctorCardV2Center[],
): Exclude<DoctorCardV2Kind, 'external'> | null => {
  if (!Array.isArray(actions) || !actions.length || actions.some(a => !a?.url)) return null;
  if (actions.length === 2) {
    if (!isOnline(actions[0]) || !isInPersonBooking(actions[1])) return null;
    return 'both';
  }
  if (actions.length !== 1) return null;
  const [a] = actions;
  if (isOnline(a)) return 'online_only';
  if (isInfoOnly(a)) return 'no_booking';
  if (isInPersonBooking(a)) return isHospitalOnly(centers) ? 'hospital' : 'clinic';
  if (isPhoneBooking(a)) return 'phone';
  return null;
};

/**
 * حالتِ ۷ (کارشناس، هر دو باکس توپر) از پیشوندِ نام: search نامِ نمایشی را «کارشناس …» یا «دکتر …» می‌سازد
 * (`avatarAltText` / `url.title`). `outline`ِ دکمه نشانه‌ی کارشناس نیست؛ در داده‌ی زنده برای پزشک‌ها هم false است.
 */
export const isExpertName = (altText?: string, urlTitle?: string, slug?: string) => {
  let bareSlug = String(slug ?? '');
  try {
    bareSlug = decodeURIComponent(bareSlug);
  } catch {
    // keep as is
  }
  // live data: an expert's slug is «کارشناس-…» while the search item's prefix (and so the alt text) can be empty
  return /^\s*کارشناس/.test(altText || urlTitle || '') || /^(\/dr\/)?کارشناس-/.test(bareSlug);
};

/* ---------- نوبتِ خارجی (ریسمان) ---------- */

export interface RismanDoctor {
  doctorId?: string;
  fullName?: string;
  destination?: { 'url'?: string; 'platform'?: string; 'btn-text'?: string; 'first-appointment'?: string };
}

const onPaziresh24 = () => typeof window !== 'undefined' && /paziresh24\.com|plasmic\.app/.test(window.location.hostname);

const OFF: { loading: boolean; data?: RismanDoctor } = { loading: false };
/** The longest a card waits for risman (the rollout's failsafe is 4s for the whole list). */
export const RISMAN_WAIT_MS = 2500;
const LOADING: { loading: boolean; data?: RismanDoctor } = { loading: true };

/**
 * Answers already read on this page load, per doctor: Back and the next search draw that doctor's card at once and in
 * the same shape as before (no box that loads again, no card that changes design between two views).
 */
const rismanSeen = new Map<string, RismanDoctor | undefined>();
/** tests only */
export const __resetRismanCache = () => rismanSeen.clear();

/**
 * Same request and same answer the current card uses (`rismanActionBtn` in PlasmicProductCard). `known`: the answers the
 * server read for a page it drew in a rollout arm (`null` = not external); such a card is never asked again, so the
 * server's HTML and the browser draw the same card.
 */
export const useRisman = (searchCardId: string | undefined, enabled: boolean, known?: Record<string, RismanDoctor | null>) => {
  const active = enabled && !!searchCardId;
  if (active && known && searchCardId && Object.prototype.hasOwnProperty.call(known, searchCardId) && typeof window !== 'undefined' && !rismanSeen.has(searchCardId)) {
    rismanSeen.set(searchCardId, known[searchCardId] ?? undefined);
  }
  const fromServer =
    active && known && searchCardId && Object.prototype.hasOwnProperty.call(known, searchCardId)
      ? { loading: false, data: known[searchCardId] ?? undefined, for: searchCardId }
      : null;
  // `for`: the card the state answers. A card turned on after its first render (the arm is known only after hydration)
  // reads «loading» until its own request runs, never a stale «not loading» for one frame.
  const seen = (id?: string) =>
    id && id === fromServer?.for ? fromServer : id && rismanSeen.has(id) ? { loading: false, data: rismanSeen.get(id), for: id } : null;
  const [state, setState] = useState<{ loading: boolean; data?: RismanDoctor; for?: string }>(
    () => seen(searchCardId) ?? { loading: active, for: active ? searchCardId : undefined },
  );
  useEffect(() => {
    // off (every card of every other user): nothing at all — no request, no state update, so no extra render
    if (!active) return;
    if (!onPaziresh24()) {
      setState(s => (s.for === searchCardId && !s.loading && !s.data ? s : { loading: false, for: searchCardId }));
      return;
    }
    const known = seen(searchCardId);
    if (known) {
      setState(s => (s.for === searchCardId && !s.loading ? s : known));
      return;
    }
    let alive = true;
    setState(s => (s.for === searchCardId && s.loading && !s.data ? s : { loading: true, for: searchCardId }));
    // a slow or hanging answer is «not external» after this wait (not kept: asked again next time), so a card never
    // waits for good
    const abort = typeof AbortController === 'undefined' ? null : new AbortController();
    const giveUp = setTimeout(() => {
      abort?.abort();
      if (alive) setState({ loading: false, for: searchCardId });
    }, RISMAN_WAIT_MS);
    fetch(`https://apigw.paziresh24.com/v1/risman/doctors/?doctor_id=${searchCardId}`, abort ? { signal: abort.signal } : undefined)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`risman ${r.status}`))))
      .then(body => {
        clearTimeout(giveUp);
        const data = body?.data?.doctorId ? (body.data as RismanDoctor) : undefined;
        if (searchCardId) rismanSeen.set(searchCardId, data); // only a real answer is kept; a failed request is asked again
        if (alive) setState({ loading: false, data, for: searchCardId });
      })
      .catch(() => alive && setState({ loading: false, for: searchCardId }));
    return () => {
      alive = false;
      clearTimeout(giveUp);
    };
  }, [searchCardId, active]);
  if (!active) return OFF;
  return state.for === searchCardId ? state : seen(searchCardId) ?? LOADING;
};
