/**
 * Marks the identifying bits of a message's HTML so the chat can blur only those when the page
 * leaves the screen (see usePrivacyBlur): long numbers (national code, phone, tracking code, card),
 * e-mail addresses and the people's own names. The rest of the message stays readable.
 */

const DIGIT = "[0-9\\u06F0-\\u06F9\\u0660-\\u0669]";
// five or more digits, allowing one space / dash between groups: «۰۹۱۲ ۱۲۳ ۴۵۶۷», «1234-5678»
const LONG_NUMBER = `${DIGIT}(?:[ \\u00A0\\-–]?${DIGIT}){4,}`;
const EMAIL = "[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)+";

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** the words of the given names worth hiding (3+ letters; «دکتر», «آقای» and the like are skipped) */
const SKIP_WORDS = new Set(["دکتر", "آقای", "خانم", "سید", "سیده", "پزشک", "بیمار", "کاربر", "پذیرش۲۴"]);
export function sensitiveNameWords(names) {
  const words = new Set();
  for (const name of names || []) {
    if (!name || typeof name !== "string") continue;
    for (const w of name.trim().split(/[\s‌]+/)) {
      const word = w.replace(/[^\p{L}\p{M}]/gu, "");
      if (word.length >= 3 && !SKIP_WORDS.has(word)) words.add(word);
    }
  }
  return [...words].sort((a, b) => b.length - a.length);
}

const cache = new Map();
const DRM_NUMBER = new RegExp(`^${LONG_NUMBER}$`, "u");
// trial: a national code right after «کد ملی», other long numbers (tracking code, phone) and the
// person's name words are drawn by a DRM video
// (hooks/useDrmTextSpans)
const NATIONAL_CODE = `(کد\\s*ملی\\s*[:：]?\\s*)(${DIGIT}{10})(?!${DIGIT})`;

function buildPattern(nameWords) {
  const key = nameWords.join("|");
  if (cache.has(key)) return cache.get(key);
  const parts = [NATIONAL_CODE, LONG_NUMBER, EMAIL];
  if (nameWords.length) parts.push(`(?<![\\p{L}\\p{M}])(?:${nameWords.map(escapeRegExp).join("|")})(?![\\p{L}\\p{M}])`);
  const re = new RegExp(parts.join("|"), "gu");
  if (cache.size > 50) cache.clear();
  cache.set(key, re);
  return re;
}

/** wraps the identifying bits of the text between tags in <span class="hami-sensitive"> */
export function markSensitiveHtml(html, nameWords = []) {
  if (!html || typeof html !== "string") return html;
  const re = buildPattern(nameWords);
  const nameSet = new Set(nameWords);
  // text only: tags stay as they are, and entities (&amp; &#1234;) are never split
  return html
    .split(/(<[^>]*>)/)
    .map((chunk) =>
      chunk.startsWith("<")
        ? chunk
        : chunk
            .split(/(&#?[A-Za-z0-9]+;)/)
            .map((t) =>
              t.startsWith("&") && t.endsWith(";")
                ? t
                : t.replace(re, (m, natLabel, natCode) =>
                    natCode
                      ? `${natLabel}<span class="hami-sensitive hami-drm" data-drm="${natCode}">${natCode}</span>`
                      : nameSet.has(m) || DRM_NUMBER.test(m)
                        ? `<span class="hami-sensitive hami-drm" data-drm="${m}">${m}</span>`
                        : `<span class="hami-sensitive">${m}</span>`
                  )
            )
            .join("")
    )
    .join("");
}
