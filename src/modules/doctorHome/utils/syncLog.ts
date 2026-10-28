/**
 * A small log of what the settings queues did (changes queued, sent, answered, retried, dropped; lists read from the
 * server and what was shown), kept in localStorage so a problem seen on a phone can be read afterwards.
 */
const KEY = 'p24-sync-log';
const MAX = 400;
export const syncLog = (event: string, detail = '') => {
  if (typeof window === 'undefined') return;
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as string[];
    list.push(`${new Date().toISOString().slice(11, 23)} ${event} ${detail}`.trim());
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    // storage unavailable
  }
};
