import { useEffect, useState } from "react";

/**
 * Trial (QA on phones): blur the chat — the patient's name, photo and the messages — the moment the
 * page loses focus or is hidden, so the app switcher's thumbnail and screenshots taken from there
 * show nothing readable. Back on the page (focus / visible) it clears at once.
 * Browsers give no event for the phone's own screenshot keys, so that case is not covered here.
 */
export function usePrivacyBlur(enabled = true) {
  const [blurred, setBlurred] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return undefined;
    const hide = () => setBlurred(true);
    const show = () => setBlurred(false);
    const onVisibility = () => (document.visibilityState === "hidden" ? hide() : show());
    window.addEventListener("blur", hide);
    window.addEventListener("focus", show);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", show);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled]);

  return enabled && blurred;
}
