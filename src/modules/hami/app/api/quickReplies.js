import { getApiUrl } from "./client";

let inflight = null;

/** GET /quick-replies, shared by everyone asking at the same time (one request per chat open). */
export function fetchQuickRepliesList() {
  if (!inflight) {
    inflight = fetch(getApiUrl("/quick-replies"), { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`quick-replies ${res.status}`);
        const data = await res.json();
        return data?.data || [];
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}
