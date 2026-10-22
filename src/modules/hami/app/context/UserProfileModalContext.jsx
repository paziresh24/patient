/**
 * UserProfileModalContext – باز کردن پروفایل کاربر در یک مودال از هر جای اپ
 */

import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import UserProfileCard from "../components/UserProfileCard";
import "../components/UserProfileModal.css";

const PROFILE_MODAL_CLOSE_MS = 320;

function getProfileModalPortalTarget() {
  return document.getElementById("user-profile-modal-root") || document.body;
}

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
    setPhase("entering");
  }, []);

  const closeProfile = useCallback(() => {
    setPhase((current) => {
      if (current === "closing" || current === "closed") return current;
      return "closing";
    });
  }, []);

  useEffect(() => {
    if (phase !== "entering") return undefined;
    const frame = window.requestAnimationFrame(() => setPhase("open"));
    return () => window.cancelAnimationFrame(frame);
  }, [phase]);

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

  const isVisible = profileUserId != null && phase !== "closed";

  return (
    <UserProfileModalContext.Provider value={value}>
      {children}
      {isVisible &&
        createPortal(
          <div
            className={`user-profile-modal user-profile-modal--${phase}`}
            role="dialog"
            aria-modal="true"
            aria-label="پروفایل کاربر"
            dir="rtl"
            onClick={(e) => e.target === e.currentTarget && closeProfile()}
          >
            <div
              className={`user-profile-modal__content user-profile-modal__content--${phase}`}
              onClick={(e) => e.stopPropagation()}
            >
              <UserProfileCard
                userId={profileUserId}
                onClose={closeProfile}
                userDisplayName={profileOptions?.userDisplayName}
                avatarUrl={profileOptions?.avatarUrl}
                currentUserRemoteId={profileOptions?.currentUserRemoteId}
                currentTicketId={profileOptions?.currentTicketId ?? null}
              />
            </div>
          </div>,
          getProfileModalPortalTarget()
        )}
    </UserProfileModalContext.Provider>
  );
}
