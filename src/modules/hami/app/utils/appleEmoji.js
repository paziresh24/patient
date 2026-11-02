/**
 * Apple emoji images (Telegram's look) instead of whatever emoji font the device has.
 * Files are public/emoji/apple/<codepoints>.webp (emoji-datasource-apple, 64px, one per emoji;
 * each sequence also exists without U+FE0F, as people type both forms). An image that doesn't
 * exist falls back to the character itself.
 */
import emojiRegex from "emoji-regex";

const BASE = "/emoji/apple/";

export function appleEmojiSrc(emoji) {
  const name = [...emoji].map((c) => c.codePointAt(0).toString(16).padStart(4, "0")).join("-");
  return `${BASE}${name}.webp`;
}

const escapeAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function emojiImgHtml(emoji) {
  return `<img class="apple-emoji" src="${appleEmojiSrc(emoji)}" alt="${escapeAttr(emoji)}" draggable="false" decoding="async">`;
}

/** Emoji in the text parts of an HTML string (never inside tags) become Apple images. */
export function emojifyHtml(html) {
  if (!html || typeof html !== "string") return html;
  const re = emojiRegex();
  if (!re.test(html)) return html;
  return html
    .split(/(<[^>]*>)/)
    .map((part) => (part.startsWith("<") ? part : part.replace(emojiRegex(), emojiImgHtml)))
    .join("");
}

// a missing image (an emoji newer than the set) shows the character instead
if (typeof document !== "undefined" && !window.__appleEmojiFallback) {
  window.__appleEmojiFallback = true;
  document.addEventListener(
    "error",
    (e) => {
      const el = e.target;
      if (el?.tagName === "IMG" && el.classList.contains("apple-emoji")) el.replaceWith(document.createTextNode(el.alt));
    },
    true
  );
}

// the emoji people use most are fetched once the browser is idle, so the first one in a chat is not a late pop-in
const COMMON = ["😂", "❤️", "🙏", "👍", "😊", "🌹", "😍", "🤲", "👌", "🙂", "😁", "😅", "🤝", "💐", "😢", "🥰", "🤗", "😉", "🌸", "✅", "🙏🏻", "👍🏻", "👈🏼", "😭", "🤒", "💊", "🩺", "😷", "🤕", "🫡"];
if (typeof window !== "undefined" && !window.__appleEmojiWarm) {
  window.__appleEmojiWarm = true;
  const warm = () => COMMON.forEach((e) => { const i = new Image(); i.decoding = "async"; i.src = appleEmojiSrc(e); });
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(warm);
}
