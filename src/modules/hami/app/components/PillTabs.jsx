import cn from "@/common/utils/classNames";

/**
 * Telegram's tabs: a floating white capsule; the chosen tab sits on a pale accent pill and a count
 * is a small round badge. Too many tabs scroll inside the capsule.
 * items: [{ id, label, badge? }]
 */
export default function PillTabs({ items, value, onChange, label, className = "" }) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full bg-white p-1 shadow-[0_1px_6px_rgba(0,0,0,0.13)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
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
              "flex h-[28px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-0 px-3 text-[14px] font-semibold transition-colors duration-150 [font-family:inherit]",
              on ? "bg-primary/10 text-primary" : "bg-transparent text-[#8a8f96]"
            )}
          >
            {item.label}
            {item.badge ? (
              <span
                className={cn(
                  "min-w-[19px] rounded-full px-1 text-center text-[11.5px] font-semibold leading-[19px] text-white",
                  on ? "bg-primary" : "bg-[#c3c8ce]"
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
