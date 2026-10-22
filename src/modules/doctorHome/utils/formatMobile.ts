const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** «9224048766» / «09224048766» → «۰۹۲۲ ۴۰۴ ۸۷۶۶» (Persian digits, groups like Telegram's phone line). */
export const formatMobile = (value: string) => {
  const digits = value.replace(/\D/g, '');
  const local = digits.length === 10 && digits.startsWith('9') ? `0${digits}` : digits;
  const grouped = /^09\d{9}$/.test(local) ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : value;
  return grouped.replace(/\d/g, d => FA_DIGITS[Number(d)]);
};
