/**
 * Start-up work of the messenger, started the moment a messenger page's code runs in the browser
 * (see HamiLayout / hamiScreenPage) — in parallel with downloading the messenger's own chunks,
 * instead of one after another once they have arrived:
 *  - the session check AuthGate waits for (/permissions/can-participate)
 *  - reading the chats saved on the device (HamiApp waits up to 600 ms for it)
 *  - the saved avatars, so known faces are drawn in the first frame instead of a letter
 */
import { getApiUrl } from "./api/client";
import { hydrateAppDataCache } from "./utils/appDataCache";
import { warmPazireshAvatarCache } from "./utils/pazireshAvatarLoader";

let sessionPromise = null;

/** { status, needTwoFa, canParticipate } of the session check; one request per page load. */
export function getSessionCheck() {
  if (!sessionPromise) {
    sessionPromise = fetch(getApiUrl("/permissions/can-participate"), { credentials: "include" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        return {
          status: res.status,
          needTwoFa: res.status === 403 && data?.needTwoFa === true,
          canParticipate: res.ok && Boolean(data?.can_participate),
        };
      })
      .catch(() => ({ status: 0, needTwoFa: false, canParticipate: false }));
  }
  return sessionPromise;
}

export function startHamiBoot() {
  getSessionCheck();
  hydrateAppDataCache().catch(() => {});
  warmPazireshAvatarCache().catch(() => {});
}
