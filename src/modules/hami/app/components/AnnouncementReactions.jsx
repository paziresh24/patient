/**
 * ری‌اکشنِ یک اطلاعیه: هر بیننده (نه فقط owner/assignee مثل فیدبکِ پیام‌های تیکت) می‌تواند
 * یک ایموجی بزند. دوباره زدن همان ایموجی حذفش می‌کند، زدن ایموجی دیگر جایگزینش می‌کند.
 */
import { useEffect, useRef, useState } from "react";
import { reactToAnnouncement } from "../api/announcements";
import { FEEDBACK_EMOJIS } from "./MessageFeedback";

function topReactionEmojis(counts) {
  return Object.entries(counts || {})
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([key]) => FEEDBACK_EMOJIS.find((e) => e.key === key)?.emoji)
    .filter(Boolean);
}

export default function AnnouncementReactions({ announcementId, reactions, onChange }) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const summary = reactions || { counts: {}, total: 0, viewer_reaction: null };
  const currentItem = FEEDBACK_EMOJIS.find((e) => e.key === summary.viewer_reaction);
  const topEmojis = topReactionEmojis(summary.counts);

  const handleSelect = async (emojiKey) => {
    if (sending) return;
    setSending(true);
    setOpen(false);
    // نتیجه همان لحظه نشان داده می‌شود، جواب سرور بعداً جایگزینش می‌کند.
    const previous = summary;
    const counts = { ...(previous.counts || {}) };
    let total = previous.total || 0;
    if (previous.viewer_reaction) {
      counts[previous.viewer_reaction] = Math.max(0, (counts[previous.viewer_reaction] || 1) - 1);
      total -= 1;
    }
    const removing = previous.viewer_reaction === emojiKey;
    if (!removing) {
      counts[emojiKey] = (counts[emojiKey] || 0) + 1;
      total += 1;
    }
    onChange?.({ counts, total: Math.max(0, total), viewer_reaction: removing ? null : emojiKey });
    try {
      const updated = await reactToAnnouncement(announcementId, emojiKey);
      if (updated) onChange?.(updated);
    } catch (e) {
      console.error("Announcement reaction submit failed:", e);
      onChange?.(previous);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="announcement-reactions" ref={rootRef}>
      <button
        type="button"
        className={`announcement-reactions__trigger ${currentItem ? "announcement-reactions__trigger--active" : ""}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        disabled={sending}
        aria-label="ری‌اکشن"
        title={currentItem ? currentItem.label : "ری‌اکشن"}
        aria-expanded={open}
        aria-haspopup="true"
      >
        {currentItem ? (
          <span className="announcement-reactions__current-emoji">{currentItem.emoji}</span>
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        )}
        {summary.total > 0 && (
          <span className="announcement-reactions__count">
            {topEmojis.length > 0 && <span className="announcement-reactions__top-emojis">{topEmojis.join(" ")}</span>}
            {summary.total.toLocaleString("fa-IR")}
          </span>
        )}
      </button>
      {open && (
        <div className="announcement-reactions__popover" role="toolbar" aria-label="انتخاب ری‌اکشن">
          {FEEDBACK_EMOJIS.map(({ key, emoji, label }) => (
            <button
              key={key}
              type="button"
              className={`announcement-reactions__emoji ${summary.viewer_reaction === key ? "selected" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                handleSelect(key);
              }}
              disabled={sending}
              title={label}
              aria-label={label}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
