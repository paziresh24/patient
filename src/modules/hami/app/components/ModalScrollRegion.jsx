import { useCallback, useEffect, useRef, useState } from "react";
import "./ModalScrollRegion.css";

/**
 * Scrollable modal body with a bottom fade when more content is below.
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
    <div
      className={`modal-scroll-region${moreBelow ? " is-more-below" : ""} ${className}`.trim()}
    >
      <div className="modal-scroll-region__viewport" ref={viewportRef}>
        {children}
      </div>
      <div className="modal-scroll-region__fade" aria-hidden />
    </div>
  );
}
