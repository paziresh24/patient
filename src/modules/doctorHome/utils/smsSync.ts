import type { QueryClient } from '@tanstack/react-query';
import {
  defaultTokens,
  parseTokens,
  withRequiredTokens,
  defaultSmsText,
  deleteSmsRule,
  getSmsRules,
  saveSmsRule,
  smsRulesQueryKey,
  stripContent,
  type SmsRule,
  type SmsToken,
} from '../apis/appointmentNotifications';
import { setExtraPending } from './settingsSync';
import { syncLog } from './syncLog';
import { LEGACY_SMS_OUTBOX_KEY, SMS_SYNC_STORAGE_KEY } from './settingsSyncPending';

/**
 * Appointment-SMS switches, built around how that server behaves: its rules are rebuilt by a workflow, so for a few
 * seconds after a change a read can still show the old rule or miss another one, and two writes at once can lose one.
 *
 * So the client never trusts a single answer. What the doctor chose for a message is kept as the WANTED state
 * (localStorage, survives a refresh or another page). The screen shows the server list with the wanted state on top.
 * One loop reads the server, writes whatever still differs (one write at a time, deletes use the server's own rule),
 * and forgets the wanted state only after two reads in a row agree with it.
 */
export type SmsWant = { on: boolean; content?: string; tokens?: SmsToken[] };
/** `failures`: writes the server refused or that did not reach it; `sentAt`: the last write it accepted. */
type Entry = SmsWant & { failures: number; sentAt?: number };
type State = { userId: string | number; wants: Record<string, Entry> };

const STORAGE_KEY = SMS_SYNC_STORAGE_KEY;
const MAX_FAILURES = 6;
/** The server's list can take this long to show an accepted change; the write is repeated only after it. */
const SERVER_LAG_MS = 12_000;
const PAUSE_MS = 2_500;
const RETRY_MS = 8_000;

const key = (event: string, receiver: string) => `${event}:${receiver}`;
/** A pause the doctor's next tap cuts short, so a new choice never waits for the previous round. */
let wake: (() => void) | null = null;
const pause = (ms: number) =>
  new Promise<void>(resolve => {
    const timer = setTimeout(() => {
      wake = null;
      resolve();
    }, ms);
    wake = () => {
      clearTimeout(timer);
      wake = null;
      resolve();
    };
  });

const load = (): State | null => {
  if (typeof window === 'undefined') return null;
  try {
    window.localStorage.removeItem(LEGACY_SMS_OUTBOX_KEY); // the old queue, replaced by this one
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as State | null;
  } catch {
    return null;
  }
};
let state: State | null = load();
let queryClient: QueryClient | null = null;
let running = false;
/** Bumped by every new choice (and by a reset): agreement counted before it does not count. */
let generation = 0;
let loop = 0;
const listeners = new Set<() => void>();

const count = () => (state ? Object.keys(state.wants).length : 0);
const changed = () => {
  try {
    if (count()) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // private mode / quota: still works for this page
  }
  setExtraPending(count());
  listeners.forEach(listener => listener());
};

export const subscribeSmsWants = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const sameText = (a?: string, b?: string) => stripContent(a ?? '').trim() === stripContent(b ?? '').trim();
const sameTokens = (have: SmsRule, want: SmsToken[]) =>
  parseTokens(have.objectofcontent).slice().sort().join() === withRequiredTokens(have.receivers, want).slice().sort().join();
const agrees = (have: SmsRule | undefined, want: SmsWant) =>
  want.on
    ? !!have && (want.content == null || sameText(have.content, want.content)) && (!want.tokens || sameTokens(have, want.tokens))
    : !have;
const findRule = (list: SmsRule[], k: string) => list.find(rule => key(rule.events, rule.receivers) === k);

/** The server list as the doctor should see it: every wanted change already in place. */
export const withWants = (userId: string | number | undefined, list: SmsRule[]): SmsRule[] => {
  if (!state || String(state.userId) !== String(userId) || !count()) return list;
  let result = list;
  Object.entries(state.wants).forEach(([k, want]) => {
    const [events, receivers] = k.split(':');
    const have = findRule(result, k);
    if (!want.on) result = result.filter(rule => rule !== have);
    // the attachments (patient name, time…) too, so the message shows whole at once, not only after the server answers
    else if (!have)
      result = [
        ...result,
        {
          events,
          receivers,
          channels: 'sms',
          content: want.content ?? defaultSmsText(events, receivers),
          objectofcontent: JSON.stringify(withRequiredTokens(receivers, want.tokens ?? defaultTokens(receivers))),
        } as SmsRule,
      ];
    else if (want.content != null || want.tokens)
      result = result.map(rule =>
        rule === have
          ? {
              ...rule,
              ...(want.content != null && { content: want.content }),
              ...(want.tokens && { objectofcontent: JSON.stringify(withRequiredTokens(receivers, want.tokens)) }),
            }
          : rule,
      );
  });
  return result;
};

