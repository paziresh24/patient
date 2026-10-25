/**
 * Warm ticket cache before navigation so ChatPage can render without a full skeleton flash.
 */

import { getApiUrl } from "../api/client";
import { listTicketVoiceCalls } from "../api/voiceCall";
import { readTicketCacheSync, saveTicketCache } from "./ticketCache";
import { toUserMessage } from "./userMessage";

/** @type {Map<string, Promise<import("./prefetchTicket").TicketFetchResult | null>>} */
const inflight = new Map();

const API_ERROR_STATUSES = new Set([
  "ERROR",
  "FAIL",
  "FAILED",
  "UNAUTHORIZED",
  "NOT_FOUND",
  "FORBIDDEN",
]);

function isApiErrorStatus(status) {
  return API_ERROR_STATUSES.has(String(status ?? "").toUpperCase());
}

function parseTicketResponse(data) {
  if (isApiErrorStatus(data?.status)) return null;
  const ticketData = data?.data ?? data?.result ?? data;
  if (!ticketData || (!ticketData.id && !ticketData.contents)) return null;
  return ticketData;
}

function buildTicketLoadError(res, data, fallbackMessage = "خطا در دریافت گفتگو.") {
  return {
    status: res?.ok ? undefined : res?.status,
    message: data?.message || fallbackMessage,
  };
}

/**
 * @typedef {{ ticket: object }} TicketFetchOk
 * @typedef {{ error: { status?: number, message: string } }} TicketFetchErr
 * @typedef {{ mergedInto: number }} TicketFetchMerged
 * @typedef {TicketFetchOk | TicketFetchErr | TicketFetchMerged} TicketFetchResult
 */

/**
 * Single in-flight GET /tickets/:id — shared by list prefetch and ChatPage.
 * @param {string|number} ticketId
 * @returns {Promise<TicketFetchResult | null>}
 */
export function loadTicketFromNetwork(ticketId) {
  const id = ticketId != null ? String(ticketId) : "";
  if (!id) return Promise.resolve(null);

  const existing = inflight.get(id);
  if (existing) return existing;

  // the chat's calls in parallel with it: call bubbles (and how they group) are known when the
  // messages first render, instead of settling a moment later
  void listTicketVoiceCalls(id);

  const promise = fetch(getApiUrl(`/tickets/${id}`), {
    method: "GET",
    credentials: "include",
  })
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));

      if (isApiErrorStatus(data?.status)) {
        return {
          error: buildTicketLoadError(res, data),
        };
      }

      if (res.status === 404 || res.status === 403) {
        return {
          error: {
            status: res.status,
            message: toUserMessage(data?.message, "دسترسی ممکن نیست."),
          },
        };
      }

      if (!res.ok) {
        return {
          error: buildTicketLoadError(res, data),
        };
      }

      if (data.status === "MERGED" && data.data?.merged_into_ticket_id) {
        return { mergedInto: data.data.merged_into_ticket_id };
      }

      const ticketData = parseTicketResponse(data);
      if (!ticketData) {
        return {
          error: buildTicketLoadError(res, data),
        };
      }

      const toSave = {
        ...ticketData,
        contents: ticketData.contents || [],
        contents_has_older: Boolean(ticketData.contents_has_older),
        _hydrated: true,
      };
      delete toSave._listStub;
      // Persist in background: the in-memory cache layer is updated synchronously
      // inside saveTicketCache, so readers see the data immediately. Awaiting the
      // IndexedDB write here would gate first render on disk latency.
      void saveTicketCache(id, toSave);
      return { ticket: toSave };
    })
    .catch((err) => ({
      error: {
        message: toUserMessage(err?.message, "ارتباط با سرور برقرار نشد."),
      },
    }))
    .finally(() => {
      inflight.delete(id);
    });

  inflight.set(id, promise);
  return promise;
}

/** Wait for an in-flight prefetch/load before reading cache or starting another fetch. */
export function waitForTicketPrefetch(ticketId) {
  const id = ticketId != null ? String(ticketId) : "";
  if (!id) return Promise.resolve();
  return inflight.get(id) || Promise.resolve();
}

/**
 * Seed a lightweight stub from list-row data so header can render immediately.
 * Does not overwrite an existing full cache entry.
 */
export function seedTicketStubFromListItem(listTicket, viewerRemoteId = null) {
  const id = listTicket?.id;
  if (!id) return;

  const existing = readTicketCacheSync(id);
  if (existing?.contents?.length) return;

  // everything the list row knows (badges, participants…) plus who is looking, so the chat's
  // header shows the other person's name and photo at once — not the chat title first
  const stub = {
    ...listTicket,
    id,
    viewer_remote_id: listTicket.viewer_remote_id ?? viewerRemoteId ?? undefined,
    contents: existing?.contents || [],
    contents_has_older: existing?.contents_has_older ?? false,
    _listStub: true,
  };

  void saveTicketCache(id, stub);
}

/** Start fetching ticket data early (e.g. on pointerdown in the list). Revalidates even when cached. */
export function prefetchTicket(ticketId) {
  const id = ticketId != null ? String(ticketId) : "";
  if (!id) return;
  if (inflight.has(id)) return;

  void loadTicketFromNetwork(id);
}
