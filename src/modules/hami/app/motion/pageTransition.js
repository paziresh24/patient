/**
 * Route → motion class mapping. Extend here in later phases.
 */

export const PAGE_KIND = {
  LIST: "list",
  CHAT: "chat",
  SETTINGS: "settings",
  STORIES: "stories",
  OTHER: "other",
};

export function getPageKind(pathname) {
  if (pathname.startsWith("/chats/settings")) return PAGE_KIND.SETTINGS;
  if (/^\/chats\/[^/]+/.test(pathname)) return PAGE_KIND.CHAT;
  if (pathname === "/" || pathname === "/chats") return PAGE_KIND.LIST;
  if (pathname.startsWith("/settings") || pathname === "/chat-profile" || /^\/chat-profile\/[^/]+/.test(pathname)) {
    return PAGE_KIND.SETTINGS;
  }
  if (pathname.startsWith("/stories")) return PAGE_KIND.STORIES;
  return PAGE_KIND.OTHER;
}

/** Stable key so story-to-story and list↔chat navigation do not remount the motion shell. */
export function getPageTransitionKey(pathname) {
  if (/^\/stories\/[^/]+/.test(pathname)) return "/stories/__viewer__";
  if (
    pathname === "/" ||
    pathname === "/chats" ||
    pathname.startsWith("/chats/settings") ||
    /^\/chats\/[^/]+/.test(pathname)
  ) {
    return "/__chats_shell__";
  }
  return pathname;
}

/**
 * @param {string} pathname
 * @param {"POP" | "PUSH" | "REPLACE"} navigationType
 */
export function getPageTransitionClass(pathname, navigationType) {
  const kind = getPageKind(pathname);
  const isBack = navigationType === "POP";
  const classes = ["motion-page", isBack ? "motion-page--back" : "motion-page--forward"];

  if (kind !== PAGE_KIND.OTHER) {
    classes.push(`motion-page--${kind}`);
  }

  return classes.join(" ");
}
