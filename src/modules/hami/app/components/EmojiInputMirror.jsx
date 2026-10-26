import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import emojiRegex from "emoji-regex";
import { appleEmojiSrc } from "../utils/appleEmoji";

/**
 * Telegram's (Apple) emoji inside the composer: a textarea cannot draw images, so while the text
 * has emoji the textarea's own text is made transparent (caret and selection stay) and this layer,
 * laid out exactly like it, draws the text with each emoji's Apple image over the real character.
 * The character keeps its own width, so lines wrap and the caret sits exactly as in the textarea.
 */
export default function EmojiInputMirror({ inputRef, text, dir, className }) {
  const mirrorRef = useRef(null);
  const [box, setBox] = useState(null);

  const parts = useMemo(() => {
    const out = [];
    const re = emojiRegex();
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push({ t: text.slice(last, m.index) });
      out.push({ e: m[0] });
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ t: text.slice(last) });
    return out;
  }, [text]);

  // same box and scroll as the textarea, measured before paint
  useLayoutEffect(() => {
    const ta = inputRef.current;
    if (!ta) return undefined;
    const sync = () => {
      const next = { top: ta.offsetTop, left: ta.offsetLeft, width: ta.clientWidth, height: ta.clientHeight };
      setBox((prev) =>
        prev && prev.top === next.top && prev.left === next.left && prev.width === next.width && prev.height === next.height ? prev : next
      );
      if (mirrorRef.current) mirrorRef.current.scrollTop = ta.scrollTop;
    };
    sync();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
    ro?.observe(ta);
    ta.addEventListener("scroll", sync);
    return () => {
      ro?.disconnect();
      ta.removeEventListener("scroll", sync);
    };
  });

  return (
    <div
      ref={mirrorRef}
      dir={dir}
      aria-hidden
      className={className}
      style={{
        position: "absolute",
        pointerEvents: "none",
        overflow: "hidden",
        whiteSpace: "pre-wrap",
        overflowWrap: "break-word",
        ...(box || { visibility: "hidden" }),
      }}
    >
      {parts.map((p, i) =>
        p.e ? (
          <span key={i} className="relative">
            <span className="text-transparent">{p.e}</span>
            <img
              src={appleEmojiSrc(p.e)}
              alt=""
              draggable={false}
              className="absolute left-1/2 top-1/2 h-[1.25em] w-[1.25em] max-w-none -translate-x-1/2 -translate-y-1/2"
              onError={(e) => {
                // no image for it: show the character itself
                e.currentTarget.style.display = "none";
                e.currentTarget.previousSibling.classList.remove("text-transparent");
              }}
            />
          </span>
        ) : (
          <Fragment key={i}>{p.t}</Fragment>
        )
      )}
      {/* a trailing newline still gets its own line, as in the textarea */}
      {"​"}
    </div>
  );
}
