import AppleEmoji from "./AppleEmoji";
import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import HeartIcon from "@/common/components/icons/heart";
import { createPortal } from "react-dom";
import classNames from "@/common/utils/classNames";
import { getApiUrl } from "../api/client";

// class names without styling are kept as hooks: JS lookups (MessageList interactiveSelector) and
// overrides in MessageList.css / styles/beta-flat-all.css.
const POPOVER_CLS =
  "fixed max-w-[calc(100vw-16px)] animate-doctor-scale-in overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-card motion-reduce:animate-none";
// Telegram: the reaction row over a message menu is a white capsule with the menu's own shadow
const REACTION_BAR_CLS =
  "fixed max-w-[calc(100vw-16px)] animate-doctor-scale-in overflow-hidden rounded-full border-0 bg-white px-1.5 py-1 shadow-[0_12px_36px_rgba(0,0,0,0.28),0_2px_8px_rgba(0,0,0,0.14)] motion-reduce:animate-none";
const EMOJIS_CLS =
  "flex flex-row flex-nowrap items-center gap-0.5 overflow-x-auto overscroll-contain [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
const EMOJI_CLS =
  "flex h-9 w-9 flex-none cursor-pointer items-center justify-center rounded-xl border-0 bg-transparent text-lg transition motion-reduce:transition-none hover:enabled:scale-[1.08] hover:enabled:bg-primary/10 disabled:cursor-wait disabled:opacity-60";

export const FEEDBACK_EMOJIS = [
  { key: "thanks", emoji: "🙏", label: "تشکر", score: 1 },
  { key: "heart", emoji: "❤️", label: "قلب", score: 1 },
  { key: "happy", emoji: "😊", label: "خوشحال", score: 1 },
  { key: "approve", emoji: "👍", label: "تایید", score: 1 },
  { key: "neutral", emoji: "😐", label: "خنثی", score: 0 },
  { key: "sad", emoji: "😞", label: "ناراحت", score: -1 },
];

const VIEWPORT_PADDING = 8;
const TRIGGER_GAP = 6;
const POPOVER_EST_WIDTH = 248;
const POPOVER_EST_HEIGHT = 44;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * ترجیح: باز شدن افقی (کنار تریگر)، سپس پایین، سپس بالا — با clamp داخل viewport.
 */
function computeFeedbackPopoverStyle(triggerRect, popoverWidth, popoverHeight) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = popoverWidth || POPOVER_EST_WIDTH;
  const height = popoverHeight || POPOVER_EST_HEIGHT;

  const centerY = triggerRect.top + triggerRect.height / 2 - height / 2;
  const centeredLeft = triggerRect.left + triggerRect.width / 2 - width / 2;

  const candidates = [];

  const sideLeft = triggerRect.left - TRIGGER_GAP - width;
  if (sideLeft >= VIEWPORT_PADDING) {
    candidates.push({
      top: clamp(centerY, VIEWPORT_PADDING, vh - height - VIEWPORT_PADDING),
      left: sideLeft,
      score: 0,
    });
  }

  const sideRight = triggerRect.right + TRIGGER_GAP;
  if (sideRight + width <= vw - VIEWPORT_PADDING) {
    candidates.push({
      top: clamp(centerY, VIEWPORT_PADDING, vh - height - VIEWPORT_PADDING),
      left: sideRight,
      score: 1,
    });
  }

  const belowTop = triggerRect.bottom + TRIGGER_GAP;
  if (belowTop + height <= vh - VIEWPORT_PADDING) {
    candidates.push({
      top: belowTop,
      left: clamp(centeredLeft, VIEWPORT_PADDING, vw - width - VIEWPORT_PADDING),
      score: 2,
    });
  }

  const aboveTop = triggerRect.top - TRIGGER_GAP - height;
  if (aboveTop >= VIEWPORT_PADDING) {
    candidates.push({
      top: aboveTop,
      left: clamp(centeredLeft, VIEWPORT_PADDING, vw - width - VIEWPORT_PADDING),
      score: 3,
    });
  }

  if (candidates.length > 0) {
    const best = candidates.sort((a, b) => a.score - b.score)[0];
    return {
      position: "fixed",
      top: best.top,
      left: best.left,
      zIndex: 10002,
    };
  }

  return {
    position: "fixed",
    top: clamp(belowTop, VIEWPORT_PADDING, vh - height - VIEWPORT_PADDING),
    left: clamp(centeredLeft, VIEWPORT_PADDING, vw - width - VIEWPORT_PADDING),
    zIndex: 10002,
  };
}

