import cn from "@/common/utils/classNames";

const SIZE = {
  sm: { box: "h-[34px] w-[34px]", ring: "h-[14px] w-[14px]" },
  md: { box: "h-10 w-10", ring: "h-4 w-4" },
};

/** Textless liquid-glass loading pill — use aria-label for screen readers. */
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
        "inline-flex shrink-0 items-center justify-center rounded-full border backdrop-blur-[12px] backdrop-saturate-[1.1]",
        "shadow-[0_2px_12px_rgba(56,97,251,0.08),inset_0_1px_0_rgba(255,255,255,0.72)]",
        "[background:var(--chat-glass-bg,linear-gradient(145deg,rgba(255,255,255,0.92),rgba(236,246,255,0.84)))]",
        "[border-color:var(--chat-glass-border,rgba(255,255,255,0.48))]",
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
