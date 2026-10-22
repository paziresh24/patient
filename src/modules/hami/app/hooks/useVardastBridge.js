import { useCallback } from "react";
import { useHamiHostStore } from "@/modules/hami/hostBridge";

/**
 * وردست (دستیار پزشک) مال سایت پذیرش۲۴ است و حامی حالا داخل خود سایت اجرا می‌شود.
 * سایت (chatAssistantDrawer) می‌گوید وردست برای این بیننده هست یا نه و برچسبش چیست؛
 * زدن دکمه‌ی سربرگ همان پنل را باز می‌کند. دیگر پیامی بین دو پنجره ردوبدل نمی‌شود.
 */
export function useVardastBridge() {
  const vardast = useHamiHostStore((state) => state.vardast);

  const open = useCallback(() => {
    vardast.open?.();
  }, [vardast]);

  return { available: vardast.available, label: vardast.label || "وردست", open };
}