function rectsOverlapVertically(aTop, aHeight, bTop, bHeight, gap = TRIGGER_GAP) {
  const aBottom = aTop + aHeight;
  const bBottom = bTop + bHeight;
  return aTop < bBottom + gap && aBottom > bTop - gap;
}

function rectsOverlapHorizontally(aLeft, aWidth, bLeft, bWidth) {
  const aRight = aLeft + aWidth;
  const bRight = bLeft + (bWidth ?? 0);
  return aLeft < bRight && aRight > bLeft;
}

/**
 * نوار واکنش شناور هنگام باز شدن منوی اکشن — موقعیت طوری انتخاب می‌شود
 * که با منوی گزینه‌ها هم‌پوشانی نداشته باشد (بالا / پایین / کنار پیام).
 */
function computeReactionBarStyle(anchorRect, barWidth, barHeight, actionsMenuRect = null) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = barWidth || POPOVER_EST_WIDTH;
  const height = barHeight || POPOVER_EST_HEIGHT;
  const centeredLeft = anchorRect.left + anchorRect.width / 2 - width / 2;
  const defaultLeft = clamp(centeredLeft, VIEWPORT_PADDING, vw - width - VIEWPORT_PADDING);

  const menuIsAboveAnchor =
    !!actionsMenuRect && actionsMenuRect.bottom <= anchorRect.top + 8;
  const menuIsBelowAnchor =
    !!actionsMenuRect && actionsMenuRect.top >= anchorRect.bottom - 8;

  const overlapsMenu = (top, barLeft = defaultLeft) => {
    if (!actionsMenuRect) return false;
    const menuWidth =
      actionsMenuRect.width ?? Math.max(0, actionsMenuRect.right - actionsMenuRect.left);
    if (!rectsOverlapHorizontally(barLeft, width, actionsMenuRect.left, menuWidth)) {
      return false;
    }
    const menuHeight =
      actionsMenuRect.height ?? Math.max(0, actionsMenuRect.bottom - actionsMenuRect.top);
    return rectsOverlapVertically(top, height, actionsMenuRect.top, menuHeight);
  };

  const candidates = [];
  const pushCandidate = (top, left, score) => {
    const clampedTop = clamp(top, VIEWPORT_PADDING, vh - height - VIEWPORT_PADDING);
    const clampedLeft = clamp(left, VIEWPORT_PADDING, vw - width - VIEWPORT_PADDING);
    if (overlapsMenu(clampedTop, clampedLeft)) return;
    candidates.push({ top: clampedTop, left: clampedLeft, score });
  };

  if (menuIsAboveAnchor) {
    pushCandidate(actionsMenuRect.top - TRIGGER_GAP - height, defaultLeft, 0);
  }

  pushCandidate(anchorRect.top - TRIGGER_GAP - height, defaultLeft, 1);

  if (menuIsBelowAnchor) {
    pushCandidate(actionsMenuRect.top - TRIGGER_GAP - height, defaultLeft, 2);
    pushCandidate(actionsMenuRect.bottom + TRIGGER_GAP, defaultLeft, 3);
  } else {
    pushCandidate(anchorRect.bottom + TRIGGER_GAP, defaultLeft, 4);
  }

  const centerY = anchorRect.top + anchorRect.height / 2 - height / 2;
  const sideLeft = anchorRect.left - TRIGGER_GAP - width;
  if (sideLeft >= VIEWPORT_PADDING) {
    pushCandidate(centerY, sideLeft, 5);
  }
  const sideRight = anchorRect.right + TRIGGER_GAP;
  if (sideRight + width <= vw - VIEWPORT_PADDING) {
    pushCandidate(centerY, sideRight, 6);
  }

  if (candidates.length > 0) {
    const best = candidates.sort((a, b) => a.score - b.score)[0];
    return {
      position: "fixed",
      top: best.top,
      left: best.left,
      zIndex: 10003,
    };
  }

  const aboveTop = anchorRect.top - TRIGGER_GAP - height;
  const belowTop = anchorRect.bottom + TRIGGER_GAP;
  const top =
    aboveTop >= VIEWPORT_PADDING
      ? aboveTop
      : clamp(belowTop, VIEWPORT_PADDING, vh - height - VIEWPORT_PADDING);

  return {
    position: "fixed",
    top,
    left: defaultLeft,
    zIndex: 10003,
  };
}

