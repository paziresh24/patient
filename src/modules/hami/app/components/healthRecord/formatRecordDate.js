import { toPersianDigits } from "../../utils/persianDate";
import { JALALI_MONTHS, toJalali } from "../../utils/jalali";

/** تاریخ شمسی کامل: «۱۲ مهر ۱۴۰۵». مستقل از تقویم پیش‌فرض مرورگر. */
export function formatRecordDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const { jy, jm, jd } = toJalali(d);
  return toPersianDigits(`${jd} ${JALALI_MONTHS[jm - 1]} ${jy}`);
}

/** تاریخ کوتاه برای محور نمودار: «۱۲ مهر». */
export function formatShortDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const { jm, jd } = toJalali(d);
  return toPersianDigits(`${jd} ${JALALI_MONTHS[jm - 1]}`);
}

/** بازه‌ی مصرف یک دارو: «از ۱ مهر ۱۴۰۵، هنوز مصرف می‌کنم» یا «از ... تا ...». */
export function medicationPeriod(d) {
  if (!d?.start_date) return d?.active === false ? "دیگر مصرف نمی‌کنم" : "";
  const from = `از ${formatRecordDate(d.start_date)}`;
  return d.end_date ? `${from} تا ${formatRecordDate(d.end_date)}` : `${from}، هنوز مصرف می‌کنم`;
}

/** دارو هنوز مصرف می‌شود؟ */
export function isMedicationActive(d) {
  if (!d) return false;
  if (d.end_date) return new Date(d.end_date).getTime() > Date.now();
  return d.active !== false;
}
