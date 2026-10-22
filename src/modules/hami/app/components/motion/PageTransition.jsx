import { useMemo } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { getPageTransitionClass, getPageTransitionKey } from "../../motion/pageTransition";
import { useDesktopSplitLayout } from "../../hooks/useMediaQuery";

/**
 * Wraps routed content with a keyed enter animation.
 * Phase 1: enter-only (no exit) — lightweight, Telegram/WhatsApp-like.
 */
export default function PageTransition({ children }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const isDesktopSplit = useDesktopSplitLayout();

  const className = useMemo(() => {
    const classes = getPageTransitionClass(location.pathname, navigationType).split(" ");
    const isChatsRoute =
      location.pathname === "/" ||
      location.pathname === "/chats" ||
      location.pathname.startsWith("/chats/settings") ||
      /^\/chats\/[^/]+/.test(location.pathname);

    if (isDesktopSplit && isChatsRoute) {
      return [...classes, "motion-page--desktop-split"].join(" ");
    }
    return classes.join(" ");
  }, [location.pathname, navigationType, isDesktopSplit]);

  const transitionKey = useMemo(
    () => getPageTransitionKey(location.pathname),
    [location.pathname]
  );

  return (
    <div key={transitionKey} className={className}>
      {children}
    </div>
  );
}
