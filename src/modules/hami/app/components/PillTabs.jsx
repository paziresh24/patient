import { useEffect, useLayoutEffect, useRef, useState } from "react";
import cn from "@/common/utils/classNames";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Telegram 13's tabs: a floating capsule 35px tall, a hairline and a soft 3px shadow; a 28px pale
 * pill slides to the chosen tab in 200ms and takes its width. Like its profile tabs the capsule
 * hugs a few tabs and stays centered: stretched, two tabs read as a form control with a huge
 * pill. Too many tabs fill the width and scroll inside.
 * items: [{ id, label, badge? }]
 */
export default function PillTabs({ items, value, onChange, label, className = "" }) {
  const listRef = useRef(null);
  const [pill, setPill] = useState(null);

  useIsoLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return undefined;
    const measure = () => {
      const tab = list.querySelector('[aria-selected="true"]');
      setPill(tab ? { left: tab.offsetLeft, width: tab.offsetWidth } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.querySelectorAll('[role="tab"]').forEach((tab) => observer.observe(tab));
    return () => observer.disconnect();
  }, [value, items]);

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      className={cn(
        "relative mx-auto flex h-[35px] w-fit max-w-full shrink-0 overflow-x-auto rounded-full bg-white p-[3.5px] shadow-[0_0_0_0.36px_rgba(0,0,0,0.04),0_0.5px_3.4px_rgba(0,0,0,0.13)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
      {pill && (
        <span
          aria-hidden
          className="absolute top-[3.5px] h-7 rounded-full bg-primary/10 transition-[left,width] duration-200 ease-out"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {items.map((item) => {
        const on = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange?.(item.id)}
            className={cn(
              "relative flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border-0 bg-transparent px-3.5 text-[14.5px] font-medium transition-colors duration-200 [font-family:inherit]",
              on ? "text-primary" : "text-[#7b8087]",
              on && !pill && "bg-primary/10"
            )}
          >
            {item.label}
            {item.badge ? (
              <span
                className={cn(
                  "min-w-[18px] rounded-full px-1 text-center text-[12px] font-semibold leading-[18px] text-white transition-colors duration-200",
                  on ? "bg-primary/70" : "bg-[#c3c7cc]"
                )}
              >
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
