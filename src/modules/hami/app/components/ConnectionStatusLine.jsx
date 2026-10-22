import { useEffect, useState } from "react";
import { subscribeConnectionView } from "./ConnectionStatusBar";
import "./ConnectionStatusLine.css";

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
    <span className={`connection-line connection-line--${line.kind}${className ? ` ${className}` : ""}`} role="status" aria-live="polite">
      {line.kind === "connecting" && <span className="connection-line__spinner" aria-hidden="true" />}
      <span className="connection-line__text">{line.text}</span>
      {line.onRetry && (
        <button
          type="button"
          className="connection-line__retry"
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
