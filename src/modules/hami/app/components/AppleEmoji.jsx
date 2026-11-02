import emojiRegex from "emoji-regex";
import { appleEmojiStyle } from "../utils/appleEmoji";

/** One emoji drawn with Telegram's (Apple) picture; the character itself if the atlas does not have it. */
export default function AppleEmoji({ emoji, size = 22, className }) {
  const cell = appleEmojiStyle(emoji);
  if (!cell) return <span className={className}>{emoji}</span>;
  return (
    <span
      role="img"
      aria-label={emoji}
      className={["apple-emoji", className].filter(Boolean).join(" ")}
      style={{ ...cell, width: size, height: size, fontSize: size / 1.25 }}
    />
  );
}

/** Plain text with every emoji in it drawn as an Apple emoji (the rest stays text). */
export function EmojiText({ text, size = 18 }) {
  if (typeof text !== "string" || !text) return text ?? null;
  const parts = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(emojiRegex())) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(<AppleEmoji key={n++} emoji={m[0]} size={size} className="mx-px inline-block align-[-0.25em]" />);
    last = m.index + m[0].length;
  }
  if (!parts.length) return text;
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
