import { useEffect, useRef, useState } from "react";

const DEFAULT_THRESHOLD = 72;
const DEFAULT_MAX_PULL = 128;

/**
 * Pull-to-refresh on a scroll container (touch).
 * @param {object} options
 * @param {import("react").RefObject<HTMLElement|null>} options.scrollRef
 * @param {() => void | Promise<void>} options.onRefresh
 * @param {boolean} [options.enabled]
 * @param {number} [options.threshold]
 * @param {number} [options.maxPull]
 * @param {boolean} [options.isRefreshing]
 * @param {string|number|boolean} [options.attachKey] re-bind when scroll container mounts
 */
export function usePullToRefresh({
  scrollRef,
  onRefresh,
  enabled = true,
  threshold = DEFAULT_THRESHOLD,
  maxPull = DEFAULT_MAX_PULL,
  isRefreshing = false,
  attachKey,
}) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const pullDistanceRef = useRef(0);
  const dragRef = useRef({
    active: false,
    startY: 0,
    startX: 0,
    locked: false,
  });
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const setDistance = (value) => {
    pullDistanceRef.current = value;
    setPullDistance(value);
  };

  useEffect(() => {
    if (!enabled) {
      setDistance(0);
      setIsDragging(false);
      return undefined;
    }

    let disposed = false;
    let rafId = 0;
    let cleanupListeners = () => {};

    const bind = () => {
      if (disposed) return;
      const el = scrollRef.current;
      if (!el) {
        rafId = window.requestAnimationFrame(bind);
        return;
      }

      const resetDrag = () => {
        dragRef.current.active = false;
        dragRef.current.locked = false;
        setIsDragging(false);
        setDistance(0);
      };

      const onTouchStart = (event) => {
        if (isRefreshing) return;
        if (el.scrollTop > 1) return;
        const touch = event.touches[0];
        if (!touch) return;
        dragRef.current.active = true;
        dragRef.current.locked = false;
        dragRef.current.startY = touch.clientY;
        dragRef.current.startX = touch.clientX;
        setIsDragging(true);
      };

      const onTouchMove = (event) => {
        const drag = dragRef.current;
        if (!drag.active || isRefreshing) return;

        if (el.scrollTop > 1) {
          resetDrag();
          return;
        }

        const touch = event.touches[0];
        if (!touch) return;

        const dx = touch.clientX - drag.startX;
        const dy = touch.clientY - drag.startY;

        if (!drag.locked) {
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
            resetDrag();
            return;
          }
          if (dy <= 0) return;
          drag.locked = true;
        }

        if (dy <= 0) {
          setDistance(0);
          return;
        }

        const resisted = Math.min(maxPull, dy * 0.5);
        setDistance(resisted);

        if (resisted > 0) {
          event.preventDefault();
        }
      };

      const finishDrag = async () => {
        const drag = dragRef.current;
        if (!drag.active) return;

        const distance = pullDistanceRef.current;
        drag.active = false;
        drag.locked = false;
        setIsDragging(false);

        if (distance >= threshold && !isRefreshing) {
          setDistance(Math.min(distance, threshold * 0.85));
          try {
            await onRefreshRef.current?.();
          } finally {
            setDistance(0);
          }
          return;
        }

        setDistance(0);
      };

      el.addEventListener("touchstart", onTouchStart, { passive: true });
      el.addEventListener("touchmove", onTouchMove, { passive: false });
      el.addEventListener("touchend", finishDrag, { passive: true });
      el.addEventListener("touchcancel", finishDrag, { passive: true });

      cleanupListeners = () => {
        el.removeEventListener("touchstart", onTouchStart);
        el.removeEventListener("touchmove", onTouchMove);
        el.removeEventListener("touchend", finishDrag);
        el.removeEventListener("touchcancel", finishDrag);
      };
    };

    bind();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      cleanupListeners();
    };
  }, [attachKey, enabled, isRefreshing, maxPull, scrollRef, threshold]);

  useEffect(() => {
    if (!isRefreshing && pullDistanceRef.current > 0 && !isDragging) {
      setDistance(0);
    }
  }, [isRefreshing, isDragging]);

  const indicatorOffset = isRefreshing
    ? Math.min(pullDistance || threshold * 0.85, threshold * 0.85)
    : pullDistance;
  const showIndicator = indicatorOffset > 6 || isRefreshing;
  const progress = Math.min(1, indicatorOffset / threshold);

  return {
    pullDistance: indicatorOffset,
    isDragging,
    showIndicator,
    progress,
    listStyle:
      indicatorOffset > 0
        ? {
            transform: `translate3d(0, ${indicatorOffset}px, 0)`,
            transition: isDragging ? "none" : "transform 0.22s ease",
          }
        : undefined,
  };
}
