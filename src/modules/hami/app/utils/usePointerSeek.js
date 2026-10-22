import { useRef, useState, useCallback } from "react";

export function getSeekRatioFromClientX(clientX, element, rtl = false) {
  if (!element) return 0;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0) return 0;
  const ltr = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  // نوارِ راست‌به‌چپ از راست پر می‌شود، پس جای کلیک هم از راست حساب می‌شود
  return rtl ? 1 - ltr : ltr;
}

/**
 * کلیک و کشیدن روی نوار پیشرفت — برای seek صوت/ویدیو
 */
export function usePointerSeek({ enabled = true, onSeek, elementRef, rtl = false }) {
  const seekingRef = useRef(false);
  const [scrubRatio, setScrubRatio] = useState(null);

  const applySeek = useCallback(
    (clientX) => {
      const ratio = getSeekRatioFromClientX(clientX, elementRef?.current, rtl);
      setScrubRatio(ratio);
      onSeek?.(ratio);
      return ratio;
    },
    [onSeek, elementRef, rtl]
  );

  const handlePointerDown = useCallback(
    (e) => {
      if (!enabled || !onSeek) return;
      e.stopPropagation();
      e.preventDefault();
      seekingRef.current = true;
      elementRef?.current?.setPointerCapture?.(e.pointerId);
      applySeek(e.clientX);
    },
    [enabled, onSeek, elementRef, applySeek]
  );

  const handlePointerMove = useCallback(
    (e) => {
      if (!seekingRef.current) return;
      e.stopPropagation();
      applySeek(e.clientX);
    },
    [applySeek]
  );

  const endSeek = useCallback(
    (e) => {
      if (!seekingRef.current) return;
      seekingRef.current = false;
      setScrubRatio(null);
      try {
        elementRef?.current?.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    },
    [elementRef]
  );

  return {
    scrubRatio,
    seekPointerProps: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: endSeek,
      onPointerCancel: endSeek,
    },
  };
}
