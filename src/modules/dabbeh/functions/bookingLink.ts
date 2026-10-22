import type { DabbehMembership } from '../types';

/**
 * «تأیید و دریافت نوبت» → the site's own booking factor (booking stays free and the receipt is the regular
 * one). With a slot held by the queue service (`centerId` + `serviceId` + `requestCode`) it opens straight on
 * «انتخاب بیمار» for that slot; otherwise on the doctor's center.
 */
export const bookingLink = (seat: DabbehMembership) => {
  const offer = seat.offer;
  const centerId = offer?.centerId ?? seat.doctor.centerId;
  const query = new URLSearchParams();
  if (centerId) query.set('centerId', centerId);
  if (centerId && offer?.serviceId) query.set('serviceId', offer.serviceId);
  if (centerId && offer?.serviceId && offer?.requestCode) query.set('timeId', offer.requestCode);
  const qs = query.toString();
  return `/booking/${seat.doctor.slug}/${qs ? `?${qs}` : ''}`;
};