/** The doctor's choice for one message: shown at once, sent in the background. */
export const wantSms = (userId: string | number, event: string, receiver: string, want: SmsWant) => {
  if (!state || String(state.userId) !== String(userId)) state = { userId, wants: {} };
  state.wants[key(event, receiver)] = { ...want, failures: 0 };
  syncLog('SMS-WANT', `${key(event, receiver)} ${want.on ? 'on' : 'off'}`);
  generation += 1;
  changed();
  wake?.();
  void runSmsSync();
};

const isRefusal = (error: unknown) => {
  const status = (error as { response?: { status?: number } })?.response?.status;
  return !!status && status >= 400 && status < 500 && status !== 408 && status !== 429;
};

const write = async (userId: string | number, k: string, want: SmsWant, have: SmsRule | undefined) => {
  const [event, receiver] = k.split(':');
  if (want.on) {
    await saveSmsRule({
      userId,
      event,
      receiver,
      content: want.content ?? defaultSmsText(event, receiver),
      tokens: want.tokens ?? defaultTokens(receiver),
    });
  } else if (have) {
    await deleteSmsRule(have);
  }
};

export const runSmsSync = async () => {
  if (running || !count()) return;
  running = true;
  loop += 1;
  const mine = loop;
  const started = generation;
  let agreed = 0;
  let agreedAt = generation;
  try {
    while (state && count()) {
      if (mine !== loop || generation < started) return; // reset (tests)
      const { userId } = state;
      const snapshot = { ...state.wants };
      let server: SmsRule[];
      try {
        server = await getSmsRules(userId);
      } catch {
        await pause(RETRY_MS);
        continue;
      }
      if (state?.userId !== userId) continue;
      const differing = Object.entries(snapshot).filter(([k, want]) => !agrees(findRule(server, k), want));
      syncLog('SMS-READ', `server=[${server.map(r => key(r.events, r.receivers)).sort().join(',')}] differ=[${differing.map(([k]) => k).join(',')}]`);

      if (!differing.length) {
        agreed = agreedAt === generation ? agreed + 1 : 1;
        agreedAt = generation;
        if (agreed >= 2) {
          // Settled: forget only the choices that were checked, not one made in the meantime.
          Object.entries(snapshot).forEach(([k, want]) => state?.wants[k] === want && delete state.wants[k]);
          if (!count()) queryClient?.setQueryData(smsRulesQueryKey(userId), server);
          changed();
          agreed = 0;
          continue;
        }
        await pause(PAUSE_MS);
        continue;
      }

      agreed = 0;
      let failed = false;
      for (const [k, want] of differing) {
        if (state?.wants[k] !== want) continue; // changed again meanwhile: the next round takes the new choice
        if (want.sentAt && Date.now() - want.sentAt < SERVER_LAG_MS) continue; // accepted, the list has not caught up yet
        try {
          syncLog('SMS-WRITE', `${k} ${want.on ? 'on' : 'off'}`);
          await write(userId, k, want, findRule(server, k));
          want.sentAt = Date.now();
        } catch (error) {
          failed = true;
          want.failures += 1;
          syncLog('SMS-FAIL', `${k} ${(error as { response?: { status?: number } })?.response?.status ?? (error as Error)?.message}`);
          if (isRefusal(error)) want.failures = MAX_FAILURES;
        }
        if (want.failures >= MAX_FAILURES && state?.wants[k] === want) {
          // The server would not take it: the switch goes back to what the server has.
          syncLog('SMS-GIVEUP', k);
          delete state.wants[k];
        }
        changed();
      }
      await pause(failed ? RETRY_MS : PAUSE_MS);
    }
  } finally {
    if (mine === loop) running = false;
  }
};

/** Called once at the app root: whatever a refresh or another page left waiting is finished from here. */
export const startSmsSync = (client: QueryClient) => {
  queryClient = client;
  setExtraPending(count());
  void runSmsSync();
};

/** For tests. */
export const resetSmsSync = () => {
  state = null;
  generation = -1_000_000;
  loop += 1;
  running = false;
  wake?.();
  changed();
};
