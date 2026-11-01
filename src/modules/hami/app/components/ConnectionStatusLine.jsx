import { useEffect, useState } from "react";
import { subscribeConnectionView } from "./ConnectionStatusBar";
import Loading from "@/common/components/atom/loading";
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
  const connecting = line.kind === "connecting";
  return (
    <span
      className={cn("connection-line inline-flex min-w-0 items-center gap-1 whitespace-nowrap", className)}
      role="status"
      aria-live="polite"
    >
            {/* the site's dots after the words: they stand for the «…» */}
      <span>{connecting ? line.text.replace("…", "") : line.text}</span>
      {connecting && <Loading width={20} height={20} className="-my-1" />}
      {line.onRetry && (
        <button
          type="button"
          className="relative ms-1 cursor-pointer rounded-full border-none bg-transparent px-1.5 py-0.5 font-[inherit] font-medium text-primary before:absolute before:-inset-x-1 before:-inset-y-2.5 disabled:cursor-progress disabled:opacity-60"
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
