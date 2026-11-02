/** Stable key so story-to-story and list↔chat navigation do not remount the screen wrapper. */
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
