/**
 * Support mode: the same native messenger, talking to the support web services.
 *
 * The messenger is mounted at /_/chats (Hami). The same screens are mounted again at /_/support/chats,
 * where every call goes to the support backend instead of Hami's. The mode follows the browser path, so
 * a page never has to be told; moving between the two modes is a full page load (see HamiLayout).
 */
import { ENV } from "../env";

export const SUPPORT_MOUNT = "/_/support";

/** Support's web services sit behind the API gateway, as they do for support.paziresh24.com. */
export const SUPPORT_API_BASE = ENV.VITE_SUPPORT_API_URI || "https://apigw.paziresh24.com/v1/hami";

/** The support backend scopes departments and settings by site; this is the site the tickets belong to. */
export const SUPPORT_HOSTNAME = ENV.VITE_SUPPORT_HOSTNAME || "support.paziresh24.com";

/** The patient department of the support site (what `?department=3` means on support.paziresh24.com). */
export const SUPPORT_DEFAULT_DEPARTMENT = 3;

export function isSupportPath(pathname) {
  return pathname === SUPPORT_MOUNT || (typeof pathname === "string" && pathname.startsWith(`${SUPPORT_MOUNT}/`));
}

/** True while the browser is on a support page. Server side there is no browser: false. */
export function isSupportMode() {
  if (typeof window === "undefined") return false;
  return isSupportPath(window.location.pathname);
}

/**
 * Hami and support both number their tickets from 1, so anything the phone keeps about a ticket
 * (lists, details, unsent messages, scroll positions) must not be shared between them.
 * «hami_x» stays as it is for Hami; on support pages it becomes «support:hami_x».
 */
export function scopedKey(key) {
  return isSupportMode() ? `support:${key}` : key;
}
