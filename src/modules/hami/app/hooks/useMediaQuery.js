import { useState, useEffect } from "react";

/**
 * Subscribe to a CSS media query. Returns false during SSR / first paint until matched.
 */
export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const media = window.matchMedia(query);
    const onChange = (event) => setMatches(event.matches);
    setMatches(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

export const DESKTOP_SPLIT_MEDIA = "(min-width: 1081px)";

export function useDesktopSplitLayout() {
  return useMediaQuery(DESKTOP_SPLIT_MEDIA);
}
