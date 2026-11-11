/** Persian text normalisation shared by every smart-404 comparison (slug tokens, search-hit titles). */

const ARABIC_TO_PERSIAN: Record<string, string> = { ي: 'ی', ى: 'ی', ك: 'ک', ة: 'ه', ؤ: 'و', إ: 'ا', أ: 'ا', ٱ: 'ا' };
const DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** Lower-case latin, Persian letters and digits, ZWNJ and punctuation as spaces, single spaces. */
export const normalizeText = (value: string): string =>
  value
    .replace(/[يىكةؤإأٱ]/g, ch => ARABIC_TO_PERSIAN[ch] ?? ch)
    .replace(/[۰-۹]/g, ch => String(DIGITS.indexOf(ch)))
    .replace(/[٠-٩]/g, ch => String(ARABIC_DIGITS.indexOf(ch)))
    .replace(/\u200c|\u200d|\u200e|\u200f/g, ' ') // ZWNJ, ZWJ and direction marks are word gaps
    .replace(/\p{Mn}/gu, '') // harakat and other combining marks
    .toLowerCase()
    .replace(/[^a-z0-9؀-ۿ]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');

export const tokens = (value: string): string[] => {
  const text = normalizeText(value);
  return text ? text.split(' ') : [];
};

/** Classic edit distance, capped: stops early once `max` is exceeded (returns max + 1). */
export const editDistance = (a: string, b: string, max = 3): number => {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const value = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row.push(value);
      if (value < best) best = value;
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
};
