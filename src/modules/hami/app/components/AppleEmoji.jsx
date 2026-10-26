import { useState } from "react";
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
