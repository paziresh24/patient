import { useCallback, useEffect, useRef, useState } from "react";
import { EasybookPaidBadge } from "./EasybookPaidIndicator";
import { MarhamIndicatorBadge, QuickChatIndicatorBadge } from "./ChatPageIndicators";
import classNames from "@/common/utils/classNames";

// کلاس‌ها کامل و ثابت نوشته شده‌اند تا Tailwind آن‌ها را از سورس بیابد.
// هر آیتم یک نشان دارد (دکمه‌ی مستقیم)؛ متن نشان‌ها هم از این فایل و هم «پرداخت شده» است.
const EASYBOOK_COMPOSE =
  "[&>.easybook-paid-badge]:rounded-full [&>.easybook-paid-badge]:border [&>.easybook-paid-badge]:border-green-600/25 [&>.easybook-paid-badge]:bg-green-50";
const EASYBOOK_GLASS =
  "[&>.easybook-paid-badge]:shadow-[0_2px_10px_rgba(34,197,94,0.12),inset_0_1px_0_rgba(255,255,255,0.72)]";
const DOCK_BASE =
  "[&>button]:overflow-hidden [&>button]:transition-[width,height,padding,gap,border-radius,transform,box-shadow] [&>button]:duration-[420ms] [&>button]:ease-[cubic-bezier(0.22,1,0.36,1)] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:inline-block [&_:is([data-indicator-text],.easybook-paid-badge__text)]:overflow-hidden [&_:is([data-indicator-text],.easybook-paid-badge__text)]:whitespace-nowrap [&_:is([data-indicator-text],.easybook-paid-badge__text)]:transition-[max-width,opacity,margin] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:duration-[420ms] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:ease-[cubic-bezier(0.22,1,0.36,1)]";
const DOCK_OPEN =
  "[&>button]:gap-[5px] [&>button]:px-[11px] [&>button]:py-[5px] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:max-w-[120px] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:opacity-100";
const DOCK_COMPACT =
  "[&>button]:h-[34px] [&>button]:w-[34px] [&>button]:min-w-[34px] [&>button]:justify-center [&>button]:gap-0 [&>button]:rounded-full [&>button]:p-0 [&_:is([data-indicator-text],.easybook-paid-badge__text)]:mx-0 [&_:is([data-indicator-text],.easybook-paid-badge__text)]:max-w-0 [&_:is([data-indicator-text],.easybook-paid-badge__text)]:opacity-0";
const DOCK_EXPANDED =
  "[&>button]:gap-[5px] [&>button]:rounded-full [&>button]:px-3 [&>button]:py-1.5 [&_:is([data-indicator-text],.easybook-paid-badge__text)]:max-w-[120px] [&_:is([data-indicator-text],.easybook-paid-badge__text)]:opacity-100";

// chip row: icon-only circles the height of a quick-reply chip, as Hami's composer shows them; tap opens the info
const CHIP_ICON =
  "[&>button]:h-8 [&>button]:w-8 [&>button]:min-w-8 [&>button]:justify-center [&>button]:gap-0 [&>button]:rounded-full [&>button]:p-0 [&_:is([data-indicator-text],.easybook-paid-badge__text)]:hidden";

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
  // "chip": first items of the quick-reply chip row in the composer bar
  if (placement === "chip") {
    return (
      <div className="flex shrink-0 items-center gap-1.5" aria-label="نشان‌های گفتگو">
        {showPaid && (
          <div className={classNames("flex", EASYBOOK_COMPOSE, CHIP_ICON)}>
            <EasybookPaidBadge onClick={handleBadgeClick("paid", onPaidClick)} variant="compose" />
          </div>
        )}
        {showQuickChat && (
          <div className={classNames("flex", CHIP_ICON)}>
            <QuickChatIndicatorBadge onClick={handleBadgeClick("quick-chat", onQuickChatClick)} variant="compose" />
          </div>
        )}
        {showMarham && (
          <div className={classNames("flex", CHIP_ICON)}>
            <MarhamIndicatorBadge onClick={handleBadgeClick("marham", onMarhamClick)} variant="compose" />
          </div>
        )}
      </div>
    );
  }
  const rootClass = isToggle
    ? "pointer-events-none absolute bottom-full end-2 z-[3] mb-2 flex shrink-0 flex-row-reverse items-center gap-1"
    : "flex shrink-0 flex-col items-stretch justify-center gap-1.5 self-center animate-doctor-content-slide";

  const itemClass = (key) => {
    if (isToggle) return "pointer-events-auto flex animate-doctor-pop shadow-[0_1px_3px_rgba(0,0,0,0.12)] rounded-full";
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
