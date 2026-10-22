/**
 * Typing / “assistant is responding” indicator for smart-intake turns.
 */

import classNames from "@/common/utils/classNames";

export default function SmartIntakeTypingIndicator({
  caption = "دستیار در حال پاسخ…",
  className = "",
}) {
  return (
    <div
      className={classNames("my-1 mb-2.5 flex animate-doctor-content-in flex-col items-end justify-end gap-1.5 self-stretch ps-[18%] pe-0", className)}
      role="status"
      aria-live="polite"
      aria-label="دستیار در حال نوشتن پاسخ"
    >
      <div className="flex flex-row-reverse items-end justify-end gap-2">
        <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-primary/[0.22] bg-gradient-to-br from-white/90 to-blue-100/90 text-primary shadow-[0_4px_14px_rgba(56,97,251,0.12)]" aria-hidden>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path
              d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="inline-flex min-h-[42px] items-center justify-center gap-[5px] rounded-[18px] rounded-bl-md border border-primary/[0.16] bg-gradient-to-br from-white/90 to-blue-50/90 px-4 py-3 shadow-[0_8px_22px_rgba(15,23,42,0.06)] backdrop-blur-[10px]">
          <span className="h-[7px] w-[7px] animate-typing-dot rounded-full bg-primary opacity-35" />
          <span className="h-[7px] w-[7px] animate-typing-dot rounded-full bg-primary opacity-35 [animation-delay:0.18s]" />
          <span className="h-[7px] w-[7px] animate-typing-dot rounded-full bg-primary opacity-35 [animation-delay:0.36s]" />
        </div>
      </div>
      <p className="m-0 pe-9 text-xs leading-[1.4] text-slate-500">{caption}</p>
    </div>
  );
}
