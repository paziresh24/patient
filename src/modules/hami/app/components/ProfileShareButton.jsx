import { useCallback } from "react";
import classNames from "@/common/utils/classNames";
import { getProfileShareUrl } from "../utils/profileUrl";
import { shareAppUrl } from "../utils/shareAppUrl";
import { GLASS_ROUND, ProfileHeroAction, ProfileHeroGlassButton } from "./ProfileHeroShell";

function ShareIcon({ size = 20 }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

export default function ProfileShareButton({
  remoteId,
  displayName,
  variant = "toolbar",
  className = "",
}) {
  const handleShare = useCallback(async () => {
    const shareUrl = getProfileShareUrl(remoteId);
    if (!shareUrl) return;
    const name = (displayName || "کاربر").trim();
    await shareAppUrl({
      url: shareUrl,
      title: `پروفایل ${name}`,
      text: `پروفایل ${name}`,
      copySuccessMessage: "لینک پروفایل در کلیپ‌بورد کپی شد.",
    });
  }, [remoteId, displayName]);

  if (remoteId == null) return null;

  if (variant === "action") {
    return (
      <ProfileHeroAction
        onClick={handleShare}
        title="اشتراک‌گذاری پروفایل"
        aria-label="اشتراک‌گذاری پروفایل"
        icon={<ShareIcon size={18} />}
      />
    );
  }

  return (
    <ProfileHeroGlassButton
      className={classNames(GLASS_ROUND, className)}
      onClick={handleShare}
      aria-label="اشتراک‌گذاری پروفایل"
      title="اشتراک‌گذاری پروفایل"
    >
      <ShareIcon />
    </ProfileHeroGlassButton>
  );
}
