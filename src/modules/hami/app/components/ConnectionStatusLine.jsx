import { useEffect, useState } from "react";
import { subscribeConnectionView } from "./ConnectionStatusBar";
import cn from "@/common/utils/classNames";

/** بعد از این مدت قطعی، «در حال اتصال…» جایش را به «منتظر اتصال…» و «تلاش دوباره» می‌دهد */
const WAITING_AFTER_MS = 10000;

/**
 * وضعیت اتصال به سبک تلگرام: «در حال اتصال…» یا «منتظر اتصال…».
 * null یعنی وصل است و چیزی نشان داده نمی‌شود.
 */
export function useConnectionLine() {
  const [state, setState] = useState({ view: null, retry: null, retrying: false });
  const [since, setSince] = useState(null);
  const [, setTick] = useState(0);

  useEffect(() => subscribeConnectionView(setState), []);

  const variant = state.view?.variant;
  const down = variant === "error" || variant === "connecting" || variant === "offline";

  useEffect(() => {
    if (!down) {
      setSince(null);
      return undefined;
    }
    setSince((prev) => prev ?? Date.now());
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [down]);

  if (!down) return null;
  const longDown = since != null && Date.now() - since >= WAITING_AFTER_MS;
  if (variant === "offline" || (variant === "error" && longDown)) {
    return {
      kind: "waiting",
      text: "منتظر اتصال…",
      onRetry: variant === "error" ? state.retry : null,
      retrying: state.retrying,
    };
  }
  return { kind: "connecting", text: "در حال اتصال…", onRetry: null, retrying: false };
}

export default function ConnectionStatusLine({ line, className = "" }) {
  if (!line) return null;
  return (
    <span
      className={cn(
        "connection-line inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap font-normal text-slate-500",
        // `connection-line--title`: بالای فهرست گفتگوها، جای عنوان «پیام‌ها» (TicketsSidebar)
        "[&.connection-line--title]:text-base [&.connection-line--title]:font-medium [&.connection-line--title_.connection-line__spinner]:h-[13px] [&.connection-line--title_.connection-line__spinner]:w-[13px]",
        className
      )}
      role="status"
      aria-live="polite"
    >
      {line.kind === "connecting" && (
        <span
          className="connection-line__spinner h-2.5 w-2.5 flex-none rounded-full border-[1.6px] border-current border-t-transparent animate-[spin_0.9s_linear_infinite] motion-reduce:animate-[spin_2.4s_linear_infinite]"
          aria-hidden="true"
        />
      )}
      <span>{line.text}</span>
      {line.onRetry && (
        <button
          type="button"
          className="ms-1 cursor-pointer rounded-full border-none bg-transparent px-1.5 py-0.5 font-[inherit] font-medium text-primary disabled:cursor-progress disabled:opacity-60"
          onClick={(e) => {
            e.stopPropagation();
            line.onRetry();
          }}
          disabled={line.retrying}
        >
          تلاش دوباره
        </button>
      )}
    </span>
  );
}
