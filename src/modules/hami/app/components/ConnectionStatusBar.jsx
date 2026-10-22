import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import {
  getConnectionStatus,
  requestReconnect,
  subscribeToConnectionRestored,
  subscribeToConnectionStatus,
  subscribeToConnectionSyncing,
} from "../api/wsShared";
import cn from "@/common/utils/classNames";

const VARIANT_STYLES = {
  offline: {
    bar: "border-red-200/55 text-red-700 [background:linear-gradient(145deg,rgba(255,251,251,0.94),rgba(254,226,226,0.82))] shadow-[0_4px_18px_rgba(239,68,68,0.12),inset_0_1px_0_rgba(255,255,255,0.65)]",
    dot: "bg-red-500",
  },
  error: {
    bar: "border-red-200/55 text-red-700 [background:linear-gradient(145deg,rgba(255,251,251,0.94),rgba(254,226,226,0.82))] shadow-[0_4px_18px_rgba(239,68,68,0.12),inset_0_1px_0_rgba(255,255,255,0.65)]",
    dot: "bg-red-500",
  },
  connecting: {
    bar: "border-yellow-300/45 text-yellow-700 [background:linear-gradient(145deg,rgba(255,253,245,0.94),rgba(254,249,195,0.82))] shadow-[0_4px_18px_rgba(234,179,8,0.12),inset_0_1px_0_rgba(255,255,255,0.65)]",
    dot: "bg-yellow-600",
  },
  success: {
    bar: "border-green-300/45 text-green-700 [background:linear-gradient(145deg,rgba(247,254,249,0.94),rgba(220,252,231,0.82))] shadow-[0_4px_18px_rgba(34,197,94,0.12),inset_0_1px_0_rgba(255,255,255,0.65)]",
    dot: "bg-green-600",
  },
};

const SUCCESS_VISIBLE_MS = 2800;
const AUTO_RETRY_INITIAL_MS = 5000;
const AUTO_RETRY_MAX_MS = 60000;
const RETRY_CONNECT_TIMEOUT_MS = 5000;

// وضعیت اتصال برای «خط وضعیت» به سبک تلگرام (سرِ گفتگو و بالای فهرست)، به‌جای نوار قرمز
let sharedConnection = { view: null, retry: null, retrying: false };
const connectionListeners = new Set();
function publishConnection(next) {
  sharedConnection = next;
  connectionListeners.forEach((fn) => fn(next));
}
export function subscribeConnectionView(fn) {
  connectionListeners.add(fn);
  fn(sharedConnection);
  return () => connectionListeners.delete(fn);
}

function getAutoRetryDelayMs(failCount) {
  const exponent = Math.max(0, Number(failCount) || 0);
  return Math.min(AUTO_RETRY_MAX_MS, AUTO_RETRY_INITIAL_MS * 2 ** exponent);
}

function resolveBarView({
  online,
  wsStatus,
  syncing,
  retrying,
  showSuccess,
  hadDisconnect,
  retryCountdownSec,
  disconnected,
}) {
  if (showSuccess) {
    return {
      variant: "success",
      message: "اتصال برقرار شد",
      showRetry: false,
      loading: false,
    };
  }

  if (!online) {
    return {
      variant: "offline",
      message: "📡 حالت آفلاین — برای دسترسی کامل نیاز به اتصال اینترنت دارید",
      showRetry: false,
      loading: false,
    };
  }

  const isConnecting = !disconnected && (retrying || syncing || wsStatus.state === "connecting");
  if (isConnecting && (hadDisconnect || retrying || syncing)) {
    return {
      variant: "connecting",
      message:
        syncing && wsStatus.state === "connected"
          ? "در حال همگام‌سازی پیام‌ها..."
          : "در حال اتصال...",
      showRetry: false,
      loading: true,
    };
  }

  if (disconnected) {
    const countdownSuffix =
      retryCountdownSec > 0 && !retrying
        ? ` — تلاش بعدی ${retryCountdownSec}ث`
        : "";
    return {
      variant: "error",
      message: `ارتباط قطع شده${countdownSuffix}`,
      showRetry: true,
      loading: false,
    };
  }

  return null;
}

/**
 * @param {'fixed' | 'inline'} placement — fixed: global toast (WS errors only); inline: in-page slot
 * @param {'offline' | null} showOnly — when set, only render for that variant
 */
