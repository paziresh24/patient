import { useCallback, useEffect, useRef } from "react";

/**
 * When `isOpen` is true, pushes a history entry so the browser back button
 * closes the overlay instead of navigating away. The returned close function
 * syncs history when the overlay is dismissed programmatically.
 */
export function useBrowserBackToClose(isOpen, onClose) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const historyPushedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;

    window.history.pushState({ hamiOverlay: true }, "");
    historyPushedRef.current = true;

    const handlePopState = () => {
      if (!historyPushedRef.current) return;
      historyPushedRef.current = false;
      onCloseRef.current();
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [isOpen]);

  return useCallback(() => {
    const shouldGoBack = historyPushedRef.current;
    historyPushedRef.current = false;
    onCloseRef.current();
    if (shouldGoBack) {
      window.history.back();
    }
  }, []);
}