export function MessageReactionBar({
  anchorRect,
  fixedStyle = null,
  messageId,
  currentFeedback,
  onSuccess,
  onClose,
  barRef,
  actionsMenuRef,
  onSelect,
}) {
  const [sending, setSending] = useState(false);
  const [optimisticFeedback, setOptimisticFeedback] = useState(null);
  const [barStyle, setBarStyle] = useState(null);
  const popoverRef = useRef(null);

  const updatePosition = useCallback(() => {
    if (!anchorRect) return;
    const el = popoverRef.current;
    const width = el?.offsetWidth || POPOVER_EST_WIDTH;
    const height = el?.offsetHeight || POPOVER_EST_HEIGHT;
    const menuRect = actionsMenuRef?.current?.getBoundingClientRect?.() ?? null;
    setBarStyle(computeReactionBarStyle(anchorRect, width, height, menuRect));
  }, [anchorRect, actionsMenuRef]);

  useLayoutEffect(() => {
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    const onViewportChange = () => updatePosition();
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    window.visualViewport?.addEventListener("resize", onViewportChange);
    window.visualViewport?.addEventListener("scroll", onViewportChange);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
      window.visualViewport?.removeEventListener("resize", onViewportChange);
      window.visualViewport?.removeEventListener("scroll", onViewportChange);
    };
  }, [updatePosition]);

  useEffect(() => {
    if (optimisticFeedback != null && currentFeedback === optimisticFeedback) {
      setOptimisticFeedback(null);
    }
  }, [currentFeedback, optimisticFeedback]);

  const handleSelect = async (emojiKey) => {
    if (sending || !messageId) return;
    // جای دیگری (مثلاً اطلاعیه‌ها) خودش ثبت و نمایشِ فوری را انجام می‌دهد.
    if (onSelect) {
      onSelect(emojiKey);
      onClose?.();
      return;
    }
    setOptimisticFeedback(emojiKey);
    setSending(true);
    try {
      const res = await fetch(getApiUrl(`/messages/${messageId}/feedback`), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji: emojiKey }),
      });
      if (res.ok) {
        onSuccess?.();
        onClose?.();
      }
    } catch (e) {
      console.error("Feedback submit failed:", e);
    } finally {
      setSending(false);
    }
  };

  const displayedFeedback = optimisticFeedback ?? currentFeedback;
  const fallbackStyle = anchorRect
    ? computeReactionBarStyle(anchorRect, POPOVER_EST_WIDTH, POPOVER_EST_HEIGHT)
    : null;

  return createPortal(
    <div
      ref={(node) => {
        popoverRef.current = node;
        if (barRef) {
          if (typeof barRef === "function") barRef(node);
          else barRef.current = node;
        }
      }}
      className={classNames("message-feedback__popover message-feedback__popover--fixed message-reaction-bar", REACTION_BAR_CLS)}
      role="toolbar"
      aria-label="انتخاب واکنش"
      style={fixedStyle ?? barStyle ?? fallbackStyle ?? undefined}
    >
      <div className={EMOJIS_CLS}>
        {FEEDBACK_EMOJIS.map(({ key, emoji, label }) => (
          <button
            key={key}
            type="button"
            className={classNames("message-feedback__emoji", EMOJI_CLS, "!h-10 !w-10 !rounded-full !text-[26px]", displayedFeedback === key && "bg-primary/[0.14]")}
            onClick={(e) => {
              e.stopPropagation();
              handleSelect(key);
            }}
            disabled={sending}
            title={label}
            aria-label={label}
          >
            <AppleEmoji emoji={emoji} size={30} />
          </button>
        ))}
      </div>
    </div>,
    document.body
  );
}

