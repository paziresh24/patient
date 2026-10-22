import { fromBrowserPath } from "../utils/hamiPaths";
/**
 * قبل از نمایش هر محتوایی، session را بررسی می‌کند.
 * اگر در localStorage کش لیست تیکت یا دیتای تیکت باشد، بدون انتظار برای پاسخ can-participate
 * همان لحظه children رندر می‌شود؛ همزمان در پس‌زمینه نشست چک می‌شود.
 * اگر 401 برگردد → مودال ورود با شماره موبایل (Gozargah).
 * اگر 403 با needTwoFa برگردد → فرم وارد کردن کد TOTP نمایش داده می‌شود.
 */
import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { getApiUrl, NEED_LOGIN_EVENT } from "../api/client";
import { shouldInstantBootFromLocalTicketCache } from "../utils/ticketsSidebarLocalCache";
import { isPublicStoryViewerPath } from "../utils/storyPublicAccess";
import TwoFaVerifyForm from "./TwoFaVerifyForm";
import LoginModal from "./LoginModal";
import { notifyBootShellReady } from "../utils/bootShell";
import { useViewportHeight } from "../hooks/useViewportHeight";

function readInstantBootFromTicketCache() {
  if (typeof window === "undefined") return false;
  return shouldInstantBootFromLocalTicketCache();
}

export default function AuthGate({ children }) {
  useViewportHeight();
  const location = useLocation();
  const publicStoryViewer = isPublicStoryViewerPath(location.pathname);

  const [sessionChecked, setSessionChecked] = useState(
    () =>
      readInstantBootFromTicketCache() ||
      isPublicStoryViewerPath(typeof window !== "undefined" ? fromBrowserPath(window.location.pathname) : "")
  );
  const [sessionOk, setSessionOk] = useState(
    () =>
      readInstantBootFromTicketCache() ||
      isPublicStoryViewerPath(typeof window !== "undefined" ? fromBrowserPath(window.location.pathname) : "")
  );
  const [needTwoFa, setNeedTwoFa] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);

  useEffect(() => {
    const onNeedLogin = () => {
      if (isPublicStoryViewerPath(fromBrowserPath(window.location.pathname))) return;
      setSessionOk(false);
      setNeedLogin(true);
      setSessionChecked(true);
      notifyBootShellReady();
    };
    window.addEventListener(NEED_LOGIN_EVENT, onNeedLogin);
    return () => window.removeEventListener(NEED_LOGIN_EVENT, onNeedLogin);
  }, []);

  useEffect(() => {
    if (publicStoryViewer) {
      setSessionChecked(true);
      setSessionOk(true);
      setNeedLogin(false);
      notifyBootShellReady();
      return;
    }

    let cancelled = false;
    fetch(getApiUrl("/permissions/can-participate"), { credentials: "include" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setSessionOk(false);
          setNeedLogin(true);
          setSessionChecked(true);
          notifyBootShellReady();
          return;
        }
        if (res.status === 403) {
          const data = await res.clone().json().catch(() => ({}));
          if (data && data.needTwoFa === true) {
            setNeedTwoFa(true);
            setSessionOk(false);
            setSessionChecked(true);
            notifyBootShellReady();
            return;
          }
        }
        setSessionOk(true);
        setSessionChecked(true);
        notifyBootShellReady();
      })
      .catch(() => {
        if (cancelled) return;
        setSessionOk(true);
        setSessionChecked(true);
        notifyBootShellReady();
      });
    return () => {
      cancelled = true;
    };
  }, [publicStoryViewer]);

  if (needTwoFa && !publicStoryViewer) {
    return <TwoFaVerifyForm onSuccess={() => window.location.reload()} />;
  }
  /* HTML #boot-loader همان shell را نشان می‌دهد تا React آماده شود */
  if (!sessionChecked) return null;

  if (needLogin && !publicStoryViewer) {
    return (
      <>
        {sessionOk && (
          <div className="pointer-events-none select-none opacity-[0.72] saturate-[0.88] transition-[opacity,filter] duration-200" aria-hidden="true">
            {children}
          </div>
        )}
        <LoginModal onSuccess={() => window.location.reload()} />
      </>
    );
  }

  return children;
}
