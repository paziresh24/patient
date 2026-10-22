import { useLayoutEffect, useRef, useState } from "react";

/**
 * متن پیام پذیرش۲۴ در حالت جمع‌شده (سه خط). «جزئیات بیشتر» فقط وقتی می‌آید که متن
 * واقعاً از ارتفاع جمع‌شده بیرون بزند (scrollHeight > clientHeight)، نه از روی تعداد حرف.
 * بعد از بار شدن فونت و با هر تغییر اندازه دوباره سنجیده می‌شود.
 */
// سه خط اول با محوشدن انتها؛ وقتی متن جا می‌شود ماسک برداشته می‌شود
const CLAMP =
  "block max-h-[4.9em] overflow-hidden [-webkit-mask-image:linear-gradient(to_bottom,#000_60%,transparent)] [mask-image:linear-gradient(to_bottom,#000_60%,transparent)]";
const CLAMP_FITS = "block max-h-[4.9em] overflow-hidden";

export default function P24Collapsible({ children, as: Tag = "div" }) {
  const ref = useRef(null);
  const [overflows, setOverflows] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || expanded) return undefined;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    let alive = true;
    try {
      document.fonts?.ready?.then(() => alive && measure());
    } catch {
      // ignore
    }
    return () => {
      alive = false;
      ro?.disconnect();
    };
  }, [expanded, children]);

  const clamped = !expanded;
  return (
    <>
      <Tag ref={ref} className={clamped ? (overflows ? CLAMP : CLAMP_FITS) : undefined}>
        {children}
      </Tag>
      {overflows ? (
        <button
          type="button"
          className="mt-1 block cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-primary"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          aria-expanded={expanded}
        >
          {expanded ? "بستن" : "جزئیات بیشتر"}
        </button>
      ) : null}
    </>
  );
}
