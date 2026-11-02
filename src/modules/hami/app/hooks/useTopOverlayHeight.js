import { useLayoutEffect, useRef, useState } from "react";

/** بلندیِ سرصفحه‌ی شناور، برای فاصله‌ی بالای محتوای زیرش (همان --top-overlay-height در ChatPage). */
export function useTopOverlayHeight(initial = 72) {
  const ref = useRef(null);
  const [height, setHeight] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => setHeight(el.offsetHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, height];
}
