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
import UserCircle from "@/common/components/icons/userCircle";
import SecuritySafeIcon from "@/common/components/icons/securitySafe";
import ChatIcon from "@/common/components/icons/chat";
import BellIcon from "@/common/components/icons/bell";
import SparkleIcon from "@/common/components/icons/sparkle";
import LogoutIcon from "@/common/components/icons/logout";
import ChevronIcon from "@/common/components/icons/chevron";
import FileIcon from "../icons/FileIcon";
import ClockIcon from "../icons/ClockIcon";
import LockIcon from "../icons/LockIcon";

// Touch/narrow/desktop-split-pane: only the avatar shows (no name, no chevron).
const HIDE_ON_COMPACT =
  "[@media(max-width:768px)]:hidden [@media(hover:none)]:hidden [@media(pointer:coarse)]:hidden [.tickets-sidebar--pane_&]:hidden";
const ITEM_CLASS =
  "box-border flex w-full cursor-pointer items-center gap-3 rounded-xl border-none bg-transparent px-3 py-2.5 text-start font-[inherit] text-[15px] text-slate-900 no-underline transition-colors duration-150 active:bg-black/[0.06] [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-slate-500";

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
        className="header-user__info relative z-[1] flex items-center justify-center gap-1.5 rounded-full border-none bg-transparent px-2 py-1 text-[13px] font-medium text-slate-700 transition-colors duration-200 [-webkit-tap-highlight-color:transparent] touch-manipulation active:bg-black/[0.06] [@media(max-width:768px)]:min-h-10 [@media(max-width:768px)]:min-w-10 [@media(max-width:768px)]:p-1 [@media(hover:none)]:min-h-10 [@media(hover:none)]:min-w-10 [@media(hover:none)]:p-1 [@media(pointer:coarse)]:min-h-10 [@media(pointer:coarse)]:min-w-10 [@media(pointer:coarse)]:p-1 [.tickets-sidebar--pane_&]:min-h-10 [.tickets-sidebar--pane_&]:min-w-10 [.tickets-sidebar--pane_&]:rounded-full [.tickets-sidebar--pane_&]:p-1"
        onClick={toggle}
        onPointerDown={(e) => e.stopPropagation()}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={displayName ? `منوی ${displayName}` : "منوی کاربر"}
      >
        <UserAvatar
          className="header-user__avatar shrink-0 bg-transparent [@media(max-width:768px)]:!size-8 [.tickets-sidebar--pane_&]:!size-8"
          remoteId={remoteId}
          fullName={displayName}
          avatarUrl={remoteId != null ? `https://pic.paziresh24.com/api/image/${remoteId}` : null}
          style={{ width: 28, height: 28, fontSize: 12 }}
          alt=""
        />
        <span className={cn("header-user__name whitespace-nowrap", HIDE_ON_COMPACT)}>{displayName}</span>
        <ChevronIcon
          dir="right"
          className={cn(
            "header-user__icon block h-2.5 w-1.5 opacity-50 transition-transform duration-200",
            HIDE_ON_COMPACT
          )}
          style={{ transform: open ? "rotate(270deg)" : "rotate(90deg)" }}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="header-user__dropdown absolute !left-auto !right-0 [direction:rtl] top-[calc(100%+6px)] z-[10050] inline-grid w-max min-w-[200px] max-w-[min(340px,calc(100vw-24px))] animate-[header-user-dropdown-in_0.14s_ease] overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-card [.chats-shell__list_&]:max-w-[min(260px,calc(100%-12px))] [@media(min-width:769px)]:min-w-[260px]" role="menu">
          <Link
            to="/chat-profile"
            className={ITEM_CLASS}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <UserCircle aria-hidden="true" />
            <span>پروفایل من</span>
          </Link>
          {healthRecordEnabled && remoteId != null && (
            <Link
              to={`/chat-profile/${remoteId}#health-record`}
              className={ITEM_CLASS}
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <FileIcon aria-hidden="true" />
              <span>پرونده‌ی سلامت</span>
            </Link>
          )}
          <Link
            to="/chats/settings/two-factor"
            className={ITEM_CLASS}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <SecuritySafeIcon aria-hidden="true" />
            <span>احراز هویت دو مرحله‌ای</span>
          </Link>
          <Link
            to="/chats/settings/chat"
            className={ITEM_CLASS}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <ChatIcon aria-hidden="true" />
            <span>تنظیمات گفتگو</span>
          </Link>
          <Link
            to="/chats/settings/notifications"
            className={ITEM_CLASS}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <BellIcon aria-hidden="true" />
            <span>تنظیمات اطلاع‌رسانی</span>
          </Link>
          {canManageAssigneeSettings && (
            <Link
              to="/chats/settings/auto-reply"
              className={ITEM_CLASS}
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <ClockIcon aria-hidden="true" />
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
              <SparkleIcon aria-hidden="true" />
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
              <LockIcon aria-hidden="true" />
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
              <SecuritySafeIcon aria-hidden="true" />
              <span>مدیریت Owner Trust</span>
            </Link>
          )}
          <button
            type="button"
            className={cn(ITEM_CLASS, "text-red-500 [&_svg]:!text-red-500 active:bg-red-500/10")}
            onClick={handleLogout}
            role="menuitem"
          >
            <LogoutIcon aria-hidden="true" />
            <span>خروج از حساب</span>
          </button>
        </div>
      )}
    </div>
  );
}

