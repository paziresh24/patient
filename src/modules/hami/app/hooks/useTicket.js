import { toBrowserPath } from "../utils/hamiPaths";
import { ENV } from "../env";
/**
 * Fetch and refetch a single ticket by id from URL params.
 * Uses GET /api/tickets/:id with credentials.
 * Subscribes to WebSocket for real-time new_message updates.
 * Caches ticket data in IndexedDB for fast display on revisit / offline.
 */

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { isSupportMode } from "../support/mode";
import { useSupportPolling } from "../support/useSupportPolling";
import { getApiUrl, getWebSocketUrl } from "../api/client";
import { fetchBlockStatus } from "../api/blockUser";
import {
  sendMarkRead,
  subscribeToConnectionRestored,
  subscribeToConnectionStatus,
  subscribeToTicket,
  publishLocalMessagesRead,
} from "../api/wsShared";
import { isBrowserOffline } from "../utils/offline";
import {
  isTicketJustLoaded,
  loadTicketFromNetwork,
  waitForTicketPeek,
  waitForTicketPrefetch,
} from "../utils/prefetchTicket";
import { readTicketCache, readTicketCacheSync, saveTicketCache } from "../utils/ticketCache";
import { deriveCanChangeFeedback } from "../utils/messageFeedback";
import { deriveBlockStatusFromEvent } from "../utils/blockStatus";
import {
  publishTicketListUpdateFromMessage,
  publishTicketListUpdateFromMessages,
} from "../utils/ticketListUpdate";

/** Stub/list cache or ticket without API hydration — keep loading until full fetch. */
export function isPartialTicketCache(cached) {
  if (!cached) return false;
  if (cached._listStub) return true;
  if (cached.viewer_remote_id == null) return true;
  if ((cached.contents || []).length > 0) return false;
  // Empty chat is only complete after a successful API hydration.
  return !cached._hydrated;
}

function loadingFromCache(cached) {
  if (!cached) return true;
  return isPartialTicketCache(cached);
}

/** A refetch brings only the latest page: what was paged in above it stays (null = just use the page). */
function mergeLatestPage(current, latest) {
  if (!current?.length || !latest?.length) return null;
  const latestIds = new Set(latest.map((m) => m?.id));
  // no overlap: there would be a hole between the two
  if (!current.some((m) => latestIds.has(m?.id))) return null;
  const oldestLatest = Number(latest[0]?.id);
  const older = current.filter((m) => Number(m?.id) < oldestLatest);
  return older.length ? [...older, ...latest] : null;
}

function getInitialTicketState(ticketId) {
  if (!ticketId) {
    return { ticket: null, messages: [], hasOlder: false, loading: false, blockStatus: null };
  }
  // کپی ذخیره‌شده (حتی قدیمی) فوراً نشان داده می‌شود و دریافت از سرور پشتش تازه‌اش می‌کند
  const cached = readTicketCacheSync(ticketId, { includeStale: true });
  if (cached) {
    return {
      ticket: cached,
      messages: cached.contents || [],
      hasOlder: Boolean(cached.contents_has_older),
      loading: loadingFromCache(cached),
      blockStatus: cached._blockStatus ?? null,
    };
  }
  return { ticket: null, messages: [], hasOlder: false, loading: true, blockStatus: null };
}

