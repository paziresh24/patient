/**
 * Start-up work of the messenger, started the moment a messenger page's code runs in the browser
 * (see HamiLayout / hamiScreenPage) — in parallel with downloading the messenger's own chunks,
 * instead of one after another once they have arrived:
 *  - the session check AuthGate waits for (/permissions/can-participate)
 *  - reading the chats saved on the device (HamiApp waits up to 600 ms for it)
 */
import { getApiUrl } from "./api/client";
import { hydrateAppDataCache } from "./utils/appDataCache";

let sessionPromise = null;

/** { status, needTwoFa } of the session check; one request per page load. */
export function getSessionCheck() {
  if (!sessionPromise) {
    sessionPromise = fetch(getApiUrl("/permissions/can-participate"), { credentials: "include" })
      .then(async (res) => {
        if (res.status !== 403) return { status: res.status, needTwoFa: false };
        const data = await res.clone().json().catch(() => ({}));
        return { status: res.status, needTwoFa: data?.needTwoFa === true };
      })
      .catch(() => ({ status: 0, needTwoFa: false }));
  }
  return sessionPromise;
}

export function startHamiBoot() {
  getSessionCheck();
  hydrateAppDataCache().catch(() => {});
}
