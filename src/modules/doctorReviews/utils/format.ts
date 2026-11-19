const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export const toFaDigits = (value: string | number) => String(value).replace(/\d/g, d => FA_DIGITS[Number(d)]);

export const faLocale = (value: number | string) => toFaDigits(Number(value).toLocaleString('en-US'));

export const roundWaitingToFiveMinutes = (minutes: unknown) => {
  const value = Number(minutes);
  return Number.isFinite(value) ? Math.ceil(value / 5) * 5 : null;
};

export const formatWaitingMinutes = (minutes: number | null) => {
  if (minutes == null || !Number.isFinite(minutes)) return '—';
  const total = Math.round(minutes);
  if (total < 60) return `${faLocale(total)} دقیقه`;
  const hours = Math.floor(total / 60);
  const rem = total % 60;
  return rem === 0 ? `${faLocale(hours)} ساعت` : `${faLocale(hours)} ساعت و ${faLocale(rem)} دقیقه`;
};

export const WAITING_TIME_LABELS: Record<number, string> = {
  0: 'کمتر از نیم ساعت',
  1: 'بین نیم تا یک ساعت',
  2: 'یک تا ۲ ساعت',
  3: 'بیشتر از ۲ ساعت',
};

export const formatDateTime = (value?: string, compact = false) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', {
    ...(compact ? { month: 'short' } : { year: 'numeric', month: 'long' }),
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};
