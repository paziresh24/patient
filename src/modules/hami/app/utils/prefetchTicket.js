/**
 * Warm ticket cache before navigation so ChatPage can render without a full skeleton flash.
 */

import { getApiUrl } from "../api/client";
import { isVoiceCallSystemMessage, listTicketVoiceCalls } from "../api/voiceCall";
import { readTicketCacheSync, saveTicketCache } from "./ticketCache";
import { noteTicketLoading } from "./ticketLoadGate";
import { toUserMessage } from "./userMessage";

/** @type {Map<string, Promise<import("./prefetchTicket").TicketFetchResult | null>>} */
const inflight = new Map();
/** @type {Map<string, { at: number, result: TicketFetchResult }>} */
const lastLoaded = new Map();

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

function buildTicketLoadError(res, data, fallbackMessage = "خطا در دریافت گفت‌وگو.") {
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
export function loadTicketFromNetwork(ticketId, { maxAgeMs = 3000 } = {}) {
  const id = ticketId != null ? String(ticketId) : "";
  if (!id) return Promise.resolve(null);

  const existing = inflight.get(id);
  if (existing) return existing;
  // the tap already loaded it a moment ago: the chat page asking again would be the same answer
  const last = lastLoaded.get(id);
  if (last && Date.now() - last.at < maxAgeMs) return Promise.resolve(last.result);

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
      // the block status has its own request: the copy on the device keeps the last answer
      const blockStatus = ticketData.block_status ?? readTicketCacheSync(id, { includeStale: true })?._blockStatus;
      if (blockStatus) toSave._blockStatus = blockStatus;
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
    .then((result) => {
      if (result?.ticket) lastLoaded.set(id, { at: Date.now(), result });
      return result;
    })
    .finally(() => {
      inflight.delete(id);
    });

  inflight.set(id, promise);
  noteTicketLoading(id, promise);
  return promise;
}

/** The full load finished a moment ago: what is on the device is the server's answer. */
export function isTicketJustLoaded(ticketId, maxAgeMs = 3000) {
  const last = ticketId != null ? lastLoaded.get(String(ticketId)) : null;
  return !!last && Date.now() - last.at < maxAgeMs;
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

  // an expired copy counts too: its pinned message, tip and access rules are still the best guess
  const existing = readTicketCacheSync(id, { includeStale: true });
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

/** @type {Map<string, Promise<void>>} */
const peekInflight = new Map();

/**
 * Latest messages of a chat without opening it: GET /tickets/:id/messages only reads, unlike
 * GET /tickets/:id which marks the chat seen and moves its status.
 * @returns {Promise<{ messages: object[], hasOlder: boolean } | null>}
 */
export function fetchLatestTicketMessages(ticketId) {
  return fetch(getApiUrl(`/tickets/${ticketId}/messages`), { method: "GET", credentials: "include" })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const messages = data?.status === "OK" ? data.data?.messages : null;
      return Array.isArray(messages) ? { messages, hasOlder: Boolean(data.data.has_older) } : null;
    })
    .catch(() => null);
}

/**
 * Latest messages of a chat the user has not opened yet, so it opens with its messages on screen.
 * GET /tickets/:id/messages only reads: unlike GET /tickets/:id it does not mark the chat seen or
 * change its status. The result is a list stub; opening the chat still loads (and marks) it fully.
 */
export function peekTicketMessages(listTicket, viewerRemoteId = null) {
  const id = listTicket?.id != null ? String(listTicket.id) : "";
  if (!id || inflight.has(id) || peekInflight.has(id)) return Promise.resolve();

  const stamp = String(listTicket.last_message_created_at ?? listTicket.updated_at ?? "");
  const existing = readTicketCacheSync(id);
  if (existing?.contents?.length && (!existing._listStub || existing._peekedFor === stamp)) {
    return Promise.resolve();
  }

  const promise = fetchLatestTicketMessages(id)
    .then((latest) => {
      if (!latest) return;
      const { messages, hasOlder } = latest;
      // opened (and fully loaded) while this was on the way: that copy is newer
      const now = readTicketCacheSync(id);
      if (now?.contents?.length && !now._listStub) return;
      if (messages.some(isVoiceCallSystemMessage)) void listTicketVoiceCalls(id);
      void saveTicketCache(id, {
        // an expired copy still knows what the list row does not (pinned message, tip, access rules)
        ...readTicketCacheSync(id, { includeStale: true }),
        ...listTicket,
        id: listTicket.id,
        viewer_remote_id: listTicket.viewer_remote_id ?? viewerRemoteId ?? undefined,
        contents: messages,
        contents_has_older: hasOlder,
        _listStub: true,
        _peekedFor: stamp,
      });
    })
    .finally(() => {
      peekInflight.delete(id);
    });
  peekInflight.set(id, promise);
  return promise;
}

/** Resolves when the read-only messages fetch for this chat (if one is running) has landed in the cache. */
export function waitForTicketPeek(ticketId) {
  return peekInflight.get(String(ticketId)) || Promise.resolve();
}
