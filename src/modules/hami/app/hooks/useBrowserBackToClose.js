import { useCallback, useRef } from "react";
import { useSheetHistory } from "@/common/hooks/useSheetHistory";

/**
 * When `isOpen` is true, the browser/phone back button closes the overlay instead of leaving
 * the page. Built on the site's `useSheetHistory`: closing from the UI (or any state change
 * that sets `isOpen` to false) drops the history entry too, so no dead Back presses are left.
 */
export function useBrowserBackToClose(isOpen, onClose, key = "hami") {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useSheetHistory(!!isOpen, () => onCloseRef.current?.(), key);
  return useCallback(() => onCloseRef.current?.(), []);
}
