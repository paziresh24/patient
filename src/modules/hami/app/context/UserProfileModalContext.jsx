/**
 * UserProfileModalContext – باز کردن پروفایل کاربر از هر جای اپ: در موبایل یک صفحهٔ کامل روی همان
 * صفحه (گفت‌وگوی زیرش بازنشانی نمی‌شود، برگشت گوشی می‌بندد)، در دسکتاپ مودال.
 */

import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { canUse } from "../support/capabilities";
import { createPortal } from "react-dom";
import Modal from "@/common/components/atom/modal";
import useResponsive from "@/common/hooks/useResponsive";
import useSheetHistory from "@/common/hooks/useSheetHistory";
import cn from "@/common/utils/classNames";
import UserProfileCard from "../components/UserProfileCard";

/** پس از بستن، محتوا تا پایان انیمیشن بسته‌شدن شیت سایت نگه داشته می‌شود */
const PROFILE_MODAL_CLOSE_MS = 320;

const UserProfileModalContext = createContext(null);

const fallbackUserProfileModal = {
  openProfile: () => {},
  closeProfile: () => {},
  profileUserId: null,
  extraSlot: null,
};

export function useUserProfileModal() {
  return useContext(UserProfileModalContext) ?? fallbackUserProfileModal;
}

/** Pushed like a Telegram page: slides in from the back arrow's side, under the site's sheets. */
function ProfilePage({ open, onClose, children }) {
  const [shown, setShown] = useState(false);
  useSheetHistory(open, onClose, "user-profile");

  useEffect(() => {
    if (!open) {
      setShown(false);
      return undefined;
    }
    let inner;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setShown(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [open]);

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-[950] flex flex-col overflow-hidden bg-[#F2F2F2] transition-transform duration-[240ms] ease-out",
        shown ? "translate-x-0" : "-translate-x-full"
      )}
    >
      {children}
    </div>,
    document.body
  );
}

export function UserProfileModalProvider({ children }) {
  const { isMobile } = useResponsive();
  const [profileUserId, setProfileUserId] = useState(null);
  const [profileOptions, setProfileOptions] = useState(null);
  const [phase, setPhase] = useState("closed");
  // A place inside the open profile for what its opener adds (the chat fills in the appointment).
  const [extraSlot, setExtraSlot] = useState(null);
  const closeTimerRef = useRef(null);

  const openProfile = useCallback((userId, options = null) => {
    if (!canUse("userProfile")) return; // support: a person is not a Hami profile
    if (userId == null) return;
    const numericId = Number(userId);
    if (!Number.isFinite(numericId) || numericId <= 0) return;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setProfileUserId(numericId);
    setProfileOptions(options || null);
    setPhase("open");
  }, []);

  const closeProfile = useCallback(() => {
    setPhase((current) => {
      if (current === "closing" || current === "closed") return current;
      return "closing";
    });
  }, []);

  useEffect(() => {
    if (phase !== "closing") return undefined;
    closeTimerRef.current = window.setTimeout(() => {
      setProfileUserId(null);
      setProfileOptions(null);
      setPhase("closed");
      closeTimerRef.current = null;
    }, PROFILE_MODAL_CLOSE_MS);
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [phase]);

  useEffect(
    () => () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    },
    []
  );

  useEffect(() => {
    if (profileUserId == null || phase === "closing" || phase === "closed") return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeProfile();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [profileUserId, phase, closeProfile]);

  const value = { openProfile, closeProfile, profileUserId, extraSlot };

  const isOpen = profileUserId != null && phase === "open";

  const card = profileUserId != null && (
    <div className="flex h-full min-h-0 flex-1 flex-col [&>.user-profile-card]:flex-1" dir="rtl">
      <UserProfileCard
        userId={profileUserId}
        onClose={closeProfile}
        userDisplayName={profileOptions?.userDisplayName}
        avatarUrl={profileOptions?.avatarUrl}
        currentUserRemoteId={profileOptions?.currentUserRemoteId}
        currentTicketId={profileOptions?.currentTicketId ?? null}
        extraRef={setExtraSlot}
      />
    </div>
  );

  return (
    <UserProfileModalContext.Provider value={value}>
      {children}
      {isMobile ? (
        profileUserId != null && (
          <ProfilePage open={isOpen} onClose={closeProfile}>
            {card}
          </ProfilePage>
        )
      ) : (
        <Modal
          isOpen={isOpen}
          onClose={closeProfile}
          name="user-profile"
          noHeader
          noLine
          fullScreen
          bodyClassName="!p-0 flex min-h-0 flex-col overflow-hidden"
        >
          {card}
        </Modal>
      )}
    </UserProfileModalContext.Provider>
  );
}
