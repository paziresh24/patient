import { formatRelativeFeedbackTime, parseFeedbackCreatedAt } from '@/common/utils/formatRelativeFeedbackTime';
import { toFaDigits } from '@/modules/doctorReviews/utils/format';

export { toFaDigits };

const DAY_MONTH = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', day: 'numeric', month: 'long' });
const HOUR_MINUTE = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hour12: false });

/** «۲۸ آبان · ۱۰:۵۰» (Tehran time). Empty when the date is unknown. */
export const formatCardDate = (value?: string | number | null) => {
  const date = parseFeedbackCreatedAt(value);
  return date ? `${DAY_MONTH.format(date)} · ${HOUR_MINUTE.format(date)}` : '';
};

export const formatReplyAge = (value?: string | number | null) => formatRelativeFeedbackTime(value);

/** «۳۰ دقیقه» / «۱ ساعت و ۱۵ دقیقه» for the per-center average. */
export const formatMinutes = (minutes: number | null) => {
  if (minutes == null || !Number.isFinite(minutes)) return '—';
  const total = Math.round(minutes);
  if (total < 60) return `${toFaDigits(total)} دقیقه`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? `${toFaDigits(h)} ساعت` : `${toFaDigits(h)} ساعت و ${toFaDigits(m)} دقیقه`;
};

/** Average waits above this are drawn in the warning colour. */
export const WAIT_WARN_MINUTES = 30;
export const isLongWait = (minutes: number | null) => minutes != null && minutes > WAIT_WARN_MINUTES;
