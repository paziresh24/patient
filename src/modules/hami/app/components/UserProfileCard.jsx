/**
 * UserProfileCard – نمایش پروفایل کاربر؛ هیروی تمام‌عرض + بخش‌های اطلاعات
 */

import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { usePresence } from "../context/PresenceContext";
import { getUserProfile } from "../api/profile";
import { pazireshProfileAvatarUrl } from "../utils/pazireshAvatarUrl";
import { useQuickChatUserOpener } from "../hooks/useQuickChatUserOpener";
import { Link2, X, ChevronDown } from "lucide-react";
import BackIcon from "@/common/components/icons/back";
import ProfileHeroShell, { GLASS_BASE, GLASS_ROUND, ProfileHeroAction, ProfileHeroActionLink, ProfileHeroGlassButton } from "./ProfileHeroShell";
import ProfileShareButton from "./ProfileShareButton";
import QuickChatIcon from "./QuickChatIcon";
import QuickChatRecentChoiceModal from "./QuickChatRecentChoiceModal";
import UserProfileChatsList from "./UserProfileChatsList";
import HealthRecordProfileSection from "./healthRecord/HealthRecordProfileSection";
import { toUserMessage } from "../utils/userMessage";
import classNames from "@/common/utils/classNames";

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
            <span className="inline-block size-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden />
          ) : (
            <QuickChatIcon size={24} />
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
          <Link2 size={24} strokeWidth={1.5} aria-hidden />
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
      <div className="flex flex-wrap gap-1.5 px-1 pb-1">
        {visibleTags.map((tag, index) => (
          <span key={`${tag}-${index}`} className="inline-flex items-center rounded-full bg-primary/10 px-3 py-[5px] text-[12px] font-medium leading-[1.2] text-primary">
            {tag}
          </span>
        ))}
        {!tagsExpanded && displayTags.length > 6 && (
          <button
            type="button"
            className="inline-flex cursor-pointer items-center rounded-full border border-dashed border-primary/30 bg-primary/5 px-3 py-[5px] text-[12px] font-medium leading-[1.2] text-primary active:bg-primary/10"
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
      className={classNames(
        "user-profile-card flex flex-col bg-[#F2F2F2]",
        `user-profile-card--${layout}`,
        layout === "page"
          ? "min-h-[var(--viewport-height,100dvh)]"
          : "min-h-0 w-full min-w-0 max-w-none overflow-hidden"
      )}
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
          layout === "page" ? (
            <Link to="/chats" className={classNames(GLASS_BASE, GLASS_ROUND)} aria-label="بازگشت به لیست گفتگوها">
              <BackIcon className="h-6 w-6" aria-hidden />
            </Link>
          ) : onClose ? (
            <ProfileHeroGlassButton className={GLASS_ROUND} onClick={onClose} aria-label="بستن">
              <X size={22} strokeWidth={1.8} aria-hidden />
            </ProfileHeroGlassButton>
          ) : null
        }
        toolbarEnd={
          isCurrentUser && !loading ? (
            <Link to="/chat-profile" className={GLASS_BASE} onClick={onClose}>
              ویرایش
            </Link>
          ) : null
        }
        actions={heroActions.length > 0 ? heroActions : null}
      />

      {loading && (
        <div className="user-profile-card__body user-profile-card__body--loading relative z-[1] flex min-h-[180px] flex-1 items-center justify-center bg-[#F2F2F2] px-3 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3">
          <div className="flex items-center justify-center gap-2.5 py-6 text-center text-sm text-slate-400">
            <span className="size-2 animate-pulse rounded-full bg-primary" />
            <span>در حال بارگذاری...</span>
          </div>
        </div>
      )}

      {error && (
        <div className="user-profile-card__body user-profile-card__body--loading relative z-[1] flex min-h-[180px] flex-1 items-center justify-center bg-[#F2F2F2] px-3 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3">
          <div className="user-profile-card__error flex w-full items-center justify-center text-center">{error}</div>
        </div>
      )}

      {!loading && !error && (
        <div className="user-profile-card__body relative z-[1] flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-[#F2F2F2] px-3 pb-[calc(20px+env(safe-area-inset-bottom))] pt-1">
          {bodyTags}

          {hasBio && (
            <section className="user-profile-card__bio-card rounded-[14px] bg-white px-[18px] pb-3 pt-3.5">
              <p
                className={classNames(
                  "user-profile-card__bio-text m-0 whitespace-pre-wrap text-[15px] leading-[26px] text-[#222]",
                  !isCurrentUser && !longExpanded && "user-profile-card__bio-text--clamped line-clamp-4"
                )}
              >
                {longText}
              </p>
              {!isCurrentUser && longText.length > 140 && (
                <button
                  type="button"
                  className={classNames(
                    "user-profile-card__bio-toggle mt-2 flex w-full cursor-pointer items-center justify-center border-none bg-transparent pb-0 pt-0.5 text-slate-400",
                    longExpanded && "user-profile-card__bio-toggle--expanded [&_svg]:rotate-180"
                  )}
                  onClick={() => setLongExpanded((value) => !value)}
                  aria-label={longExpanded ? "جمع‌کردن" : "ادامه مطلب"}
                >
                  <ChevronDown size={18} strokeWidth={2} aria-hidden />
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
