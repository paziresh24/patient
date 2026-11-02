import { digitsEnToFa } from '@persian-tools/persian-tools';

/**
 * Time left of a held slot in words, for the line above «ثبت نهایی نوبت»: «۱۷ دقیقه و ۵۲ ثانیه»,
 * «۱۷ دقیقه» (on the minute), «۵۲ ثانیه» (the last minute). Null once nothing is left.
 */
export const formatHoldLeft = (seconds: number): string | null => {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  if (total === 0) return null;
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  const parts = [minutes && `${minutes} دقیقه`, rest && `${rest} ثانیه`].filter(Boolean);
  return digitsEnToFa(parts.join(' و '));
};
