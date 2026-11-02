/**
 * ClinicalCopilotSuggestions – loads the single compose placeholder draft.
 * Generation is lazy: only while the doctor has this chat open (POST refresh).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getWebSocketUrl } from "../api/client";
import { subscribeToTicket } from "../api/wsShared";
import { getCopilotSuggestions, refreshCopilotSuggestions } from "../api/clinicalCopilot";

/** Cap regeneration so pending/stale + WS events cannot hammer the API. */
const MIN_REFRESH_INTERVAL_MS = 8000;
const MAX_GENERATE_ATTEMPTS_PER_TICKET = 2;

/**
 * @param {{
 *   ticketId: string|number,
 *   visible?: boolean,
 *   onDraftChange?: (body: string|null) => void,
 *   conversationMessageKey?: string|number|null,
 * }} props
 */
export default function ClinicalCopilotSuggestions({
  ticketId,
  visible = true,
  onDraftChange,
  onOptionsChange,
  conversationMessageKey = null,
}) {
  const [payload, setPayload] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const generationRef = useRef(0);
  const ticketIdRef = useRef(ticketId);
  const generateTimerRef = useRef(null);
  const lastRefreshAtRef = useRef(0);
  const generateAttemptsRef = useRef(0);
  const kickedOnceRef = useRef(false);
  const loadInFlightRef = useRef(false);
  const lastLoadedGenRef = useRef(-1);
  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;
  const onOptionsChangeRef = useRef(onOptionsChange);
  onOptionsChangeRef.current = onOptionsChange;

  useEffect(() => {
    ticketIdRef.current = ticketId;
    generateAttemptsRef.current = 0;
    kickedOnceRef.current = false;
    lastRefreshAtRef.current = 0;
    lastLoadedGenRef.current = -1;
    setPayload(null);
    setRefreshing(false);
  }, [ticketId]);

  useEffect(() => {
    return () => {
      if (generateTimerRef.current) clearTimeout(generateTimerRef.current);
    };
  }, []);

  const requestGenerate = useCallback(
    ({ delayMs = 600, force = false } = {}) => {
      if (!visible || ticketId == null) return;
      if (!force && generateAttemptsRef.current >= MAX_GENERATE_ATTEMPTS_PER_TICKET) {
        setRefreshing(false);
        return;
      }
      if (generateTimerRef.current) clearTimeout(generateTimerRef.current);
      const now = Date.now();
      if (now - lastRefreshAtRef.current < MIN_REFRESH_INTERVAL_MS) return;
      lastRefreshAtRef.current = now;
      generateAttemptsRef.current += 1;
      setRefreshing(true);
      generateTimerRef.current = setTimeout(() => {
        refreshCopilotSuggestions(ticketId).catch(() => {
          setRefreshing(false);
        });
      }, delayMs);
    },
    [ticketId, visible]
  );

  const load = useCallback(
    async ({ quiet = false, kickGenerate = false } = {}) => {
      if (!visible || ticketId == null) {
        setPayload(null);
        return;
      }
      if (loadInFlightRef.current) return;
      loadInFlightRef.current = true;
      try {
        const data = await getCopilotSuggestions(ticketId);
        if (ticketIdRef.current !== ticketId) return;
        setPayload(data);
        if (data?.generation != null) {
          const gen = Number(data.generation) || 0;
          generationRef.current = gen;
          lastLoadedGenRef.current = gen;
        }

        const list = Array.isArray(data?.draft_options) ? data.draft_options : [];
        const hasDrafts = list.some((d) => d && String(d.body || "").trim());
        const status = data?.status;
        const shouldOffer = data?.meta?.should_offer !== false;
        const eligible = data?.meta?.eligible !== false && status !== "ineligible";

        if (!eligible || !shouldOffer) {
          setRefreshing(false);
          return;
        }

        if (hasDrafts) {
          setRefreshing(false);
          return;
        }

        // Finished cycle with no drafts — stop. Do not keep POSTing /refresh.
        if (status === "ready" || status === "failed" || status === "ineligible") {
          setRefreshing(false);
          return;
        }

        if (status === "stale" || status === "pending") {
          setRefreshing(true);
          if (kickGenerate && !kickedOnceRef.current) {
            kickedOnceRef.current = true;
            requestGenerate({ delayMs: 200 });
          }
        }
      } catch (e) {
        if (e?.status === 403 || e?.status === 404) {
          setPayload(null);
        }
        setRefreshing(false);
      } finally {
        loadInFlightRef.current = false;
        void quiet;
      }
    },
    [ticketId, visible, requestGenerate]
  );

  useEffect(() => {
    load({ kickGenerate: true });
  }, [load]);

  useEffect(() => {
    if (!visible || ticketId == null) return;
    const id = Number(ticketId);
    if (!id || Number.isNaN(id)) return;
    const wsUrl = getWebSocketUrl();
    return subscribeToTicket(wsUrl, id, (evt) => {
      if (!evt) return;
      if (evt.type === "copilot_suggestions_stale") {
        setPayload((prev) => (prev ? { ...prev, status: "stale" } : prev));
        requestGenerate({ delayMs: 700 });
      } else if (evt.type === "copilot_suggestions_updated") {
        const gen = evt.generation != null ? Number(evt.generation) : 0;
        // Same generation repeated (e.g. always 0) must not re-GET forever.
        if (gen <= lastLoadedGenRef.current) return;
        generationRef.current = gen;
        lastLoadedGenRef.current = gen;
        load({ quiet: true }).finally(() => setRefreshing(false));
      }
    });
  }, [ticketId, visible, load, requestGenerate]);

  const skipConversationKeyRef = useRef(true);
  useEffect(() => {
    skipConversationKeyRef.current = true;
  }, [ticketId]);

  useEffect(() => {
    if (!visible || conversationMessageKey == null) return;
    if (skipConversationKeyRef.current) {
      skipConversationKeyRef.current = false;
      return;
    }
    generateAttemptsRef.current = 0;
    kickedOnceRef.current = false;
    setRefreshing(true);
    requestGenerate({ delayMs: 900, force: true });
    const t = setTimeout(() => load({ quiet: true }), 4500);
    return () => clearTimeout(t);
  }, [conversationMessageKey, visible, load, requestGenerate]);

  const eligible = payload?.meta?.eligible !== false && payload?.status !== "ineligible";
  const shouldOffer = payload?.meta?.should_offer !== false;
  const draftBody = useMemo(() => {
    if (!visible || !eligible || !shouldOffer) return null;
    const list = Array.isArray(payload?.draft_options) ? payload.draft_options : [];
    const first = list.find((d) => d && String(d.body || "").trim());
    const body = String(first?.body || "").trim();
    return body || null;
  }, [payload, visible, eligible, shouldOffer]);

  useEffect(() => {
    onDraftChangeRef.current?.(draftBody);
  }, [draftBody]);

  // همه‌ی پیشنهادها (نه فقط اولی) برای ردیف پاسخ سریع
  const options = useMemo(() => {
    if (!visible || !eligible || !shouldOffer) return [];
    const list = Array.isArray(payload?.draft_options) ? payload.draft_options : [];
    return list
      .filter((d) => d && String(d.body || "").trim())
      .map((d) => ({ body: String(d.body).trim(), label: String(d.label || d.title || d.summary || "").trim() }));
  }, [payload, visible, eligible, shouldOffer]);
  useEffect(() => {
    onOptionsChangeRef.current?.(options);
  }, [options]);

  useEffect(() => {
    return () => {
      onDraftChangeRef.current?.(null);
      onOptionsChangeRef.current?.([]);
    };
  }, []);

  void refreshing;
  return null;
}
