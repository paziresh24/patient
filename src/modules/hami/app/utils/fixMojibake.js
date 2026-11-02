/**
 * Attempts to fix UTF-8 text that was incorrectly decoded as Latin-1 (ISO-8859-1).
 * Common when Persian/Arabic filenames are sent with wrong charset.
 * Returns the original string if it doesn't appear to be mojibake.
 * @param {string} str
 * @returns {string}
 */
export function fixMojibake(str) {
  if (!str || typeof str !== "string") return str;
  if (str.length === 0) return str;

  try {
    const hasHighBytes = /[\x80-\xff]/.test(str);
    if (!hasHighBytes) return str;

    const bytes = new Uint8Array([...str].map((c) => c.charCodeAt(0) & 0xff));
    const decoded = new TextDecoder("utf-8").decode(bytes);

    if (decoded.includes("\uFFFD")) return str;

    const hasArabicOrPersian = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(decoded);
    if (hasArabicOrPersian) return decoded;

    if (decoded !== str && decoded.length > 0 && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(decoded)) {
      return decoded;
    }
  } catch (_) {}
  return str;
}