export default function MessageFeedback({
  messageId,
  currentFeedback,
  canChangeFeedback = true,
  onSuccess,
  onTriggerOpen,
  onSelect,
}) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [optimisticFeedback, setOptimisticFeedback] = useState(null);
  const [popoverStyle, setPopoverStyle] = useState(null);

  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popover = popoverRef.current;
    const width = popover?.offsetWidth || POPOVER_EST_WIDTH;
    const height = popover?.offsetHeight || POPOVER_EST_HEIGHT;
    setPopoverStyle(computeFeedbackPopoverStyle(rect, width, height));
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPopoverStyle(null);
      return;
    }
    updatePopoverPosition();
    const raf = requestAnimationFrame(updatePopoverPosition);

    const onViewportChange = () => updatePopoverPosition();
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    window.visualViewport?.addEventListener("resize", onViewportChange);
    window.visualViewport?.addEventListener("scroll", onViewportChange);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
      window.visualViewport?.removeEventListener("resize", onViewportChange);
      window.visualViewport?.removeEventListener("scroll", onViewportChange);
    };
  }, [open, updatePopoverPosition]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e) => {
      if (rootRef.current?.contains(e.target) || popoverRef.current?.contains(e.target)) return;
      setOpen(false);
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

  useEffect(() => {
    if (optimisticFeedback != null && currentFeedback === optimisticFeedback) {
      setOptimisticFeedback(null);
    }
  }, [currentFeedback, optimisticFeedback]);

  const handleSelect = async (emojiKey) => {
    if (sending || !messageId) return;
    // جای دیگری (مثلاً اطلاعیه‌ها) خودش ثبت و نمایشِ فوری را انجام می‌دهد.
    if (onSelect) {
      setOpen(false);
      onSelect(emojiKey);
      return;
    }
    setOptimisticFeedback(emojiKey);
    setOpen(false);
    setSending(true);
    try {
      const res = await fetch(getApiUrl(`/messages/${messageId}/feedback`), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji: emojiKey }),
      });
      if (res.ok) {
        onSuccess?.();
      }
    } catch (e) {
      console.error("Feedback submit failed:", e);
    } finally {
      setSending(false);
    }
  };

  const displayedFeedback = optimisticFeedback ?? currentFeedback;
  const currentItem = FEEDBACK_EMOJIS.find((e) => e.key === displayedFeedback);

  const triggerContent = currentItem ? (
    <span className="message-feedback__current text-base leading-none" title={currentItem.label}>
      <AppleEmoji emoji={currentItem.emoji} size={16} />
    </span>
  ) : (
    <span className="message-feedback__trigger-emoji text-base leading-none [&_svg]:block [&_svg]:h-4 [&_svg]:w-4" title="بازخورد" aria-hidden>
      <HeartIcon fill="none" />
    </span>
  );

  const fallbackStyle = open && triggerRef.current
    ? computeFeedbackPopoverStyle(
        triggerRef.current.getBoundingClientRect(),
        POPOVER_EST_WIDTH,
        POPOVER_EST_HEIGHT
      )
    : null;

  return (
    <div className="message-feedback relative shrink-0" ref={rootRef}>
      {canChangeFeedback ? (
        <button
          ref={triggerRef}
          type="button"
          className="message-feedback__trigger flex cursor-pointer items-center justify-center rounded px-1 py-0.5 text-neutral-400 transition-colors hover:bg-black/[0.06] hover:text-neutral-500 border-0 bg-transparent"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((wasOpen) => {
              if (!wasOpen) {
                onTriggerOpen?.();
              }
              return !wasOpen;
            });
          }}
          title="بازخورد"
          aria-label="بازخورد"
          aria-expanded={open}
          aria-haspopup="true"
        >
          {triggerContent}
        </button>
      ) : (
        <span
          ref={triggerRef}
          className="message-feedback__trigger message-feedback__trigger--readonly pointer-events-none flex cursor-default items-center justify-center rounded px-1 py-0.5 text-neutral-400"
          title={currentItem?.label ?? "بازخورد"}
        >
          {triggerContent}
        </span>
      )}
      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className={classNames("message-feedback__popover message-feedback__popover--fixed", POPOVER_CLS)}
            role="toolbar"
            aria-label="انتخاب بازخورد"
            style={popoverStyle ?? fallbackStyle ?? undefined}
          >
            <div className={EMOJIS_CLS}>
              {FEEDBACK_EMOJIS.map(({ key, emoji, label }) => (
                <button
                  key={key}
                  type="button"
                  className={classNames("message-feedback__emoji", EMOJI_CLS, displayedFeedback === key && "bg-primary/[0.14]")}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelect(key);
                  }}
                  disabled={sending}
                  title={label}
                  aria-label={label}
                >
                  <AppleEmoji emoji={emoji} size={26} />
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
