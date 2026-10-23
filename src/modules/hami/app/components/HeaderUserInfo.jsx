import { useCurrentUser } from "../context/CurrentUserContext";
import { openSiteProfile } from "../utils/siteSettings";
import UserAvatar from "./UserAvatar";

/** Avatar in the list header: opens the site's profile and settings page (the messenger has none of its own). */
export default function HeaderUserInfo() {
  const { displayName, remoteId } = useCurrentUser();
  return (
    <button
      type="button"
      className="header-user__info relative flex size-10 items-center justify-center rounded-full border-none bg-transparent p-0 [-webkit-tap-highlight-color:transparent] touch-manipulation active:bg-black/[0.06]"
      onClick={() => openSiteProfile()}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={displayName ? `پروفایل و تنظیمات ${displayName}` : "پروفایل و تنظیمات"}
    >
      <UserAvatar
        className="shrink-0 bg-transparent"
        remoteId={remoteId}
        fullName={displayName}
        avatarUrl={remoteId != null ? `https://pic.paziresh24.com/api/image/${remoteId}` : null}
        style={{ width: 32, height: 32, fontSize: 13 }}
        alt=""
      />
    </button>
  );
}
