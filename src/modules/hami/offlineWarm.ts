import { isNewApp } from '@/common/utils/newAppShell';

const WARM_KEY = 'p24-hami-offline-warm-at';
// light on slow phones and networks (2026-11-19: a doctor on a Redmi with 4G found chats slow with the new app)
const WARM_EVERY_MS = 30 * 60 * 1000;
const FRAME_BUILD_KEY = 'p24-hami-offline-frame-build';
const LIST_PER_PAGE = 50;
const MAX_CHATS = 10;

type TicketRow = { id?: number | string; unread_count?: number | string; marked_unread?: boolean; seen?: boolean };

/** Opening a chat on the server sets the participant's `seen`; a chat with something unread is left untouched. */
const isAlreadyRead = (t: TicketRow) => !(Number(t.unread_count) > 0) && t.marked_unread !== true && t.seen !== false;

/**
 * The chats page pulls more code at run time than its imports name (nested lazy parts). Running it once, hidden,
 * makes every one of those files go through the worker, which keeps them, so the page opens without internet.
 * The list view only reads: it marks nothing as read.
 */
const runChatsPageOnce = () => {
  if (document.getElementById('p24-chats-warm')) return;
  // once per site build: the files only change with a deploy (a whole hidden messenger every few minutes was heavy)
  const build = String((window as any).__NEXT_DATA__?.buildId ?? '');
  try {
    if (build && localStorage.getItem(FRAME_BUILD_KEY) === build) return;
    if (build) localStorage.setItem(FRAME_BUILD_KEY, build);
  } catch {
    // storage blocked: run it
  }
  const frame = document.createElement('iframe');
  frame.id = 'p24-chats-warm';
  frame.src = '/_/chats/';
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;opacity:0;pointer-events:none;border:0';
  const remove = () => frame.remove();
  frame.addEventListener('load', () => window.setTimeout(remove, 20000), { once: true });
  window.setTimeout(remove, 60000);
  document.body.appendChild(frame);
};

/**
 * New app, online, signed in: make the chats work without internet before the user ever opens them.
 *  1. the messenger's code (its chunks are only fetched when a chats page runs; the worker keeps what is fetched)
 *  2. the messages of the most recent already-read chats (the same request and cache as opening a chat)
 * (the chat list is saved by the messenger itself whenever it shows it)
 * At most once every few minutes; every failure is silent — the messenger still saves what the user opens.
 */
export const warmMessengerOffline = async () => {
  if (typeof window === 'undefined' || !isNewApp() || !navigator.onLine) return;
  try {
    const last = Number(localStorage.getItem(WARM_KEY) ?? 0);
    if (Date.now() - last < WARM_EVERY_MS) return;
    localStorage.setItem(WARM_KEY, String(Date.now()));
  } catch {
    // storage blocked: warm anyway
  }

  try {
    await Promise.all([import('@/modules/hami/app/HamiApp'), import('@/modules/hami/screens/ChatsScreen')]);
  } catch {
    // offline or a failed chunk: the next entry tries again
  }
  runChatsPageOnce();

  try {
    const [{ getApiUrl }, { betaArchiveEnabled }, { loadTicketFromNetwork }] = await Promise.all([
      import('@/modules/hami/app/api/client'),
      import('@/modules/hami/app/utils/betaArchive'),
      import('@/modules/hami/app/utils/prefetchTicket'),
    ]);
    const params = new URLSearchParams({ page: '1', per_page: String(LIST_PER_PAGE), hostname: window.location.hostname || '' });
    if (betaArchiveEnabled) params.set('archived', 'exclude');
    const res = await fetch(getApiUrl(`/tickets?${params.toString()}`), { credentials: 'include', headers: { 'Cache-Control': 'no-cache' } });
    if (!res.ok) return;
    const data = await res.json();
    const list: TicketRow[] = data?.status === 'OK' && Array.isArray(data.data) ? data.data : [];
    if (!list.length) return;
    // The chat list itself is NOT saved here: the messenger keeps its own sorted, merged copy (tickets_sidebar) every
    // time it shows the list. Overwriting it with the server's raw first page put a wrongly ordered list on screen —
    // a doctor saw only old and support chats while the real list loaded slowly (2026-11-19).

    for (const ticket of list.filter(isAlreadyRead).slice(0, MAX_CHATS)) {
      if (!navigator.onLine) break;
      // one at a time: never compete with what the user is doing
      await (loadTicketFromNetwork as (id: unknown) => Promise<unknown>)(ticket.id).catch(() => undefined);
    }
  } catch {
    // silent: the messenger keeps its own copies of whatever the user opens
  }
};
