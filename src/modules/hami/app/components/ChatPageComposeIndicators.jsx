import { useCallback, useEffect, useRef, useState } from "react";
import { EasybookPaidBadge } from "./EasybookPaidIndicator";
import { MarhamIndicatorBadge, QuickChatIndicatorBadge } from "./ChatPageIndicators";
import classNames from "@/common/utils/classNames";

// کلاس‌ها کامل و ثابت نوشته شده‌اند تا Tailwind آن‌ها را از سورس بیابد.
// هر آیتم یک نشان دارد (دکمه‌ی مستقیم)؛ متن نشان‌ها هم از این فایل و هم «پرداخت شده» است.
const EASYBOOK_COMPOSE =
  "[&>.easybook-paid-badge]:rounded-full [&>.easybook-paid-badge]:border [&>.easybook-paid-badge]:border-[rgba(34,197,94,0.28)] [&>.easybook-paid-badge]:[background:linear-gradient(145deg,rgba(240,253,244,0.88),rgba(220,252,231,0.72))] [[data-theme=dark]_&>.easybook-paid-badge]:border-white/[0.12] [[data-theme=dark]_&>.easybook-paid-badge]:[background:linear-gradient(145deg,rgba(7,41,24,0.82),rgba(11,56,35,0.68))]";
const EASYBOOK_GLASS =
  "[&>.easybook-paid-badge]:shadow-[0_2px_10px_rgba(34,197,94,0.12),inset_0_1px_0_rgba(255,255,255,0.72)]";
const DOCK_BASE =
  "[&>button]:overflow-hidden [&>button]:transition-[width,height,padding,gap,border-radius,transform,box-shadow] [&>button]:duration-[420ms] [&>button]:ease-[cubic-bezier(0.22,1,0.36,1)] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:inline-block [&_:is([data-indicator-text],.easybook-paid-badge__text)]:overflow-hidden [&_:is([data-indicator-text],.easybook-paid-badge__text)]:whitespace-nowrap [&_:is([data-indicator-text],.easybook-paid-badge__text)]:transition-[max-width,opacity,margin] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:duration-[420ms] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:ease-[cubic-bezier(0.22,1,0.36,1)]";
const DOCK_OPEN =
  "[&>button]:gap-[5px] [&>button]:px-[11px] [&>button]:py-[5px] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:max-w-[120px] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:opacity-100";
const DOCK_COMPACT =
  "[&>button]:h-[34px] [&>button]:w-[34px] [&>button]:min-w-[34px] [&>button]:justify-center [&>button]:gap-0 [&>button]:rounded-full [&>button]:p-0 [&_:is([data-indicator-text],.easybook-paid-badge__text)]:mx-0 [&_:is([data-indicator-text],.easybook-paid-badge__text)]:max-w-0 [&_:is([data-indicator-text],.easybook-paid-badge__text)]:opacity-0";
const DOCK_EXPANDED =
  "[&>button]:gap-[5px] [&>button]:rounded-full [&>button]:px-3 [&>button]:py-1.5 [&>button]:scale-[1.08] [&>button]:shadow-[0_4px_18px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.78)] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:max-w-[120px] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:opacity-100";
const TOGGLE_ITEM =
  "pointer-events-auto flex animate-doctor-pop [animation-fill-mode:backwards] [&>button]:h-6 [&>button]:w-6 [&>button]:min-w-[24px] [&>button]:justify-center [&>button]:gap-0 [&>button]:rounded-full [&>button]:p-0 [&>button]:shadow-[0_2px_8px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.72)] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:hidden [&_.easybook-paid-badge__check]:h-3.5 [&_.easybook-paid-badge__check]:w-3.5 [&_.easybook-paid-badge__check]:text-[9px] [&_[data-indicator-icon]]:text-[10px] [&:nth-child(1)]:[animation-delay:0.04s] [&:nth-child(2)]:[animation-delay:0.1s] [&:nth-child(3)]:[animation-delay:0.16s]";

const COMPACT_DELAY_MS = 4200;
const EXPAND_HOLD_MS = 2600;

