/**
 * Apple emoji (Telegram's look) instead of whatever emoji font the device has.
 * All the pictures are ONE atlas (public/emoji/apple-atlas.webp, built by scripts/build-emoji-atlas.mjs) and an emoji is
 * a window onto it, so a chat full of emoji is one cached download instead of hundreds of small ones.
 * An emoji that is not in the atlas is left as the character itself.
 */
import emojiRegex from "emoji-regex";
import atlas from "../assets/emojiAtlas.json";

export const ATLAS_URL = "/emoji/apple-atlas.webp";

/** The atlas key of an emoji: its code points without U+FE0F (people type both forms). */
const keyOf = (emoji) =>
  [...emoji]
    .map((c) => c.codePointAt(0).toString(16))
    .filter((cp) => cp !== "fe0f")
    .join("-");

/** [column, row] of the emoji in the atlas, or null. */
export function appleEmojiCell(emoji) {
  return atlas.cells[keyOf(emoji)] || null;
}

/** Inline style that shows the emoji's cell of the atlas at 1em-based size (the .apple-emoji class sets the size). */
export function appleEmojiStyle(emoji) {
  const cell = appleEmojiCell(emoji);
  return cell ? { "--ex": cell[0], "--ey": cell[1] } : null;
}

const escapeAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function emojiHtml(emoji) {
  const cell = appleEmojiCell(emoji);
  if (!cell) return emoji;
  return `<span class="apple-emoji" role="img" aria-label="${escapeAttr(emoji)}" style="--ex:${cell[0]};--ey:${cell[1]}"></span>`;
}

/** Emoji in the text parts of an HTML string (never inside tags) become Apple emoji. */
export function emojifyHtml(html) {
  if (!html || typeof html !== "string") return html;
  const re = emojiRegex();
  if (!re.test(html)) return html;
  return html
    .split(/(<[^>]*>)/)
    .map((part) => (part.startsWith("<") ? part : part.replace(emojiRegex(), emojiHtml)))
    .join("");
}

// the atlas is fetched once the browser is idle, so the first emoji in a chat is not a late pop-in
if (typeof window !== "undefined" && !window.__appleEmojiWarm) {
  window.__appleEmojiWarm = true;
  const warm = () => {
    const i = new Image();
    i.decoding = "async";
    i.src = ATLAS_URL;
  };
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(warm);
}
