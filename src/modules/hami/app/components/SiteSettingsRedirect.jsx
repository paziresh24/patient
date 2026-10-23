import { useEffect } from "react";
import { openSiteProfile } from "../utils/siteSettings";

/** Route element: hands a messenger settings/profile URL over to the site's profile settings page. */
export default function SiteSettingsRedirect({ screen = null }) {
  useEffect(() => {
    openSiteProfile(screen, { replace: true });
  }, [screen]);
  return null;
}
