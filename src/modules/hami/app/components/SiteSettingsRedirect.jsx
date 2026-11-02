import { useEffect } from "react";
import { openSiteProfile } from "../utils/siteSettings";
import { NativeScreenSkeleton } from "../../components/nativeChatsSkeleton";

/** Route element: hands a messenger settings/profile URL over to the site's profile settings page. */
export default function SiteSettingsRedirect({ screen = null }) {
  useEffect(() => {
    openSiteProfile(screen, { replace: true });
  }, [screen]);
  // the settings page's own grey until it is there — not a blank frame (or the list) in between
  return <NativeScreenSkeleton />;
}
