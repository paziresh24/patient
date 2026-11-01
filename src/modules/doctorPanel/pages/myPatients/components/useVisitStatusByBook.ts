import { useEffect, useRef, useState } from 'react';
import { fetchVisitStatus, fetchVisitStatusBatch } from '../../../apis/myPatientsPrescription';
import type { VisitStatusEntry } from '../../../apis/myPatientsPrescription';
import type { AppointmentBook } from '../types';
import { isOnlineAppointmentBook } from '../utils/status';

/** key missing = no answer yet (loading chip); null = answered with nothing (falls back to book_status) */
export type VisitStatusByBook = ReadonlyMap<string, VisitStatusEntry | null>;

// one request for the whole page (the luthuli proxy fans out to «حامی» on the server)
const BATCH_SIZE = 100;
const REFRESH_MS = 5 * 60_000;
const REFOCUS_MIN_GAP_MS = 15_000;

/**
 * Online-visit status of the listed books, refreshed every 5 minutes and when the tab is shown again.
 * Port of nelson's useVisitStatusByBook.
 */
export function useVisitStatusByBook(books: AppointmentBook[], opts: { chatBookId?: string | null } = {}): VisitStatusByBook {
  const [map, setMap] = useState<VisitStatusByBook>(() => new Map());
  const idsKey = books
    .filter(isOnlineAppointmentBook)
    .map(book => String(book.id))
    .sort()
    .join('\u0000');
  const chatBookId = opts.chatBookId ?? null;
  const prevChatBookIdRef = useRef<string | null>(chatBookId);
  // when a fresh answer for one book landed — a whole-list round that started earlier must not overwrite it
  const freshAtRef = useRef(new Map<string, number>());
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let lastRunAt = 0;
    const ids = idsKey ? idsKey.split('\u0000') : [];
    if (!ids.length) {
      setMap(prev => (prev.size === 0 ? prev : new Map()));
      return undefined;
    }

    const runOnce = async () => {
      const roundStartedAt = Date.now();
      const next = new Map<string, VisitStatusEntry | null>();
      for (let i = 0; i < ids.length && !cancelled; i += BATCH_SIZE) {
        const chunk = ids.slice(i, i + BATCH_SIZE);
        const result = await fetchVisitStatusBatch(chunk);
        for (const id of chunk) next.set(id, result?.get(id) ?? null);
      }
      if (cancelled) return;
      setMap(prev => {
        const merged = new Map(prev);
        next.forEach((entry, id) => {
          if ((freshAtRef.current.get(id) ?? 0) > roundStartedAt) return;
          if (entry) merged.set(id, entry);
          else if (!merged.get(id)) merged.set(id, null);
        });
        return merged;
      });
    };

    const run = async () => {
      if (inFlight) return;
      inFlight = true;
      lastRunAt = Date.now();
      try {
        await runOnce();
      } finally {
        inFlight = false;
      }
    };

    void run();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void run();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRunAt >= REFOCUS_MIN_GAP_MS) void run();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [idsKey]);

  // closing the chat of a book probably means an answer was sent: ask for just that book, fresh
  useEffect(() => {
    const closed = prevChatBookIdRef.current;
    prevChatBookIdRef.current = chatBookId;
    if (!closed || chatBookId === closed) return;
    void fetchVisitStatus(closed, { fresh: true }).then(entry => {
      if (!mountedRef.current || !entry) return;
      freshAtRef.current.set(closed, Date.now());
      setMap(prev => new Map(prev).set(closed, entry));
    });
  }, [chatBookId]);

  return map;
}
