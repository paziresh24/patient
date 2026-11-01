import { fromBrowserPath } from "../utils/hamiPaths";
/**
 * قبل از نمایش هر محتوایی، session را بررسی می‌کند.
 * اگر در localStorage کش لیست تیکت یا دیتای تیکت باشد، بدون انتظار برای پاسخ can-participate
 * همان لحظه children رندر می‌شود؛ همزمان در پس‌زمینه نشست چک می‌شود.
 * اگر 401 برگردد → شیت ورود خود سایت (نشست حامی همان کوکی ورود پذیرش۲۴ است؛ ورود جدا ندارد).
 * اگر 403 با needTwoFa برگردد → فرم وارد کردن کد TOTP نمایش داده می‌شود.
 */
import { useState, useEffect, useCallback } from "react";
import { useLocation } from "../router";
import { NEED_LOGIN_EVENT } from "../api/client";
import { shouldInstantBootFromLocalTicketCache } from "../utils/ticketsSidebarLocalCache";
import { isPublicStoryViewerPath } from "../utils/storyPublicAccess";
import TwoFaVerifyForm from "./TwoFaVerifyForm";
import { useLoginModalContext } from "@/modules/login/context/loginModal";
import Button from "@/common/components/atom/button";
import { getSessionCheck } from "../boot";
import { RouteChatsSkeleton } from "../../components/nativeChatsSkeleton";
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
    // started with the page (app/boot.js), so usually already answered by now
    getSessionCheck()
      .then(({ status, needTwoFa: twoFa }) => {
        if (cancelled) return;
        if (status === 401) {
          setSessionOk(false);
          setNeedLogin(true);
          setSessionChecked(true);
          notifyBootShellReady();
          return;
        }
        if (status === 403) {
          if (twoFa) {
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
      });
    return () => {
      cancelled = true;
    };
  }, [publicStoryViewer]);

  if (needTwoFa && !publicStoryViewer) {
    return <TwoFaVerifyForm onSuccess={() => window.location.reload()} />;
  }
  // the same first frame as the page's own, not a blank screen, while the session is checked
  if (!sessionChecked) return <RouteChatsSkeleton />;

  if (needLogin && !publicStoryViewer) {
    return (
      <>
        {sessionOk && (
          <div className="pointer-events-none select-none opacity-[0.72] saturate-[0.88] transition-[opacity,filter] duration-200" aria-hidden="true">
            {children}
          </div>
        )}
        <SiteLogin />
      </>
    );
  }

  return children;
}

/** the site's own login sheet; after login the page reloads so the messenger picks up the new session */
function SiteLogin() {
  const { handleOpenLoginModal } = useLoginModalContext();
  const open = useCallback(() => {
    handleOpenLoginModal({ state: true, postLogin: () => window.location.reload() });
  }, [handleOpenLoginModal]);
  useEffect(() => {
    open();
  }, [open]);
  return (
    <div className="fixed inset-x-0 bottom-0 z-[5] flex justify-center p-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
      <Button className="w-full max-w-sm" onClick={open}>
        ورود برای دیدن گفت‌وگوها
      </Button>
    </div>
  );
}
