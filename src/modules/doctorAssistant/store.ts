import { create } from 'zustand';
import { RequestStatus, createAssistantTicket, fetchAssistantThread, replyToAssistant, statusOf } from './api';

/**
 * «دستیار» (owner, 2026-11-22): the doctor files a request; the agent that answers support tickets does it a few
 * minutes later; the doctor is told above the bar and can see every recent request and its state.
 * The requests filed from here are remembered on the phone (per user) — they are support tickets underneath.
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
};

export type AssistantNotice = { kind: 'sent' } | { kind: 'answer'; ticketId: string; title: string; body: string };

const KEEP = 10;
const KEEP_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const storageKey = (userId: string) => `doctor-assistant:requests:${userId}`;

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
  /** the request opened in the list; when it waits for the doctor, the composer answers it */
  selectedId: string | null;
  notice: AssistantNotice | null;
  hydrate: (userId: string) => void;
  openBar: (selectId?: string) => void;
  closeBar: () => void;
  setDraft: (draft: string) => void;
  setVoice: (voice: State['voice']) => void;
  select: (id: string | null) => void;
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
  selectedId: null,
  notice: null,

  hydrate: userId => {
    if (get().userId === userId) return;
    set({ userId, requests: load(userId) });
  },

  openBar: selectId =>
    set(state => ({
      open: true,
      error: '',
      selectedId: selectId ?? null,
      notice: state.notice?.kind === 'answer' && state.notice.ticketId === selectId ? null : state.notice,
    })),
  closeBar: () => set({ open: false, selectedId: null }),
  setDraft: draft => set({ draft }),
  setVoice: voice => set({ voice }),
  select: id => set(state => ({ selectedId: state.selectedId === id ? null : id })),
  dismissNotice: () => set({ notice: null }),

  submit: async pageLabel => {
    const { draft, voice, sending, selectedId, requests, userId } = get();
    const text = draft.trim();
    if ((!text && !voice) || sending) return false;
    const replyTo = requests.find(r => r.id === selectedId && r.status === 'needs_you');
    set({ sending: true, error: '' });
    try {
      let next: AssistantRequest[];
      if (replyTo) {
        await replyToAssistant(replyTo.id, text, voice?.blob);
        next = requests.map(r => (r.id === replyTo.id ? { ...r, status: 'working' as const, answers: 0 } : r));
      } else {
        const id = await createAssistantTicket(text, pageLabel, voice?.blob);
        const title = (text.split('\n')[0] || 'پیام صوتی').slice(0, 80);
        next = [{ id, title, createdAt: Date.now(), status: 'working', lastAnswer: '', answers: 0 }, ...requests];
      }
      save(userId, next);
      set({
        requests: next.slice(0, KEEP),
        draft: '',
        voice: null,
        sending: false,
        open: false,
        selectedId: null,
        notice: { kind: 'sent' },
      });
      return true;
    } catch {
      // the server's own wording can be technical; the doctor only needs to know nothing was lost
      set({ sending: false, error: 'فرستاده نشد؛ متن‌تان سر جایش است. دوباره بفرستید.' });
      return false;
    }
  },

  refreshAll: async () => {
    const pending = get().requests.filter(r => r.status !== 'done' || Date.now() - r.createdAt < 60 * 60 * 1000);
    if (!pending.length) return;
    const results = await Promise.all(
      pending.map(r =>
        fetchAssistantThread(r.id)
          .then(t => ({ id: r.id, current: t.ticketId, ...statusOf(t.messages) }))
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
        notice = { kind: 'answer', ticketId: res.current, title: title || 'دستیار جواب داد', body };
      }
      return { ...r, id: res.current, status: res.status, lastAnswer, answers: res.answers.length };
    });
    save(get().userId, requests);
    set(state => ({ requests, ...(notice && !state.open ? { notice } : {}) }));
  },
}));
