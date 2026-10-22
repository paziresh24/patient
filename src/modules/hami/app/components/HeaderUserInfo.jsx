import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api/client";
import { invalidateAuthMeCache } from "../api/authMe";
import { invalidateStoriesListCache } from "../api/stories";
import { getAssigneeEligibility } from "../api/assigneeEligibility";
import { useCurrentUser } from "../context/CurrentUserContext";
import UserAvatar from "./UserAvatar";
import { useHealthRecord } from "./healthRecord/useHealthRecord";
import cn from "@/common/utils/classNames";

// Touch/narrow/desktop-split-pane: only the avatar shows (no name, no chevron).
const HIDE_ON_COMPACT =
  "max-[768px]:hidden [@media(hover:none)]:hidden [@media(pointer:coarse)]:hidden [.tickets-sidebar--pane_&]:hidden";
const ITEM_CLASS =
  "flex w-full items-center gap-2 rounded-xl border-none bg-transparent px-[9px] py-2 my-0.5 text-start font-[inherit] text-xs font-medium text-slate-800 no-underline box-border cursor-pointer transition-colors duration-150 hover:bg-primary/10 min-[769px]:gap-2.5 min-[769px]:px-2.5 min-[769px]:py-[9px] min-[769px]:text-[13px] [&_svg]:size-4 [&_svg]:shrink-0";

