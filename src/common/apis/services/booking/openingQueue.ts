import { apiGatewayClient } from '@/common/apis/client';
import { noteServerDate } from '@/modules/dabbeh/functions/serverClock';

/**
 * The opening queue of an in-person center (modules/booking/functions/openingQueue.ts). During the doctor's
 * opening the page never asks for a free turn: the patient enters the queue once, the queue service reads the
 * doctor's free turns ONCE when entry closes (getFreeTurns), gives them out in the order the entries arrived
 * and books each one for the patient locked at entry. The page only shows the result.
 *
 * What the page is never told: its place, how many turns there are, how many entered.
 */

export type OpeningQueueWindow = {
  /**
   * false: no queue for this center now, the page takes the normal path (getFreeTurn). It turns false at
   * result_at: turns the queue did not give out are booked the usual way from then on. After the result the
   * service keeps answering with the times of that opening (active false), so a patient who comes back within
   * the hour is asked for their ticket once and sees their answer (functions resultStillRecallable).
   */
  active: boolean;
  /** entry opens (ISO) */
  opens_at: string;
  /** entry closes (ISO); an entry after it is refused */
  closes_at: string;
  /** results are ready (ISO) */
  result_at: string;
  /** the doctor's next opening (ISO), when known */
  next_opening?: string | null;
  /**
   * true once the queue service itself texts every entry its result (booked or not). Until the service says so the
   * page asks the patient to keep it open; with it, the page says the result comes by SMS too.
   */
  result_sms?: boolean;
};

export type OpeningQueueBook = {
  book_id: string;
  center_id: string;
  /** the tracking code on the receipt (null when the clinic did not give it with the booking) */
  ref_id: string | null;
  /** unix seconds of the turn */
  from: number;
  /** the center asks for a payment first: the page leads to the factor instead of the receipt */
  requires_payment?: boolean;
  payment_url?: string | null;
};

export type OpeningQueueTicket = {
  ticket_id: string;
  /** booked / not_booked are final: a not_booked ticket never turns into a turn later (cancelled turns are not re-offered) */
  state: 'waiting' | 'booked' | 'not_booked';
  /** locked at entry: the turn can only be booked for this person */
  patient: { id: string; name: string };
  result_at: string;
  book?: OpeningQueueBook | null;
  /** not_booked: the doctor's next opening (ISO), when known */
  next_opening?: string | null;
  /**
   * not_booked: why. full: more requests than turns; ours: the service or the clinic failed, or the turns came late
   * (first in line next time); patient: the clinic refused this person for their own reason. Older services send none.
   */
  reason_kind?: 'full' | 'ours' | 'patient' | null;
  /** the answer to «how was it?» after the result: 1 bad, 2 so-so, 3 good; null until answered. Older services send none. */
  feedback?: 1 | 2 | 3 | null;
  /**
   * still waiting, only because the doctor's turns (or the center's server) have not come yet: the service keeps
   * trying for up to ten minutes and the page says so instead of a bare spinner. Older services send none.
   */
  awaiting_release?: boolean;
};

export type OpeningQueueParams = {
  center_id: string;
  service_id: string;
  user_center_id: string;
};

/** The queue's clock is the one the page counts by (same offset store as the dabbeh queue). */
const noteDate = (headers: Record<string, unknown> | undefined, sentAt: number) =>
  noteServerDate(typeof headers?.['date'] === 'string' ? (headers['date'] as string) : undefined, sentAt);

/**
 * The doctors whose opening goes through the queue (the service's own list, switched on and off on the server
 * side only). Same for every visitor: served from the edge cache, never per user.
 */
export const getOpeningQueueDoctors = async () => {
  const { data } = await apiGatewayClient.get<{ slugs: string[] }>('/booking/v2/opening-queue/doctors');
  return Array.isArray(data?.slugs) ? data.slugs.filter(item => typeof item === 'string') : [];
};

/** Same for every visitor of the center: served from the edge cache, never per user. */
export const getOpeningQueueWindow = async (params: OpeningQueueParams) => {
  const sentAt = Date.now();
  const { data, headers } = await apiGatewayClient.get<OpeningQueueWindow>('/booking/v2/opening-queue/window', { params });
  noteDate(headers as Record<string, unknown>, sentAt);
  return data;
};

/**
 * The signed-in account's ticket for this opening of the center, or null. The ticket is the service's, not the
 * browser's: the same answer after a reload, on another device, and for at least an hour after result_at.
 */
export const getMyOpeningQueueTicket = async (params: OpeningQueueParams) => {
  const sentAt = Date.now();
  const { data, headers } = await apiGatewayClient.get<{ ticket: OpeningQueueTicket | null }>('/booking/v2/opening-queue/tickets/mine', {
    params,
  });
  noteDate(headers as Record<string, unknown>, sentAt);
  return data?.ticket ?? null;
};

/**
 * Enters the queue. Idempotent on the service: the same account entering again gets the ticket it already has,
 * with its first arrival time. Refused (409 `closed`) once entry has closed. `patient` is the booking form the
 * site would send for this patient (functions/openingQueue.ts queueBookingForm): the service books the turn with
 * it and with this account's login, as the page does when «ثبت نوبت» is pressed.
 * The service: infrustructure/opening-queue.
 */
export const enterOpeningQueue = async (
  body: OpeningQueueParams & { server_id: string; patient_id: string; patient: Record<string, string | number>; terminal_id?: string },
) => {
  const { data } = await apiGatewayClient.post<OpeningQueueTicket>('/booking/v2/opening-queue/tickets', body);
  return data;
};

/** «تجربه‌تان چطور بود؟» after the result: one answer per ticket (the first one counts). */
export const sendOpeningQueueFeedback = async (
  ticketId: string,
  score: 1 | 2 | 3,
  extra: { text?: string; session?: { user: string; session: string } | null } = {},
) => {
  const { data } = await apiGatewayClient.post<{ feedback: number }>(
    `/booking/v2/opening-queue/tickets/${encodeURIComponent(ticketId)}/feedback`,
    { score, ...(extra.text ? { text: extra.text } : {}), ...(extra.session ? { session: extra.session } : {}) },
  );
  return data?.feedback ?? score;
};
