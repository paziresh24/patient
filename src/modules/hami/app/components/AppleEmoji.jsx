import { useState } from "react";
import emojiRegex from "emoji-regex";
import { appleEmojiSrc } from "../utils/appleEmoji";

/** One emoji drawn with Telegram's (Apple) image; the character itself if the image is missing. */
export default function AppleEmoji({ emoji, size = 22, className }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={className}>{emoji}</span>;
  return (
    <img
      src={appleEmojiSrc(emoji)}
      alt={emoji}
      width={size}
      height={size}
      draggable={false}
      decoding="async"
      className={className}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}

/** Plain text with every emoji in it drawn as an Apple image (the rest stays text). */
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
