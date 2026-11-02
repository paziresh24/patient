/**
 * The regular booking form booking a slot the queue holds (rollout profile only; loaded on demand by
 * src/modules/booking/views/index.tsx, so no other doctor's page carries it). The queue service takes its
 * held slot again every few minutes under a new request code, so the form books with the code it holds
 * right now, and tells the service `booked` the moment the clinic says yes — not only once «نوبت‌های من» is
 * opened (until then the seat would expire, get the «missed» SMS and go to the end of the line).
 */
import { queueApi } from './api';
import { readPendingBookings, savePendingBooking } from './pendingBooking';

/** The queue's record of the slot the form was opened for (remembered by rememberFormBooking). */
const recordOf = (requestCode: string) => readPendingBookings().find(record => record.requestCode === requestCode) ?? null;

/** The request code the queue holds for this slot now (the one given when it is not the queue's, or unknown). */
export const currentQueueRequestCode = async (requestCode: string) => {
  const record = recordOf(requestCode);
  if (!record) return requestCode;
  try {
    const seats = await queueApi.mySeats();
    const now = seats.find(seat => seat.offer?.id === record.offerId)?.offer?.request_code;
    if (!now) return requestCode;
    if (now !== requestCode) savePendingBooking({ ...record, requestCode: now });
    return now;
  } catch {
    return requestCode;
  }
};

/** Whether the form is booking a slot the queue holds (its «expired» answer then goes back to «نوبت‌های من»). */
export const isQueueSlot = (requestCode: string) => !!recordOf(requestCode);

/** The clinic booked it: the service hears `booked` now (kept as pending if that call fails; tried again later). */
export const reportFormBooking = async (requestCode: string, bookId?: string | number | null) => {
  const record = recordOf(requestCode);
  if (!record || bookId == null || bookId === '') return;
  savePendingBooking({ ...record, bookId: String(bookId) });
  await queueApi.booked(record.offerId, String(bookId)).catch(() => undefined);
};
