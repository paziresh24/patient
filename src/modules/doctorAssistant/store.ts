import { create } from 'zustand';
import {
  AssistantMessage,
  VOICE_ONLY_BODY,
  RequestStatus,
  createAssistantTicket,
  fetchAssistantThread,
  isReplyRefused,
  replyToAssistant,
  statusOf,
} from './api';

/**
 * «دستیار» (owner, 2026-11-22): the doctor files a request; the agent that answers support tickets does it a few
 * minutes later and the doctor is told above the bar.
 * The first time it is the empty composer; after that (owner, same day: «مستقیم … به شکل چت باز بشه که بتونه ادامه
 * بده») it opens straight into one running conversation, and whatever the doctor writes continues it — a reply on the
 * latest ticket, or a new ticket when support no longer takes replies there (closed for days).
 * Requests and the conversation are remembered on the phone (per user) — they are support tickets underneath.
 */

export type AssistantRequest = {
  id: string;
  title: string;
  createdAt: number;
  status: RequestStatus;
  /** the assistant's latest answer, shown when the doctor opens the request */
  lastAnswer: string;
  /** answers counted so far: more than this on a refresh = something new to tell the doctor */
  answers: number;
  /** of those, how many the doctor has seen (opened the conversation since); the rest show as the blue badge */
  seen?: number;
};

export type AssistantNotice = { kind: 'answer'; ticketId: string; title: string; body: string; question?: boolean };

/**
 * What «دستیار» in the bar shows (owner, 2026-11-22: «نشانه‌ها رو بذار»): a blue badge while an answer is unread —
 * «؟» when the assistant asked the doctor something, otherwise how many; else an orange dot while it is working.
 * Unread survives a reload (it is in the saved requests) and clears when the conversation is opened.
 */
export type AssistantBadge = { kind: 'unread'; count: number; question: boolean } | { kind: 'working' } | null;
export const badgeOf = (requests: AssistantRequest[]): AssistantBadge => {
  const unseen = (r: AssistantRequest) => Math.max(0, r.answers - (r.seen ?? r.answers));
  const count = requests.reduce((sum, r) => sum + unseen(r), 0);
  if (count) return { kind: 'unread', count, question: requests.some(r => r.status === 'needs_you' && unseen(r) > 0) };
  return requests.some(r => r.status === 'working') ? { kind: 'working' } : null;
};

/** The conversation shown when «دستیار» opens: the latest ticket's messages, after what earlier tickets said. */
export type AssistantThread = { ticketId: string; earlier: AssistantMessage[]; messages: AssistantMessage[] };

const KEEP = 10;
const KEEP_MESSAGES = 40;
const KEEP_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const storageKey = (userId: string) => `doctor-assistant:requests:${userId}`;
const threadKey = (userId: string) => `doctor-assistant:thread:${userId}`;

const loadThread = (userId: string, current?: AssistantRequest): AssistantThread | null => {
  if (!current) return null;
  try {
    const t = JSON.parse(localStorage.getItem(threadKey(userId)) || 'null');
    if (t?.ticketId === current.id && Array.isArray(t.messages)) return { ...t, earlier: Array.isArray(t.earlier) ? t.earlier : [] };
  } catch {
    // unreadable: start from the server's copy
  }
  return { ticketId: current.id, earlier: [], messages: [] };
};

const saveThread = (userId: string | null, thread: AssistantThread | null) => {
  if (!userId || !thread) return;
  try {
    // a voice note just recorded plays from memory (blob:) — that address dies with the page
    const keepable = (list: AssistantMessage[]) =>
      list.map(m => (m.attachments?.some(a => a.url.startsWith('blob:')) ? { ...m, attachments: [] } : m));
    localStorage.setItem(
      threadKey(userId),
      JSON.stringify({
        ...thread,
        earlier: keepable(thread.earlier.slice(-Math.max(0, KEEP_MESSAGES - thread.messages.length))),
        messages: keepable(thread.messages),
      }),
    );
  } catch {
    // the conversation is re-read from support on the next open
  }
};

const load = (userId: string): AssistantRequest[] => {
  try {
    const rows = JSON.parse(localStorage.getItem(storageKey(userId)) || '[]');
    return Array.isArray(rows) ? rows.filter(r => r?.id && Date.now() - Number(r.createdAt) < KEEP_DAYS_MS) : [];
  } catch {
    return [];
  }
};

const save = (userId: string | null, requests: AssistantRequest[]) => {
  if (!userId) return;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(requests.slice(0, KEEP)));
  } catch {
    // private mode / full storage: the list just won't survive a reload
  }
};

const firstLines = (text: string) => {
  const lines = text
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);
  return { title: lines[0] ?? '', body: lines.slice(1).join(' ') };
};

type State = {
  userId: string | null;
  open: boolean;
  draft: string;
  voice: { blob: Blob; seconds: number } | null;
  sending: boolean;
  error: string;
  requests: AssistantRequest[];
  /** null until the first request: then «دستیار» opens on the empty composer */
  thread: AssistantThread | null;
  notice: AssistantNotice | null;
  hydrate: (userId: string) => void;
  openBar: () => void;
  closeBar: () => void;
  setDraft: (draft: string) => void;
  setVoice: (voice: State['voice']) => void;
  submit: (pageLabel?: string) => Promise<boolean>;
  refreshAll: () => Promise<void>;
  dismissNotice: () => void;
};