/**
 * @param {"dock" | "toggle"} placement
 *   dock — کنار جزیره tags (با انیمیشن full → icon)
 *   toggle — روی دکمه سه‌نقطه وقتی جزیره بسته است
 */
export default function ChatPageComposeIndicators({
  showPaid = false,
  showQuickChat = false,
  showMarham = false,
  onPaidClick,
  onQuickChatClick,
  onMarhamClick,
  islandOpen = true,
  placement = "dock",
}) {
  const hasAny = showPaid || showQuickChat || showMarham;
  const [compact, setCompact] = useState(false);
  const [expandedKey, setExpandedKey] = useState(null);
  const compactTimerRef = useRef(null);
  const expandTimerRef = useRef(null);

  const clearCompactTimer = useCallback(() => {
    if (compactTimerRef.current) {
      clearTimeout(compactTimerRef.current);
      compactTimerRef.current = null;
    }
  }, []);

  const scheduleCompact = useCallback(() => {
    clearCompactTimer();
    if (placement !== "dock" || !islandOpen) return;
    compactTimerRef.current = setTimeout(() => {
      setCompact(true);
    }, COMPACT_DELAY_MS);
  }, [clearCompactTimer, islandOpen, placement]);

  useEffect(() => {
    if (!hasAny || placement !== "dock" || !islandOpen) {
      setCompact(false);
      setExpandedKey(null);
      clearCompactTimer();
      return undefined;
    }
    setCompact(false);
    setExpandedKey(null);
    scheduleCompact();
    return clearCompactTimer;
  }, [
    hasAny,
    islandOpen,
    placement,
    showPaid,
    showQuickChat,
    showMarham,
    scheduleCompact,
    clearCompactTimer,
  ]);

  useEffect(
    () => () => {
      clearCompactTimer();
      if (expandTimerRef.current) clearTimeout(expandTimerRef.current);
    },
    [clearCompactTimer]
  );

  const handleBadgeClick = useCallback(
    (key, onClick) => (event) => {
      event.stopPropagation();
      event.preventDefault();
      onClick?.();

      if (placement !== "dock") return;

      clearCompactTimer();
      if (expandTimerRef.current) clearTimeout(expandTimerRef.current);
      setExpandedKey(key);
      setCompact(false);
      expandTimerRef.current = setTimeout(() => {
        setExpandedKey(null);
        scheduleCompact();
      }, EXPAND_HOLD_MS);
    },
    [clearCompactTimer, placement, scheduleCompact]
  );

  if (!hasAny) return null;

  const isToggle = placement === "toggle";
  const rootClass = isToggle
    ? "pointer-events-none absolute -end-1 -top-[22px] z-[3] flex shrink-0 flex-row-reverse items-center gap-1"
    : "flex shrink-0 flex-col items-stretch justify-center gap-1.5 self-center animate-doctor-content-slide";

  const itemClass = (key) => {
    if (isToggle) return classNames(TOGGLE_ITEM, EASYBOOK_COMPOSE);
    const expanded = expandedKey === key;
    return classNames(
      "flex",
      DOCK_BASE,
      EASYBOOK_COMPOSE,
      expanded ? DOCK_EXPANDED : compact && !expandedKey ? DOCK_COMPACT : DOCK_OPEN,
      !expanded && EASYBOOK_GLASS
    );
  };

  return (
    <div className={rootClass} aria-label="نشان‌های گفتگو">
      {showPaid && (
        <div className={itemClass("paid")}>
          <EasybookPaidBadge
            onClick={handleBadgeClick("paid", onPaidClick)}
            variant="compose"
          />
        </div>
      )}
      {showQuickChat && (
        <div className={itemClass("quick-chat")}>
          <QuickChatIndicatorBadge
            onClick={handleBadgeClick("quick-chat", onQuickChatClick)}
            variant="compose"
          />
        </div>
      )}
      {showMarham && (
        <div className={itemClass("marham")}>
          <MarhamIndicatorBadge
            onClick={handleBadgeClick("marham", onMarhamClick)}
            variant="compose"
          />
        </div>
      )}
    </div>
  );
}
