import { isSupportPath, SUPPORT_MOUNT } from "../support/mode";
// The messenger is mounted under /_ on the site (/chats -> /_/chats). Router paths stay the messenger's
// own; anything that reads or builds a real browser URL goes through these two.
export const HAMI_MOUNT = "/_";

// Support mode mounts the same screens one level down (/_/support/chats/12 ↔ /chats/12).
const mountFor = (browserPathname) => (isSupportPath(browserPathname) ? SUPPORT_MOUNT : HAMI_MOUNT);
const currentMount = () => (typeof window === "undefined" ? HAMI_MOUNT : mountFor(window.location.pathname));

export function toBrowserPath(routerPath) {
  const p = routerPath.startsWith("/") ? routerPath : `/${routerPath}`;
  return `${currentMount()}${p}`;
}

export function fromBrowserPath(pathname) {
  const mount = mountFor(pathname);
  if (pathname === mount) return "/";
  return pathname.startsWith(`${mount}/`) ? pathname.slice(mount.length) : pathname;
}