export const useDoctorAssistant = create<State>((set, get) => ({
  userId: null,
  open: false,
  draft: '',
  voice: null,
  sending: false,
  error: '',
  requests: [],
  thread: null,
  notice: null,

  hydrate: userId => {
    if (get().userId === userId) return;
    const requests = load(userId);
    set({ userId, requests, thread: loadThread(userId, requests[0]) });
  },

  // the answer the notice told about is in the conversation that opens now: everything is seen
  openBar: () => {
    const requests = get().requests.map(r => ({ ...r, seen: r.answers }));
    save(get().userId, requests);
    set({ open: true, error: '', notice: null, requests });
  },
  closeBar: () => set({ open: false }),
  setDraft: draft => set({ draft }),
  setVoice: voice => set({ voice }),
  dismissNotice: () => set({ notice: null }),

  submit: async pageLabel => {
    const { draft, voice, sending, requests, thread, userId } = get();
    const text = draft.trim();
    if ((!text && !voice) || sending) return false;
    const current = requests[0];
    const mine: AssistantMessage = {
      id: `local-${Date.now()}`,
      body: text || VOICE_ONLY_BODY,
      createdAt: new Date().toISOString(),
      mine: true,
      // the doctor hears their own voice note at once, before support has it
      ...(voice ? { attachments: [{ url: URL.createObjectURL(voice.blob), mimetype: voice.blob.type || 'audio/webm', name: 'voice' }] } : {}),
    };
    set({ sending: true, error: '' });
    try {
      let next: AssistantRequest[] | null = null;
      let nextThread: AssistantThread | null = null;
      if (current) {
        try {
          await replyToAssistant(current.id, text, voice?.blob);
          next = requests.map(r => (r.id === current.id ? { ...r, status: 'working' as const, answers: 0, seen: 0 } : r));
          const base = thread?.ticketId === current.id ? thread : { ticketId: current.id, earlier: [], messages: [] };
          nextThread = { ...base, messages: [...base.messages, mine] };
        } catch (e) {
          // support takes no more replies on that ticket (closed for days): the conversation goes on in a new one
          if (!isReplyRefused(e)) throw e;
        }
      }
      if (!next) {
        const id = await createAssistantTicket(text, pageLabel, voice?.blob);
        const title = (text.split('\n')[0] || VOICE_ONLY_BODY).slice(0, 80);
        next = [{ id, title, createdAt: Date.now(), status: 'working', lastAnswer: '', answers: 0, seen: 0 }, ...requests];
        nextThread = { ticketId: id, earlier: thread ? [...thread.earlier, ...thread.messages] : [], messages: [mine] };
      }
      save(userId, next);
      saveThread(userId, nextThread);
      // the bar stays open: the message is in the conversation, and the doctor closes it when they like
      set({ requests: next.slice(0, KEEP), thread: nextThread, draft: '', voice: null, sending: false });
      return true;
    } catch {
      // the server's own wording can be technical; the doctor only needs to know nothing was lost
      set({ sending: false, error: 'فرستاده نشد؛ متن‌تان سر جایش است. دوباره بفرستید.' });
      return false;
    }
  },

  refreshAll: async () => {
    const { requests: before, open } = get();
    // the open conversation is always re-read; otherwise only what may still change
    const pending = before.filter(
      (r, i) => (open && i === 0) || r.status !== 'done' || Date.now() - r.createdAt < 60 * 60 * 1000,
    );
    if (!pending.length) return;
    const results = await Promise.all(
      pending.map(r =>
        fetchAssistantThread(r.id)
          .then(t => ({ id: r.id, current: t.ticketId, messages: t.messages, ...statusOf(t.messages) }))
          .catch(() => null),
      ),
    );
    let notice: AssistantNotice | null = null;
    const requests = get().requests.map(r => {
      const res = results.find(x => x?.id === r.id);
      if (!res) return r;
      const lastAnswer = res.answers.length ? res.answers[res.answers.length - 1].body : r.lastAnswer;
      if (res.answers.length > r.answers) {
        const { title, body } = firstLines(lastAnswer);
        notice = { kind: 'answer', ticketId: res.current, title: title || 'دستیار جواب داد', body, question: res.status === 'needs_you' };
      }
      const answers = res.answers.length;
      // read where it arrives when the conversation is open; otherwise it waits as unread
      const seen = get().open ? answers : Math.min(r.seen ?? r.answers, answers);
      return { ...r, id: res.current, status: res.status, lastAnswer, answers, seen };
    });
    const head = get().requests[0];
    const fresh = head && results.find(x => x?.id === head.id);
    const thread = get().thread;
    const nextThread =
      fresh && fresh.messages.length
        ? { ticketId: fresh.current, earlier: thread?.earlier ?? [], messages: fresh.messages }
        : thread;
    save(get().userId, requests);
    saveThread(get().userId, nextThread);
    set(state => ({ requests, thread: nextThread, ...(notice && !state.open ? { notice } : {}) }));
  },
}));
