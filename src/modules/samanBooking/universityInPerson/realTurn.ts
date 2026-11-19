import { getDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import { getFreeDays } from '@/common/apis/services/booking/getFreeDays';
import { getFreeTurns } from '@/common/apis/services/booking/getFreeTurns';
import type { RealTurn } from './rank';

/**
 * Does this doctor have a free turn at this center RIGHT NOW, on this site — read exactly as the booking page's
 * «انتخاب زمان دیگر» reads it: the service's free days (getFreeDays), then the free times of those days
 * (getFreeTurns), soonest first. Both are lists; neither holds a turn (getFreeTurn — the booking page's first call —
 * does, so it is never called for a suggestion).
 *
 * Why not Saman: on university servers it is stale both ways (2026-11-19: Dr. Jamshidian, center 362, bookable in
 * Saman, «زمان نوبت خالی وجود ندارد» on the booking page). Why not getFreeDays alone: it lists working days, some
 * already full («تکمیل ظرفیت»; Dr. Attaran: 30 آبان and 7 آذر full, first free time 14 آذر 08:40).
 * Why in the browser: the answer depends on the site — a university center's turns are given on the university's
 * own site and not on paziresh24.com (2026-11-19: Dr. Attaran, 13 days with a nobat.sums.ac.ir referer, none with
 * www.paziresh24.com). The browser sends its own referer, so the patient is shown what they can book here.
 */

export type RealTurnRequest = {
  slug: string;
  centerId: string;
  /** From the search hit's center (same value as DrProfile's centers API — 24 of 24 checked 2026-11-19). */
  userCenterId?: string;
};

type BookingParams = { center_id: string; user_center_id: string; service_id: string; server_id: string };

export type RealTurnApi = {
  services: (slug: string, centerId: string) => Promise<Array<{ can_booking?: boolean; service?: { id?: string; server_id?: number | string } }>>;
  /** Day timestamps (seconds) with a schedule. */
  days: (params: BookingParams) => Promise<number[]>;
  /** Free times of one day. */
  times: (params: BookingParams & { date: string }) => Promise<Array<{ from?: number | string }>>;
};

/** At most this many bookable services and working days are read per doctor (each is one booking request). */
export const REAL_TURN_LIMITS = { services: 2, days: 3 };

const CLINIC_SUCCESS = 1;

export const realTurnApi: RealTurnApi = {
  services: getDoctorCenterServices,
  days: async params => {
    const { data } = await getFreeDays({ ...params, return_type: 'calendar', return_free_turns: false });
    if (data?.status !== CLINIC_SUCCESS) throw new Error(`getFreeDays status ${data?.status}`);
    return Array.isArray(data?.calendar?.turns) ? data.calendar.turns.map(Number) : [];
  },
  times: async params => {
    const { data } = await getFreeTurns(params);
    // «تکمیل ظرفیت» (32) and the like: no free time that day — not an error
    return data?.status === CLINIC_SUCCESS && Array.isArray(data?.result) ? data.result : [];
  },
};

export const firstRealTurn = async (
  request: RealTurnRequest,
  nowSec: number,
  api: RealTurnApi = realTurnApi,
  limits = REAL_TURN_LIMITS,
): Promise<RealTurn> => {
  if (!request.userCenterId) return null;
  const services = (await api.services(request.slug, request.centerId))
    .filter(item => item?.can_booking && item?.service?.id)
    .slice(0, limits.services);
  let best: RealTurn = null;
  let failure: unknown = null;
  for (const item of services) {
    const params: BookingParams = {
      center_id: request.centerId,
      user_center_id: request.userCenterId,
      service_id: String(item.service!.id),
      server_id: String(item.service!.server_id ?? ''),
    };
    try {
      const days = (await api.days(params))
        .filter(day => Number.isFinite(day) && day + 86_400 > nowSec)
        .sort((a, b) => a - b)
        .slice(0, limits.days);
      for (const day of days) {
        const times = (await api.times({ ...params, date: String(day) }))
          .map(time => Number(time?.from))
          .filter(from => Number.isFinite(from) && from > nowSec);
        if (!times.length) continue;
        const from = Math.min(...times);
        if (!best || from < best.from) best = { from, serviceId: params.service_id };
        break;
      }
    } catch (error) {
      failure = error;
    }
  }
  // one service failing does not hide a turn found on another; all failing is an error, not «no turn»
  if (!best && failure) throw failure;
  return best;
};
