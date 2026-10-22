import { useCallback, useEffect, useRef, useState } from "react";
import { EasybookPaidBadge } from "./EasybookPaidIndicator";
import { MarhamIndicatorBadge, QuickChatIndicatorBadge } from "./ChatPageIndicators";
import "./ChatPageIndicators.css";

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

  const rootClass = [
    "chat-page-compose-indicators",
    placement === "toggle"
      ? "chat-page-compose-indicators--toggle"
      : "chat-page-compose-indicators--dock",
    compact && !expandedKey ? "is-compact" : "",
    expandedKey ? "has-expanded" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const itemClass = (key) =>
    ["chat-page-compose-indicators__item", expandedKey === key ? "is-user-expanded" : ""]
      .filter(Boolean)
      .join(" ");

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