export function useTicket(ticketId) {
  const [initial] = useState(() => getInitialTicketState(ticketId));
  const [ticket, setTicket] = useState(initial.ticket);
  const [loading, setLoading] = useState(initial.loading);
  const [error, setError] = useState(null);
  const [messages, setMessages] = useState(initial.messages);
  const [hasOlder, setHasOlder] = useState(initial.hasOlder);
  const messagesLengthRef = useRef(0);
  const [loadingOlder, setLoadingOlder] = useState(false);
  // the last answer on the device first: the block banner is there before the composer can be typed in
  const [blockStatus, setBlockStatus] = useState(initial.blockStatus);
  // the server has answered for this chat (or failed): until then the device's copy may be behind
  const [settledTicketId, setSettledTicketId] = useState(() => (isTicketJustLoaded(ticketId) ? ticketId : null));
  const ticketSettled = settledTicketId === ticketId;
  const ticketSettledRef = useRef(ticketSettled);
  ticketSettledRef.current = ticketSettled;
  const isFetchingRef = useRef(false);
  const fetchingForRef = useRef(null);
  const ticketRef = useRef(null);
  const messagesRef = useRef([]);
  const hasOlderRef = useRef(hasOlder);
  hasOlderRef.current = hasOlder;

  useEffect(() => {
    ticketRef.current = ticket;
  }, [ticket]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const refreshBlockStatus = useCallback(async () => {
    if (!ticketId) return;
    try {
      const status = await fetchBlockStatus(ticketId);
      setBlockStatus(status);
    } catch {
      // keep the last known answer
    }
  }, [ticketId]);

  useEffect(() => {
    if (!ticket?.id) {
      setBlockStatus(null);
      return;
    }
    refreshBlockStatus();
  }, [ticket?.id, refreshBlockStatus]);

  const markReadDebounceRef = useRef(null);
  const lastMarkReadSentRef = useRef({ ticketId: null, at: 0 });
  const MARK_READ_DEBOUNCE_MS = 2500;

  const flushMarkRead = useCallback(
    (force = false) => {
      const id = ticketId ? parseInt(ticketId, 10) : null;
      if (!id || isNaN(id)) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;

      const viewerId = Number(ticketRef.current?.viewer_remote_id ?? 0);
      if (!viewerId) return;

      const now = Date.now();
      if (
        !force &&
        lastMarkReadSentRef.current.ticketId === id &&
        now - lastMarkReadSentRef.current.at < MARK_READ_DEBOUNCE_MS
      ) {
        return;
      }

      lastMarkReadSentRef.current = { ticketId: id, at: now };
      sendMarkRead(id);
      publishLocalMessagesRead(id);
    },
    [ticketId]
  );

  const ackVisibleMessagesAsRead = useCallback(
    (force = false) => {
      if (force) {
        if (markReadDebounceRef.current) {
          clearTimeout(markReadDebounceRef.current);
          markReadDebounceRef.current = null;
        }
        flushMarkRead(true);
        return;
      }

      if (markReadDebounceRef.current) return;
      markReadDebounceRef.current = setTimeout(() => {
        markReadDebounceRef.current = null;
        flushMarkRead(false);
      }, 350);
    },
    [flushMarkRead]
  );

  // Persist ticket to IndexedDB whenever we have valid ticket data
  useEffect(() => {
    if (!ticketId || !ticket?.id) return;
    const toCache = {
      ...ticket,
      contents: messages,
      contents_has_older: hasOlder,
    };
    if (blockStatus) toCache._blockStatus = blockStatus;
    if (isPartialTicketCache(toCache)) return;
    delete toCache._listStub;
    void saveTicketCache(ticketId, toCache);
  }, [ticketId, ticket, messages, hasOlder, blockStatus]);

  // When ticketId changes: reset fetch lock and show cached data immediately
  useEffect(() => {
    isFetchingRef.current = false;
    fetchingForRef.current = null;
    setError(null);
    if (!ticketId) {
      setTicket(null);
      setMessages([]);
      setHasOlder(false);
      setLoading(false);
      return;
    }
    const cached = readTicketCacheSync(ticketId, { includeStale: true });
    if (cached) {
      setTicket(cached);
      setMessages(cached.contents || []);
      setHasOlder(Boolean(cached.contents_has_older));
      setLoading(loadingFromCache(cached));
      setBlockStatus(cached._blockStatus ?? null);
    } else {
      setTicket(null);
      setMessages([]);
      setHasOlder(false);
      setLoading(true);
      setBlockStatus(null);
      let cancelled = false;
      readTicketCache(ticketId, { includeStale: true }).then((fromIdb) => {
        if (cancelled || !fromIdb) return;
        setTicket(fromIdb);
        setMessages(fromIdb.contents || []);
        setHasOlder(Boolean(fromIdb.contents_has_older));
        setLoading(loadingFromCache(fromIdb));
        setBlockStatus(fromIdb._blockStatus ?? null);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [ticketId]);

  messagesLengthRef.current = messages.length;

  // the tap started a read-only fetch of the latest messages: show them as soon as they land,
  // without waiting for the full load (which is the one that marks the chat seen)
  useEffect(() => {
    if (!ticketId) return undefined;
    let alive = true;
    waitForTicketPeek(ticketId).then(() => {
      if (!alive) return;
      const peeked = readTicketCacheSync(ticketId);
      if (!peeked?.contents?.length) return;
      if (messagesLengthRef.current) return;
      setMessages(peeked.contents);
      setHasOlder(Boolean(peeked.contents_has_older));
      setTicket((prev) => (prev?.contents?.length ? prev : { ...prev, ...peeked }));
    });
    return () => {
      alive = false;
    };
  }, [ticketId]);

  const fetchTicket = useCallback(
    async (forceRefetch = false) => {
      if (!ticketId) {
        setLoading(false);
        return;
      }
      if (isFetchingRef.current && !forceRefetch && fetchingForRef.current === ticketId) return;
      isFetchingRef.current = true;
      fetchingForRef.current = ticketId;
      setError(null);

      const cached = !forceRefetch ? readTicketCacheSync(ticketId) : null;
      if (cached) {
        setTicket(cached);
        setMessages(cached.contents || []);
        setHasOlder(Boolean(cached.contents_has_older));
        setLoading(loadingFromCache(cached));
      } else if (!forceRefetch) {
        // فقط برای نمایش فوری؛ تصمیمِ «لازم نیست از سرور بگیریم» پایین‌تر فقط با کپی تازه است
        const fromIdb = await readTicketCache(ticketId, { includeStale: true });
        if (fromIdb) {
          setTicket(fromIdb);
          setMessages(fromIdb.contents || []);
          setHasOlder(Boolean(fromIdb.contents_has_older));
          setLoading(loadingFromCache(fromIdb));
        } else {
          setLoading(true);
        }
      } else if (!messagesRef.current.length) {
        // a refetch of a chat on screen is silent
        setLoading(true);
      }

      let hasCompleteCache = false;
      if (!forceRefetch) {
        const freshCached =
          cached ||
          readTicketCacheSync(ticketId) ||
          (await readTicketCache(ticketId));
        if (freshCached && !isPartialTicketCache(freshCached)) {
          const hydrated = { ...freshCached, _hydrated: true };
          delete hydrated._listStub;
          setTicket(hydrated);
          setMessages(hydrated.contents || []);
          setHasOlder(Boolean(hydrated.contents_has_older));
          setLoading(false);
          hasCompleteCache = true;
        }
      }

      if (!hasCompleteCache) {
        await waitForTicketPrefetch(ticketId);

        if (!forceRefetch) {
          const freshCached =
            readTicketCacheSync(ticketId) || (await readTicketCache(ticketId));
          if (freshCached && !isPartialTicketCache(freshCached)) {
            const hydrated = { ...freshCached, _hydrated: true };
            delete hydrated._listStub;
            setTicket(hydrated);
            setMessages(hydrated.contents || []);
            setHasOlder(Boolean(hydrated.contents_has_older));
            setLoading(false);
            hasCompleteCache = true;
          }
        }
      }

      if (isBrowserOffline()) {
        const offlineCached =
          readTicketCacheSync(ticketId) || (await readTicketCache(ticketId, { includeStale: true }));
        if (offlineCached) {
          setTicket(offlineCached);
          setMessages(offlineCached.contents || []);
          setHasOlder(Boolean(offlineCached.contents_has_older));
          setError(null);
        } else {
          setError({ message: "اتصال اینترنت برقرار نیست و این گفت‌وگو ذخیره نشده است." });
        }
        setLoading(false);
        setSettledTicketId(ticketId);
        isFetchingRef.current = false;
        fetchingForRef.current = null;
        return;
      }

      try {
        const result = await loadTicketFromNetwork(ticketId, forceRefetch ? { maxAgeMs: 0 } : undefined);

        if (!result) {
          setError({ message: "خطا در دریافت گفت‌وگو." });
          return;
        }

        if ("mergedInto" in result && result.mergedInto) {
          window.location.replace(toBrowserPath(`/chats/${result.mergedInto}`));
          return;
        }

        if ("error" in result && result.error) {
          if (result.error.status === 404 || result.error.status === 403) {
            setTicket(null);
          }
          setError(result.error);
          return;
        }

        if ("ticket" in result && result.ticket) {
          const ticketData = {
            ...result.ticket,
            _hydrated: true,
          };
          delete ticketData._listStub;
          const latest = ticketData.contents || [];
          const sameChat = String(ticketRef.current?.id) === String(ticketData.id);
          const merged = sameChat ? mergeLatestPage(messagesRef.current, latest) : null;
          setTicket(merged ? { ...ticketData, contents: merged } : ticketData);
          setMessages(merged || latest);
          setHasOlder(merged ? hasOlderRef.current : Boolean(ticketData.contents_has_older));
          if (ticketData.block_status !== undefined) setBlockStatus(ticketData.block_status);
        } else {
          setError({ message: "خطا در دریافت گفت‌وگو." });
        }
      } catch (err) {
        const hint = ENV.DEV
          ? " (لوکال: گواهی بکند را به Trusted Root اضافه کنید — support-messaging-chat-backend/certs/README.md)"
          : "";
        const loadError = {
          message: "ارتباط با سرور برقرار نشد." + hint,
        };
        const fallback = await readTicketCache(ticketId, { includeStale: true });
        if (fallback) {
          setTicket(fallback);
          setMessages(fallback.contents || []);
          setHasOlder(Boolean(fallback.contents_has_older));
          if (isPartialTicketCache(fallback)) {
            setError(loadError);
          } else {
            setError(null);
          }
        } else {
          setError(loadError);
        }
      } finally {
        setLoading(false);
        if (fetchingForRef.current === ticketId) {
          setSettledTicketId(ticketId);
          isFetchingRef.current = false;
          fetchingForRef.current = null;
        }
      }
    },
    [ticketId]
  );

  useEffect(() => {
    if (!ticketId) {
      setLoading(false);
      setTicket(null);
      setMessages([]);
      setHasOlder(false);
      return;
    }
    fetchTicket();
  }, [ticketId, fetchTicket]);

  // Support has no WebSocket: the open chat asks for its latest page every few seconds (silent refetch)
  useSupportPolling(() => fetchTicket(true), 8000, !!ticketId && isSupportMode());

  // WebSocket: یک اتصال مشترک؛ subscribe به سرور می‌رسد و با remount بسته نمی‌شود
  useEffect(() => {
    const id = ticketId ? parseInt(ticketId, 10) : null;
    if (!id || isNaN(id)) return;

    const wsUrl = getWebSocketUrl();
    const unsub = subscribeToTicket(wsUrl, id, (payload) => {
      if (!payload) return;
      if (payload.type === "new_message" && payload.message) {
        const { message } = payload;
        setTicket((prev) => {
          if (!prev) return prev;
          const contents = prev.contents || [];
          if (contents.some((m) => m.id === message.id)) return prev;
          return { ...prev, contents: [...contents, message] };
        });
        setMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          publishTicketListUpdateFromMessage(id, message, { event: "new_message" });
          return [...prev, message];
        });
        const viewerId = Number(ticketRef.current?.viewer_remote_id ?? 0);
        const senderId = Number(message.sender_remote_id ?? message.user?.remote_id ?? message.user?.id ?? 0);
        const isIncoming = !!viewerId && !!senderId && senderId !== viewerId;
        const isDocumentVisible =
          typeof document === "undefined" || document.visibilityState === "visible";
        if (isIncoming && isDocumentVisible) {
          sendMarkRead(id);
        }
      } else if (payload.type === "message_updated" && payload.message) {
        const { message } = payload;
        setTicket((prev) => {
          if (!prev) return prev;
          const contents = prev.contents || [];
          return {
            ...prev,
            contents: contents.map((m) =>
              m && m.id === message.id
                ? {
                    ...m,
                    ...message,
                    quoted_message: message.quoted_message ?? m.quoted_message,
                    show_report_prompt:
                      message.offensive_content_detected === false
                        ? false
                        : message.show_report_prompt ?? m.show_report_prompt,
                  }
                : m
            ),
          };
        });
        setMessages((prev) => {
          const next = prev.map((m) =>
            m && m.id === message.id
              ? {
                  ...m,
                  ...message,
                  quoted_message: message.quoted_message ?? m.quoted_message,
                  show_report_prompt:
                    message.offensive_content_detected === false
                      ? false
                      : message.show_report_prompt ?? m.show_report_prompt,
                }
              : m
          );
          const last = next[next.length - 1];
          if (last?.id === message.id) {
            publishTicketListUpdateFromMessage(id, message, { event: "message_updated" });
          }
          return next;
        });
      } else if (payload.type === "message_deleted" && payload.messageId) {
        const { messageId } = payload;
        setTicket((prev) => {
          if (!prev) return prev;
          const contents = prev.contents || [];
          return {
            ...prev,
            contents: contents.filter((m) => !(m && m.id === messageId)),
          };
        });
        setMessages((prev) => {
          const next = prev.filter((m) => !(m && m.id === messageId));
          publishTicketListUpdateFromMessages(id, next, { event: "message_deleted" });
          return next;
        });
      } else if (payload.type === "messages_read" && Array.isArray(payload.messageIds)) {
        const { messageIds, read_at } = payload;
        const readAtValue = read_at || new Date().toISOString();
        setMessages((prev) =>
          prev.map((m) =>
            m && m.id && messageIds.includes(m.id)
              ? { ...m, read_at: m.read_at || readAtValue }
              : m
          )
        );
        setTicket((prev) => {
          if (!prev) return prev;
          const contents = prev.contents || [];
          const updated = contents.map((m) =>
            m && m.id && messageIds.includes(m.id)
              ? { ...m, read_at: m.read_at || readAtValue }
              : m
          );
          return { ...prev, contents: updated };
        });
      } else if (payload.type === "message_feedback_updated" && payload.messageId) {
        const { messageId, feedback_emoji, satisfaction, feedback_updated_at } = payload;
        const nextFeedbackUpdatedAt = feedback_updated_at || null;
        const can_change_feedback = deriveCanChangeFeedback(nextFeedbackUpdatedAt);
        setMessages((prev) =>
          prev.map((m) =>
            m && m.id === messageId
              ? {
                  ...m,
                  feedback_emoji: feedback_emoji,
                  satisfaction: typeof satisfaction === "number" ? satisfaction : m.satisfaction ?? null,
                  feedback_updated_at: nextFeedbackUpdatedAt || m.feedback_updated_at || null,
                  can_change_feedback,
                }
              : m
          )
        );
        setTicket((prev) => {
          if (!prev) return prev;
          const contents = prev.contents || [];
          const updated = contents.map((m) =>
            m && m.id === messageId
              ? {
                  ...m,
                  feedback_emoji: feedback_emoji,
                  satisfaction: typeof satisfaction === "number" ? satisfaction : m.satisfaction ?? null,
                  feedback_updated_at: nextFeedbackUpdatedAt || m.feedback_updated_at || null,
                  can_change_feedback,
                }
              : m
          );
          return { ...prev, contents: updated };
        });
      } else if (payload.type === "pinned_message_updated") {
        setTicket((prev) => (prev ? { ...prev, pinned_message: payload.pinned_message || null } : prev));
      } else if (payload.type === "block_status_updated") {
        const viewerRemoteId = ticketRef.current?.viewer_remote_id;
        if (viewerRemoteId == null) {
          refreshBlockStatus();
          return;
        }
        const nextStatus = deriveBlockStatusFromEvent(payload, viewerRemoteId);
        if (nextStatus) {
          setBlockStatus(nextStatus);
        }
      }
    });

    return unsub;
  }, [ticketId, refreshBlockStatus]);

  const lastIncomingMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const msg = messages[i];
      if (!msg?.id || msg.isOptimistic) continue;
      return msg.id;
    }
    return null;
  }, [messages]);

  useEffect(() => {
    if (!ticketId) return undefined;

    const handleVisibilityOrFocus = () => {
      if (ticketSettledRef.current) ackVisibleMessagesAsRead(true);
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityOrFocus);
    }

    return () => {
      if (markReadDebounceRef.current) {
        clearTimeout(markReadDebounceRef.current);
        markReadDebounceRef.current = null;
      }
      flushMarkRead(true);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityOrFocus);
      }
    };
  }, [ticketId, ackVisibleMessagesAsRead, flushMarkRead]);

  // After ticket/messages load or change, mark visible messages as read (GET no longer sets read_at).
  // Only after the server's answer: marked earlier, the same GET came back with read_at already set
  // and the chat lost its unread divider.
  useEffect(() => {
    if (!ticketId || loading || !ticketSettled) return;
    if (!ticket?.viewer_remote_id) return;
    ackVisibleMessagesAsRead(false);
  }, [
    ticketId,
    ticket?.viewer_remote_id,
    loading,
    ticketSettled,
    messages.length,
    lastIncomingMessageId,
    ackVisibleMessagesAsRead,
  ]);

  // Retry after WS reconnect — mark_read ممکن است قبل از identify رد شده باشد.
  useEffect(() => {
    const retryAck = () => {
      if (!ticketId || loading || !ticketSettledRef.current) return;
      if (!ticketRef.current?.viewer_remote_id) return;
      ackVisibleMessagesAsRead(true);
    };

    const unsubStatus = subscribeToConnectionStatus((status) => {
      if (status.state === "connected") retryAck();
    });
    const unsubRestored = subscribeToConnectionRestored(retryAck);

    return () => {
      unsubStatus();
      unsubRestored();
    };
  }, [ticketId, loading, ackVisibleMessagesAsRead]);

  const loadOlderMessages = useCallback(async () => {
    if (!ticketId || !messages.length || !hasOlder || loadingOlder) return false;

    const oldestMessageId = messages[0]?.id;
    if (!oldestMessageId) return false;

    try {
      setLoadingOlder(true);
      const url = getApiUrl(
        `/tickets/${ticketId}/messages?before_id=${oldestMessageId}`
      );
      const res = await fetch(url, {
        method: "GET",
        credentials: "include",
      });
      const data = await res.json();

      if (!res.ok || data.status !== "OK" || !data.data) {
        return false;
      }

      const older = data.data.messages || [];
      if (!older.length) {
        setHasOlder(Boolean(data.data.has_older));
        return false;
      }

      setMessages((prev) => {
        const known = new Set(prev.map((m) => m.id));
        return [...older.filter((m) => !known.has(m.id)), ...prev];
      });
      setHasOlder(Boolean(data.data.has_older));

      setTicket((prev) => {
        if (!prev) return prev;
        const current = prev.contents || [];
        // جلوگیری از تکراری شدن پیام‌ها
        const currentIds = new Set(current.map((m) => m.id));
        const dedupOlder = older.filter((m) => !currentIds.has(m.id));
        return { ...prev, contents: [...dedupOlder, ...current] };
      });
      return true;
    } catch (_err) {
      // در صورت خطا فقط ساکت می‌مانیم؛ UI خراب نمی‌شود
      return false;
    } finally {
      setLoadingOlder(false);
    }
  }, [ticketId, messages, hasOlder, loadingOlder]);

  return {
    ticket,
    loading,
    ticketSettled,
    error,
    messages,
    hasOlder,
    loadingOlder,
    loadOlderMessages,
    refetchTicket: () => fetchTicket(true),
    setPinnedMessageLocal: (pinned) =>
      setTicket((prev) => (prev ? { ...prev, pinned_message: pinned || null } : prev)),
    blockStatus,
    refreshBlockStatus,
  };
}
