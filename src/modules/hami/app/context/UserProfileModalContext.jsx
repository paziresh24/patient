/**
 * UserProfileModalContext – باز کردن پروفایل کاربر در یک مودال از هر جای اپ
 */

import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import Modal from "@/common/components/atom/modal";
import UserProfileCard from "../components/UserProfileCard";

/** پس از بستن، محتوا تا پایان انیمیشن بسته‌شدن شیت سایت نگه داشته می‌شود */
const PROFILE_MODAL_CLOSE_MS = 320;

const UserProfileModalContext = createContext(null);

const fallbackUserProfileModal = {
  openProfile: () => {},
  closeProfile: () => {},
  profileUserId: null,
};

export function useUserProfileModal() {
  return useContext(UserProfileModalContext) ?? fallbackUserProfileModal;
}

export function UserProfileModalProvider({ children }) {
  const [profileUserId, setProfileUserId] = useState(null);
  const [profileOptions, setProfileOptions] = useState(null);
  const [phase, setPhase] = useState("closed");
  const closeTimerRef = useRef(null);

  const openProfile = useCallback((userId, options = null) => {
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

  const value = { openProfile, closeProfile, profileUserId };

  const isOpen = profileUserId != null && phase === "open";

  return (
    <UserProfileModalContext.Provider value={value}>
      {children}
      <Modal
        isOpen={isOpen}
        onClose={closeProfile}
        name="user-profile"
        noHeader
        noLine
        fullScreen
        bodyClassName="!p-0 flex min-h-0 flex-col overflow-hidden"
      >
        {profileUserId != null && (
          <div className="flex h-full min-h-0 flex-1 flex-col [&>.user-profile-card]:flex-1" dir="rtl">
            <UserProfileCard
              userId={profileUserId}
              onClose={closeProfile}
              userDisplayName={profileOptions?.userDisplayName}
              avatarUrl={profileOptions?.avatarUrl}
              currentUserRemoteId={profileOptions?.currentUserRemoteId}
              currentTicketId={profileOptions?.currentTicketId ?? null}
            />
          </div>
        )}
      </Modal>
    </UserProfileModalContext.Provider>
  );
}
