import { useCallback, useEffect, useRef, useState } from "react";
import {
  MIN_LIST_WIDTH,
  clampListWidth,
  getDefaultListWidth,
  getMaxListWidth,
  persistSplitListPaneWidth,
  readStoredListWidth,
  resolveSplitListPaneWidth,
} from "../utils/splitListPaneWidth";

export function useSplitListPaneWidth(enabled) {
  const shellRef = useRef(null);
  const initialWidth = resolveSplitListPaneWidth();
  const widthRef = useRef(initialWidth);
  const [listWidth, setListWidth] = useState(initialWidth);
  const [listWidthMax, setListWidthMax] = useState(() =>
    getMaxListWidth(typeof window !== "undefined" ? window.innerWidth : 1920)
  );
  const [isResizing, setIsResizing] = useState(false);

  const syncWidth = useCallback((nextWidth, persist = false) => {
    const containerWidth = shellRef.current?.getBoundingClientRect().width ?? window.innerWidth;
    const clamped = clampListWidth(nextWidth, containerWidth);
    widthRef.current = clamped;
    setListWidth(clamped);
    setListWidthMax(getMaxListWidth(containerWidth));
    if (persist) {
      persistSplitListPaneWidth(clamped);
    }
    return clamped;
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    const onResize = () => syncWidth(widthRef.current, false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [enabled, syncWidth]);

  useEffect(() => {
    if (!enabled) return;
    syncWidth(readStoredListWidth() ?? getDefaultListWidth(window.innerWidth), false);
  }, [enabled, syncWidth]);

  const onResizePointerDown = useCallback(
    (event) => {
      if (!enabled || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();

      const startX = event.clientX;
      const startWidth = widthRef.current;
      const pointerId = event.pointerId;
      const handle = event.currentTarget;
      const isRtl =
        shellRef.current &&
        getComputedStyle(shellRef.current).direction === "rtl";

      setIsResizing(true);
      document.body.classList.add("chats-shell-resize-active");

      try {
        handle.setPointerCapture(pointerId);
      } catch {
        // ignore
      }

      const onPointerMove = (ev) => {
        if (ev.pointerId !== pointerId) return;
        const delta = ev.clientX - startX;
        syncWidth(isRtl ? startWidth - delta : startWidth + delta, false);
      };

      const finish = (ev) => {
        if (ev.pointerId !== pointerId) return;
        handle.removeEventListener("pointermove", onPointerMove);
        handle.removeEventListener("pointerup", finish);
        handle.removeEventListener("pointercancel", finish);
        try {
          if (handle.hasPointerCapture?.(pointerId)) {
            handle.releasePointerCapture(pointerId);
          }
        } catch {
          // ignore
        }
        document.body.classList.remove("chats-shell-resize-active");
        setIsResizing(false);
        syncWidth(widthRef.current, true);
      };

      handle.addEventListener("pointermove", onPointerMove);
      handle.addEventListener("pointerup", finish);
      handle.addEventListener("pointercancel", finish);
    },
    [enabled, syncWidth]
  );

  const onResizeDoubleClick = useCallback(
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      const containerWidth = shellRef.current?.getBoundingClientRect().width ?? window.innerWidth;
      syncWidth(getDefaultListWidth(containerWidth), true);
    },
    [syncWidth]
  );

  return {
    shellRef,
    listWidth,
    isResizing,
    onResizePointerDown,
    onResizeDoubleClick,
    listWidthMin: MIN_LIST_WIDTH,
    listWidthMax,
  };
}
