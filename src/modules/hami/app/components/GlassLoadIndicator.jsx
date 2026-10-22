import cn from "@/common/utils/classNames";

const SIZE = {
  sm: { box: "h-[34px] w-[34px]", ring: "h-[14px] w-[14px]" },
  md: { box: "h-10 w-10", ring: "h-4 w-4" },
};

/** Textless loading spinner (site style: no glass) — use aria-label for screen readers. */
export default function GlassLoadIndicator({
  className = "",
  size = "sm",
  block = false,
  label = "در حال بارگذاری",
}) {
  const s = SIZE[size] || SIZE.sm;
  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-transparent",
        s.box,
        block && "w-full self-stretch justify-center",
        className
      )}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <span
        className={cn(
          "rounded-full border-2 border-primary/15 border-t-primary animate-[spin_0.75s_linear_infinite]",
          "motion-reduce:animate-none motion-reduce:opacity-90",
          s.ring
        )}
        aria-hidden="true"
      />
    </div>
  );
}
