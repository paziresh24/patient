/**
 * UserProfileCard – نمایش پروفایل کاربر؛ هیروی تمام‌عرض + بخش‌های اطلاعات
 */

import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { usePresence } from "../context/PresenceContext";
import { getUserProfile } from "../api/profile";
import { pazireshProfileAvatarUrl } from "../utils/pazireshAvatarUrl";
import { useQuickChatUserOpener } from "../hooks/useQuickChatUserOpener";
import ProfileHeroShell, { ProfileHeroAction, ProfileHeroActionLink, ProfileHeroGlassButton } from "./ProfileHeroShell";
import ProfileShareButton from "./ProfileShareButton";
import QuickChatIcon from "./QuickChatIcon";
import QuickChatRecentChoiceModal from "./QuickChatRecentChoiceModal";
import UserProfileChatsList from "./UserProfileChatsList";
import HealthRecordProfileSection from "./healthRecord/HealthRecordProfileSection";
import "./UserProfileCard.css";
import "./ProfilePage.css";
import { toUserMessage } from "../utils/userMessage";

export default function UserProfileCard({
  userId,
  onClose,
  userDisplayName: userDisplayNameProp,
  avatarUrl: avatarUrlProp,
  currentUserRemoteId,
  currentTicketId = null,
  layout = "modal",
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [profile, setProfile] = useState(null);
  const [userDisplayName, setUserDisplayName] = useState(userDisplayNameProp ?? "کاربر");
  const [longExpanded, setLongExpanded] = useState(false);
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [sharedTickets, setSharedTickets] = useState([]);

  const {
    quickChatChoice,
    setQuickChatChoice,
    quickChatCreating,
    quickChatBusyUserId,
    handleOpenQuickChatUser,
    handleQuickChatCreateAndOpen,
    handleContinueRecentChat,
  } = useQuickChatUserOpener({ onAfterNavigate: onClose });

  const presence = usePresence();
  const isOnline = presence?.isOnline ?? (() => false);
  const isCurrentUser =
    currentUserRemoteId != null && userId != null && Number(userId) === Number(currentUserRemoteId);

  useEffect(() => {
    if (userDisplayNameProp != null) setUserDisplayName(userDisplayNameProp);
  }, [userDisplayNameProp]);

  useEffect(() => {
    if (userId == null) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    getUserProfile(userId)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch((e) => {
        if (!cancelled) setError(toUserMessage(e?.message, "خطا در بارگذاری پروفایل"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const resolvedAvatarUrl = useMemo(() => {
    if (avatarUrlProp) return avatarUrlProp;
    return userId != null ? pazireshProfileAvatarUrl(userId) : null;
  }, [avatarUrlProp, userId]);

  if (userId == null) return null;

  const short = profile?.short_description ?? "";
  const long = profile?.long_description ?? "";
  const tags = Array.isArray(profile?.tags) ? profile.tags : [];
  const links = Array.isArray(profile?.links) ? profile.links : [];

  const shortText = short.trim();
  const longText = long.trim();
  const displayTags = tags.filter((tag) => {
    const value = String(tag || "").trim();
    return value && value !== shortText;
  });
  const primaryLink = links.find((link) => (link?.url || "").trim());
  const visibleTags = tagsExpanded ? displayTags : displayTags.slice(0, 6);
  const hasBio = Boolean(longText);
  const linkLabel = primaryLink?.label?.trim() || "مشاهده لینک";
  const quickChatEnabled = !!profile?.quick_chat_enabled;
  const messagingBlocked = !!profile?.block_status?.is_blocked;
  const isQuickChatLoading =
    quickChatBusyUserId != null && Number(quickChatBusyUserId) === Number(userId);
  const quickChatUser = useMemo(
    () => ({
      remote_id: userId,
      full_name: userDisplayName,
      name: userDisplayName,
    }),
    [userId, userDisplayName]
  );

  const heroSubtitle = loading
    ? "در حال بارگذاری..."
    : shortText || (isOnline(userId) ? "آنلاین" : "کاربر");

  const heroActions = [];
  if (!loading && !isCurrentUser && quickChatEnabled && !messagingBlocked) {
    heroActions.push(
      <ProfileHeroAction
        key="quick-chat"
        variant="primary"
        label={isQuickChatLoading ? "بررسی..." : "گفتگوی سریع"}
        disabled={isQuickChatLoading || quickChatCreating}
        onClick={() => handleOpenQuickChatUser(quickChatUser, { tickets: sharedTickets })}
        icon={
          isQuickChatLoading ? (
            <span className="profile-hero__action-spinner" aria-hidden />
          ) : (
            <QuickChatIcon size={15} />
          )
        }
      />
    );
  }
  if (!loading && primaryLink) {
    heroActions.push(
      <ProfileHeroActionLink
        key="primary-link"
        href={primaryLink.url}
        label={linkLabel}
        title={linkLabel}
        icon={
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        }
      />
    );
  }
  heroActions.push(
    <ProfileShareButton
      key="share"
      variant="action"
      remoteId={userId}
      displayName={userDisplayName}
    />
  );

  const bodyTags =
    !loading && displayTags.length > 0 ? (
      <div className="profile-body__tags">
        {visibleTags.map((tag, index) => (
          <span key={`${tag}-${index}`} className="profile-body__tag">
            {tag}
          </span>
        ))}
        {!tagsExpanded && displayTags.length > 6 && (
          <button
            type="button"
            className="profile-body__tag profile-body__tag--more"
            onClick={() => setTagsExpanded(true)}
            aria-label={`مشاهده ${displayTags.length - 6} برچسب دیگر`}
          >
            +{displayTags.length - 6}
          </button>
        )}
      </div>
    ) : null;

  return (
    <div
      className={`user-profile-card user-profile-card--${layout}`}
      role={layout === "page" ? undefined : "dialog"}
      aria-label="پروفایل کاربر"
      dir="rtl"
    >
      <ProfileHeroShell
        remoteId={userId}
        fullName={userDisplayName}
        avatarUrl={resolvedAvatarUrl}
        name={userDisplayName}
        subtitle={heroSubtitle}
        toolbarStart={
          isCurrentUser && !loading ? (
            <Link to="/chat-profile" className="profile-hero__glass-btn" onClick={onClose}>
              ویرایش
            </Link>
          ) : null
        }
        toolbarEnd={
          layout === "page" ? (
            <Link
              to="/chats"
              className="profile-hero__glass-btn profile-hero__glass-btn--round"
              aria-label="بازگشت به لیست گفتگوها"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="m15 18-6-6 6-6" />
              </svg>
            </Link>
          ) : onClose ? (
            <ProfileHeroGlassButton
              className="profile-hero__glass-btn--round"
              onClick={onClose}
              aria-label="بستن"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </ProfileHeroGlassButton>
          ) : null
        }
        actions={heroActions.length > 0 ? heroActions : null}
      />

      {loading && (
        <div className="user-profile-card__body user-profile-card__body--loading">
          <div className="user-profile-card__loading">
            <span className="profile-page__loading-dot" />
            <span>در حال بارگذاری...</span>
          </div>
        </div>
      )}

      {error && (
        <div className="user-profile-card__body user-profile-card__body--loading">
          <div className="user-profile-card__error">{error}</div>
        </div>
      )}

      {!loading && !error && (
        <div className="user-profile-card__body">
          {bodyTags}

          {hasBio && (
            <section className="user-profile-card__bio-card">
              <p
                className={`user-profile-card__bio-text${
                  !isCurrentUser && !longExpanded ? " user-profile-card__bio-text--clamped" : ""
                }`}
              >
                {longText}
              </p>
              {!isCurrentUser && longText.length > 140 && (
                <button
                  type="button"
                  className={`user-profile-card__bio-toggle${
                    longExpanded ? " user-profile-card__bio-toggle--expanded" : ""
                  }`}
                  onClick={() => setLongExpanded((value) => !value)}
                  aria-label={longExpanded ? "جمع‌کردن" : "ادامه مطلب"}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
              )}
            </section>
          )}

          {isCurrentUser && <HealthRecordProfileSection />}

          {!isCurrentUser && (
            <UserProfileChatsList
              personRemoteId={userId}
              currentTicketId={currentTicketId}
              onClose={onClose}
              onTicketsLoaded={setSharedTickets}
            />
          )}
        </div>
      )}

      <QuickChatRecentChoiceModal
        isOpen={!!quickChatChoice}
        user={quickChatChoice?.user}
        recentTicket={quickChatChoice?.recentTicket}
        creating={quickChatCreating}
        onClose={() => {
          if (!quickChatCreating) setQuickChatChoice(null);
        }}
        onContinue={handleContinueRecentChat}
        onCreateNew={() => {
          const remoteId = quickChatChoice?.user?.remote_id;
          if (remoteId != null) handleQuickChatCreateAndOpen(remoteId);
        }}
      />
    </div>
  );
}
