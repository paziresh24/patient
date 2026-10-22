import { useCallback, useEffect, useRef, useState } from "react";
import cn from "@/common/utils/classNames";

/**
 * Scrollable modal body (hairline bottom edge while more content is below).
 * Pair with a sticky/footer action bar outside this region.
 */
export default function ModalScrollRegion({ children, className = "" }) {
  const viewportRef = useRef(null);
  const [moreBelow, setMoreBelow] = useState(false);

  const sync = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    setMoreBelow(el.scrollHeight - el.clientHeight - el.scrollTop > 12);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const ro = new ResizeObserver(sync);
    ro.observe(el);
    for (const child of el.children) ro.observe(child);

    const mo = new MutationObserver(() => {
      for (const child of el.children) ro.observe(child);
      sync();
    });
    mo.observe(el, { childList: true, subtree: true, characterData: true });

    el.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    sync();

    return () => {
      ro.disconnect();
      mo.disconnect();
      el.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [sync]);

  return (
    <div className={cn("relative flex min-h-0 flex-auto flex-col border-b transition-colors duration-200", moreBelow ? "border-slate-100" : "border-transparent", className)}>
      {/* modal-scroll-region__viewport: marker, styled from shared sheet rules (app-sheet-modal.css, healthRecordPage.css) */}
      <div
        className="modal-scroll-region__viewport min-h-0 flex-auto overflow-y-auto overflow-x-hidden overscroll-contain [-webkit-overflow-scrolling:touch] [scrollbar-gutter:stable]"
        ref={viewportRef}
      >
        {children}
      </div>
    </div>
  );
}