// User info dropdown in header – simplified version of old front header user section
export default function HeaderUserInfo() {
  const { displayName, remoteId, isAdmin } = useCurrentUser();
  const { enabled: healthRecordEnabled } = useHealthRecord();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const [canManageAssigneeSettings, setCanManageAssigneeSettings] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getAssigneeEligibility()
      .then((d) => {
        if (!cancelled) setCanManageAssigneeSettings(!!d.eligible);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e) => {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    // Defer so the opening tap does not immediately hit the outside listener.
    const timerId = window.setTimeout(() => {
      document.addEventListener("pointerdown", handlePointerDown, true);
    }, 0);

    document.addEventListener("keydown", handleKey);
    return () => {
      window.clearTimeout(timerId);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const toggle = (event) => {
    event?.stopPropagation();
    setOpen((v) => !v);
  };

  const handleLogout = async () => {
    try {
      setOpen(false);
      invalidateAuthMeCache();
      invalidateStoriesListCache();
      try {
        const { unsubscribeFromWebPush } = await import("../push/webPush");
        await unsubscribeFromWebPush();
      } catch {
        // ignore push cleanup errors
      }
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // ignore
    } finally {
      window.location.href = "/";
    }
  };

  return (
    <div className="header-user relative inline-block" ref={wrapperRef}>
      <button
        type="button"
        className="header-user__info relative z-[1] flex items-center justify-center gap-1.5 rounded-full border-none bg-transparent px-2 py-1 text-[13px] font-medium text-slate-600 transition-colors duration-200 [-webkit-tap-highlight-color:transparent] touch-manipulation hover:bg-slate-100 hover:text-primary max-[768px]:min-h-10 max-[768px]:min-w-10 max-[768px]:p-1 [@media(hover:none)]:min-h-10 [@media(hover:none)]:min-w-10 [@media(hover:none)]:p-1 [@media(pointer:coarse)]:min-h-10 [@media(pointer:coarse)]:min-w-10 [@media(pointer:coarse)]:p-1 [.tickets-sidebar--pane_&]:min-h-10 [.tickets-sidebar--pane_&]:min-w-10 [.tickets-sidebar--pane_&]:rounded-full [.tickets-sidebar--pane_&]:p-1"
        onClick={toggle}
        onPointerDown={(e) => e.stopPropagation()}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={displayName ? `منوی ${displayName}` : "منوی کاربر"}
      >
        <UserAvatar
          className="header-user__avatar shrink-0 bg-transparent max-[768px]:!size-8 [.tickets-sidebar--pane_&]:!size-8"
          remoteId={remoteId}
          fullName={displayName}
          avatarUrl={remoteId != null ? `https://pic.paziresh24.com/api/image/${remoteId}` : null}
          style={{ width: 28, height: 28, fontSize: 12 }}
          alt=""
        />
        <span className={cn("header-user__name whitespace-nowrap", HIDE_ON_COMPACT)}>{displayName}</span>
        <svg
          className={cn(
            "header-user__icon block h-2.5 w-1.5 opacity-50 transition-transform duration-200",
            open ? "rotate-[270deg]" : "rotate-90",
            HIDE_ON_COMPACT
          )}
          width="8"
          height="11"
          viewBox="0 0 7 11"
          aria-hidden="true"
        >
          <path
            d="M0.658146 0.39655C0.95104 0.103657 1.42591 0.103657 1.71881 0.39655L6.21881 4.89655C6.5117 5.18944 6.5117 5.66432 6.21881 5.95721L1.71881 10.4572C1.42591 10.7501 0.95104 10.7501 0.658146 10.4572C0.365253 10.1643 0.365253 9.68944 0.658146 9.39655L4.62782 5.42688L0.658146 1.45721C0.365253 1.16432 0.365253 0.689443 0.658146 0.39655Z"
            fill="currentColor"
          />
        </svg>
      </button>
      {open && (
        <div className="header-user__dropdown absolute end-0 [direction:rtl] top-[calc(100%+6px)] z-[10050] inline-grid w-max min-w-[200px] max-w-[min(340px,calc(100vw-24px))] animate-[header-user-dropdown-in_0.14s_ease] overflow-hidden rounded-xl bg-white p-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.14),0_0_0_1px_rgba(0,0,0,0.04)] [.chats-shell__list_&]:max-w-[min(260px,calc(100%-12px))] min-[769px]:min-w-[260px]" role="menu">
          <Link
            to="/chat-profile"
            className={ITEM_CLASS}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"
                fill="currentColor"
              />
            </svg>
            <span>پروفایل من</span>
          </Link>
          {healthRecordEnabled && remoteId != null && (
            <Link
              to={`/chat-profile/${remoteId}#health-record`}
              className={ITEM_CLASS}
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path
                  d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 13h-2v-2H9v-2h2V9h2v2h2v2h-2v2zm0-6V3.5L18.5 9H13z"
                  fill="currentColor"
                />
              </svg>
              <span>پرونده‌ی سلامت</span>
            </Link>
          )}
          <Link
            to="/chats/settings/two-factor"
            className={ITEM_CLASS}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z"
                fill="currentColor"
              />
            </svg>
            <span>احراز هویت دو مرحله‌ای</span>
          </Link>
          <Link
            to="/chats/settings/chat"
            className={ITEM_CLASS}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>تنظیمات گفتگو</span>
          </Link>
          <Link
            to="/chats/settings/notifications"
            className={ITEM_CLASS}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M13.73 21a2 2 0 0 1-3.46 0"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>تنظیمات اطلاع‌رسانی</span>
          </Link>
          {canManageAssigneeSettings && (
            <Link
              to="/chats/settings/auto-reply"
              className={ITEM_CLASS}
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>تنظیمات پاسخ اتوماتیک</span>
            </Link>
          )}
          {canManageAssigneeSettings && (
            <Link
              to="/chats/settings/smart-assistant"
              className={ITEM_CLASS}
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
              </svg>
              <span>تنظیمات دستیار هوشمند</span>
            </Link>
          )}
          {canManageAssigneeSettings && (
            <Link
              to="/chats/settings/chat-lifecycle"
              className={ITEM_CLASS}
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>تنظیمات بستن گفتگو</span>
            </Link>
          )}
          {isAdmin && (
            <Link
              to="/chats/settings/owner-trust"
              className={ITEM_CLASS}
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>مدیریت Owner Trust</span>
            </Link>
          )}
          <button
            type="button"
            className={cn(ITEM_CLASS, "text-red-500 hover:bg-red-500/10")}
            onClick={handleLogout}
            role="menuitem"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M8.90002 7.56023C9.21002 3.96023 11.06 2.49023 15.11 2.49023H15.24C19.71 2.49023 21.5 4.28023 21.5 8.75023V15.2702C21.5 19.7402 19.71 21.5302 15.24 21.5302H15.11C11.09 21.5302 9.24002 20.0802 8.91002 16.5402"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M15 12H3.62"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M5.85 8.65039L2.5 12.0004L5.85 15.3504"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>خروج از حساب</span>
          </button>
        </div>
      )}
    </div>
  );
}