export default function ConnectionStatusBar({ placement = "fixed", showOnly = null }) {
  const online = useOnlineStatus();
  const [wsStatus, setWsStatus] = useState(() => getConnectionStatus());
  const [syncing, setSyncing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [autoRetryFailCount, setAutoRetryFailCount] = useState(0);
  const [autoRetrySchedule, setAutoRetrySchedule] = useState(null);
  const [retryCountdownSec, setRetryCountdownSec] = useState(0);
  const [forceDisconnected, setForceDisconnected] = useState(false);
  const hadDisconnectRef = useRef(false);
  const prevWsStateRef = useRef(wsStatus.state);
  const autoRetryTimerRef = useRef(null);
  const retryAttemptTimerRef = useRef(null);

  const clearAutoRetryTimer = useCallback(() => {
    if (autoRetryTimerRef.current != null) {
      window.clearTimeout(autoRetryTimerRef.current);
      autoRetryTimerRef.current = null;
    }
    setAutoRetrySchedule(null);
    setRetryCountdownSec(0);
  }, []);

  const clearRetryAttemptTimer = useCallback(() => {
    if (retryAttemptTimerRef.current != null) {
      window.clearTimeout(retryAttemptTimerRef.current);
      retryAttemptTimerRef.current = null;
    }
  }, []);

  const startRetryAttempt = useCallback(() => {
    clearRetryAttemptTimer();
    setForceDisconnected(false);
    setRetrying(true);
    setShowSuccess(false);
    requestReconnect();

    retryAttemptTimerRef.current = window.setTimeout(() => {
      retryAttemptTimerRef.current = null;
      setRetrying(false);
      setForceDisconnected(true);
      setAutoRetryFailCount((count) => count + 1);
    }, RETRY_CONNECT_TIMEOUT_MS);
  }, [clearRetryAttemptTimer]);

  const isWsDisconnected =
    forceDisconnected || wsStatus.state === "closed" || wsStatus.state === "error";
  const shouldAutoRetry = online && isWsDisconnected && !syncing;

  useEffect(() => {
    return subscribeToConnectionStatus(setWsStatus);
  }, []);

  useEffect(() => {
    return subscribeToConnectionSyncing(setSyncing);
  }, []);

  useEffect(() => {
    if (wsStatus.state === "closed" || wsStatus.state === "error") {
      hadDisconnectRef.current = true;
    }
  }, [wsStatus.state]);

  useEffect(() => {
    const prev = prevWsStateRef.current;
    prevWsStateRef.current = wsStatus.state;

    if (wsStatus.state === "connected") {
      clearRetryAttemptTimer();
      setRetrying(false);
      setAutoRetryFailCount(0);
      setForceDisconnected(false);
    }

    if (prev === "connecting" && (wsStatus.state === "closed" || wsStatus.state === "error")) {
      clearRetryAttemptTimer();
      setRetrying(false);
      setForceDisconnected(false);
      if (!forceDisconnected) {
        setAutoRetryFailCount((count) => count + 1);
      }
    }

    if (
      wsStatus.state === "connected" &&
      hadDisconnectRef.current &&
      (prev === "closed" || prev === "error" || prev === "connecting")
    ) {
      hadDisconnectRef.current = false;
      setShowSuccess(true);
    }
  }, [wsStatus.state, forceDisconnected, clearRetryAttemptTimer]);

  useEffect(() => {
    return subscribeToConnectionRestored(() => {
      clearRetryAttemptTimer();
      setRetrying(false);
      setForceDisconnected(false);
      setShowSuccess(true);
    });
  }, [clearRetryAttemptTimer]);

  useEffect(() => {
    if (!showSuccess) return undefined;
    const timerId = window.setTimeout(() => setShowSuccess(false), SUCCESS_VISIBLE_MS);
    return () => window.clearTimeout(timerId);
  }, [showSuccess]);

  useEffect(() => {
    if (!shouldAutoRetry || showSuccess) {
      clearAutoRetryTimer();
      return undefined;
    }

    if (retrying || wsStatus.state === "connecting" || autoRetryTimerRef.current != null) {
      return undefined;
    }

    const delayMs = getAutoRetryDelayMs(autoRetryFailCount);
    const deadline = Date.now() + delayMs;
    setAutoRetrySchedule({ deadline });
    setRetryCountdownSec(Math.ceil(delayMs / 1000));

    autoRetryTimerRef.current = window.setTimeout(() => {
      autoRetryTimerRef.current = null;
      setAutoRetrySchedule(null);
      setRetryCountdownSec(0);
      startRetryAttempt();
    }, delayMs);

    return clearAutoRetryTimer;
  }, [
    shouldAutoRetry,
    showSuccess,
    retrying,
    wsStatus.state,
    autoRetryFailCount,
    clearAutoRetryTimer,
    startRetryAttempt,
  ]);

  useEffect(
    () => () => {
      clearAutoRetryTimer();
      clearRetryAttemptTimer();
    },
    [clearAutoRetryTimer, clearRetryAttemptTimer]
  );

  useEffect(() => {
    if (!autoRetrySchedule) {
      setRetryCountdownSec(0);
      return undefined;
    }

    const tick = () => {
      const remainingMs = autoRetrySchedule.deadline - Date.now();
      const sec = Math.max(0, Math.ceil(remainingMs / 1000));
      setRetryCountdownSec(sec);
    };

    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [autoRetrySchedule]);

  const view = useMemo(
    () =>
      resolveBarView({
        online,
        wsStatus,
        syncing,
        retrying,
        showSuccess,
        hadDisconnect: hadDisconnectRef.current,
        retryCountdownSec,
        disconnected: isWsDisconnected,
      }),
    [online, wsStatus, syncing, retrying, showSuccess, retryCountdownSec, isWsDisconnected]
  );

  const handleRetry = useCallback(() => {
    clearAutoRetryTimer();
    setAutoRetryFailCount(0);
    startRetryAttempt();
  }, [clearAutoRetryTimer, startRetryAttempt]);

  useEffect(() => {
    if (placement !== "fixed") return;
    publishConnection({ view, retry: handleRetry, retrying });
  }, [placement, view, handleRetry, retrying]);

  // طرح تلگرامی: نوار قرمزِ شناور دیگر نشان داده نمی‌شود؛ وضعیت در سرِ صفحه‌ها می‌آید
  if (placement === "fixed") return null;
  if (!view) return null;
  if (showOnly != null && view.variant !== showOnly) return null;
  if (placement === "fixed" && view.variant === "offline") return null;

  const styles = VARIANT_STYLES[view.variant] || VARIANT_STYLES.connecting;
  const isFixed = placement === "fixed";

  return (
    <div
      className={cn(
        "box-border flex min-h-9 items-center justify-center gap-2 rounded-full border px-3.5 py-2 text-[0.8125rem] font-semibold leading-[1.35]",
        styles.bar,
        isFixed
          ? "motion-slide-down fixed inset-x-3 top-[max(10px,env(safe-area-inset-top))] z-[100200] mx-auto w-fit max-w-[min(560px,calc(100%-24px))] will-change-[transform,opacity] backdrop-blur-[14px] max-[480px]:inset-x-2.5 max-[480px]:max-w-[calc(100%-20px)] max-[480px]:px-3 max-[480px]:py-[7px] max-[480px]:text-xs"
          : "static m-0 w-full max-w-none justify-start rounded-[var(--chat-glass-radius,12px)] text-start [.tickets-sidebar__list-top>&]:mx-2.5 [.tickets-sidebar__list-top>&]:mb-1.5 [.tickets-sidebar__list-top>&]:shrink-0 [.chat-page__compose_&]:pointer-events-auto [.chat-page__compose_&]:shrink-0"
      )}
      role="status"
      aria-live="polite"
    >
      <span
        className={cn(
          "shrink-0 rounded-full",
          view.loading
            ? "h-3.5 w-3.5 border-2 border-current border-t-transparent bg-transparent animate-[spin_0.7s_linear_infinite]"
            : cn("h-2 w-2", styles.dot)
        )}
        aria-hidden="true"
      />
      <span className="min-w-0 text-center">{view.message}</span>
      {view.showRetry && (
        <button
          type="button"
          className={cn(
            "ms-0.5 shrink-0 cursor-pointer rounded-full border border-white/45 bg-white/35 px-[11px] py-1 font-[inherit] text-[0.72rem] font-bold text-inherit backdrop-blur-[8px] transition-[background-color,transform] duration-150",
            "enabled:hover:bg-white/55 enabled:active:scale-[0.97] disabled:cursor-default",
            retrying && "border-transparent bg-white/45"
          )}
          onClick={handleRetry}
          disabled={retrying}
          aria-busy={retrying || undefined}
        >
          {retrying ? "در حال اتصال..." : "تلاش دوباره"}
        </button>
      )}
    </div>
  );
}
