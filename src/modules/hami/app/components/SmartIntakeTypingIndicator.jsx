/**
 * Typing / “assistant is responding” indicator for smart-intake turns.
 */

import classNames from "@/common/utils/classNames";
import SparkleIcon from "@/common/components/icons/sparkle";

export default function SmartIntakeTypingIndicator({
  caption = "دستیار در حال پاسخ…",
  className = "",
}) {
  return (
    <div
      className={classNames("my-1 mb-2.5 flex animate-doctor-content-in flex-col items-end justify-end gap-1.5 self-stretch ps-[18%] pe-2.5", className)}
      role="status"
      aria-live="polite"
      aria-label="دستیار در حال نوشتن پاسخ"
    >
      <div className="flex flex-row-reverse items-end justify-end gap-2">
        <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary" aria-hidden>
          <SparkleIcon className="h-4 w-4" />
        </div>
        <div className="inline-flex min-h-[42px] items-center justify-center gap-[5px] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3">
          <span className="h-[7px] w-[7px] animate-typing-dot rounded-full bg-primary opacity-35" />
          <span className="h-[7px] w-[7px] animate-typing-dot rounded-full bg-primary opacity-35 [animation-delay:0.18s]" />
          <span className="h-[7px] w-[7px] animate-typing-dot rounded-full bg-primary opacity-35 [animation-delay:0.36s]" />
        </div>
      </div>
      <p className="m-0 pe-9 text-xs leading-[1.4] text-slate-500">{caption}</p>
    </div>
  );
}
