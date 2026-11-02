import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { TIPS } from "../onboarding/tips";

const SEEN_PREFIX = "hami_tip_seen_";
const MAX_IN_A_ROW = 3;

function isSeen(tip) {
  try {
    if (tip.legacyKey && localStorage.getItem(tip.legacyKey)) return true;
    return localStorage.getItem(SEEN_PREFIX + tip.id) === "1";
  } catch {
    return true;
  }
}

function markSeen(ids) {
  try {
    ids.forEach((id) => localStorage.setItem(SEEN_PREFIX + id, "1"));
  } catch {
    // ignore
  }
}

/** اولین عنصرِ دیده‌شدنی که با selector جور است */
function visibleRect(selector) {
  for (const el of document.querySelectorAll(selector)) {
    const r = el.getBoundingClientRect();
    if (
      r.width > 0 &&
      r.height > 0 &&
      r.bottom > 0 &&
      r.top < window.innerHeight &&
      r.right > 0 &&
      r.left < window.innerWidth
    ) {
      return { top: r.top, left: r.left, width: r.width, height: r.height };
    }
  }
  return null;
}

/** راهنمای «تازه‌ها»: فقط راهنماهای دیده‌نشده، حداکثر ۳ پشت هم، هر کدام یک بار. */
export default function WhatsNewTips({ ready, page = "chat", ctx, onlyReleased = false }) {
  const otherName = ctx?.otherName || "";
  const isBookingReceiver = !!ctx?.isBookingReceiver;
  const candidates = useMemo(
    () => TIPS.filter((t) => t.page === page && (!onlyReleased || t.release) && !isSeen(t) && t.audience({ otherName, isBookingReceiver })),
    [page, otherName, isBookingReceiver, onlyReleased]
  );
  const [shown, setShown] = useState([]); // [{ tip, rect }]
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!ready || done || shown.length || !candidates.length) return undefined;
    let tries = 0;
    let timer;
    const find = () => {
      const found = [];
      for (const tip of candidates) {
        const rect = visibleRect(tip.selector);
        if (rect) found.push({ tip, rect });
        if (found.length >= MAX_IN_A_ROW) break;
      }
      if (found.length) setShown(found);
      else if (tries++ < 10) timer = setTimeout(find, 500);
    };
    timer = setTimeout(find, 800);
    return () => clearTimeout(timer);
  }, [ready, done, shown.length, candidates]);

  if (done || !shown.length) return null;
  const current = shown[index];
  // جای عنصر ممکن است عوض شده باشد
  const rect = visibleRect(current.tip.selector) || current.rect;
  const last = index + 1 >= shown.length;
  // لمس هر جای صفحه جلو می‌رود، پس هیچ‌وقت کار کاربر را نمی‌بندد
  const next = () => {
    markSeen([current.tip.id]);
    if (last) setDone(true);
    else setIndex(index + 1);
  };
  const skip = (e) => {
    e.stopPropagation();
    markSeen(shown.map((s) => s.tip.id));
    setDone(true);
  };
  const text =
    typeof current.tip.text === "function" ? current.tip.text({ otherName, isBookingReceiver }) : current.tip.text;
  const below = rect.top + rect.height + 10;
  const bubbleTop = below + 120 > window.innerHeight ? Math.max(12, rect.top - 130) : below;
  return createPortal(
    <div className="coach-overlay fixed inset-0 z-[10060]" onClick={next} role="dialog" aria-label="راهنما" dir="rtl" data-whatsnew-tip={current.tip.id}>
      <div
        className="coach-hole pointer-events-none fixed rounded-[22px] shadow-[0_0_0_9999px_rgba(0,0,0,0.55)] transition-all duration-200"
        style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8 }}
      />
      <div className="coach-bubble fixed flex w-[260px] max-w-[calc(100vw-24px)] flex-col gap-2 rounded-2xl bg-white px-3.5 py-3 text-[13.5px] leading-[1.8] text-slate-900" style={{ top: bubbleTop, left: Math.max(12, Math.min(rect.left, window.innerWidth - 272)) }}>
        <span>{text}</span>
        <div className="coach-bubble__actions flex items-center justify-between self-stretch">
          <button type="button" className="coach-bubble__ok cursor-pointer border-0 bg-transparent font-normal text-primary opacity-75" onClick={skip}>
            رد شدن
          </button>
          <button type="button" className="coach-bubble__ok cursor-pointer border-0 bg-transparent font-medium text-primary">
            {last ? "فهمیدم" : "بعدی"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
