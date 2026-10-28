import Skeleton from '@/common/components/atom/skeleton';
import Switch from '@/common/components/atom/switch';
import AppBar from '@/common/components/layouts/appBar';
import {
  SETTINGS_PAGE_BG,
  SettingsActionRow,
  SettingsBarActionHost,
  SettingsDone,
  SettingsRadio,
  SettingsRow,
  SettingsSection,
} from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { RowsSkeleton } from './chatSettingsUi';
import { DsDrawer } from '../DsDrawer';
import { getSecretaryNumber, secretaryNumberKey } from '../../apis/secretaryNumber';
import { SecretaryNumberSheet } from './SecretaryNumberSheet';
import { setExtraPending } from '../../utils/settingsSync';
import { syncLog } from '../../utils/syncLog';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, CalendarClock, CalendarX, Check, MessageSquarePlus, Pencil, Plus, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  DEFAULT_TOKENS,
  SMS_TOKENS,
  defaultSmsText,
  deleteSmsRule,
  eventLabel,
  getSmsCatalog,
  getSmsRules,
  parseTokens,
  receiverLabel,
  receiversForEvent,
  saveSmsRule,
  smsPreview,
  smsRulesQueryKey,
  stripContent,
  type SmsRule,
  type SmsToken,
} from '../../apis/appointmentNotifications';

const EVENT_ICONS: Record<string, { icon: LucideIcon; color: string }> = {
  'submit-book': { icon: CalendarCheck, color: 'bg-green-500' },
  'delete-book': { icon: CalendarX, color: 'bg-red-500' },
  'remind-book': { icon: CalendarClock, color: 'bg-amber-500' },
};
const eventIcon = (code: string) => EVENT_ICONS[code] ?? EVENT_ICONS['submit-book'];

/** `?sms=new` or `?sms=<index>` opens the editor over the «اعلان‌ها» screen (Android back closes it). */
const QUERY_KEY = 'sms';

/**
 * The rule list is rebuilt by a workflow on the server, so right after a switch the list can still show the old
 * state for a while. A switch the doctor just flipped therefore stays as they set it until the server agrees
 * (re-checked every few seconds, for at most PENDING_MS) instead of snapping back.
 */
const PENDING_MS = 5 * 60_000;
/** Per-SMS price the notifications service bills; the invoice is issued to the doctor at month end (opium-dashboard's notifications page says the same). */
const SMS_PRICE_TOMAN = '۷۵۰';

const PENDING_STORAGE_KEY = 'p24-sms-pending-switches';
/** Kept in sessionStorage too: a refresh while the server is still catching up must not show the old state again. */
const loadPending = () => {
  const map = new Map<string, { on: boolean; until: number; rule?: SmsRule }>();
  if (typeof window === 'undefined') return map;
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(PENDING_STORAGE_KEY) ?? '[]') as Array<[string, { on: boolean; until: number; rule?: SmsRule }]>;
    stored.forEach(([key, value]) => value.until > Date.now() && map.set(key, value));
  } catch {
    // unreadable storage: start empty
  }
  return map;
};
const pending = loadPending();
const savePending = () => {
  try {
    window.sessionStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(Array.from(pending.entries())));
  } catch {
    // private mode / quota
  }
};
/** For tests: forget switches still waiting for the server. */
export const resetPendingSmsSwitches = () => {
  pending.clear();
  outbox.length = 0;
  saveOutbox();
  lastKnown = [];
  savePending();
};
const pendingKey = (event: string, receiver: string) => `${event}:${receiver}`;
/**
 * While the server rebuilds the doctor's rules after a change, a read can come back with some of the other rules missing
 * for a moment. Such a rule was on a second ago and nobody switched it off, so it stays on until the list is quiet again.
 */
let lastKnown: SmsRule[] = [];
const sameRule = (a: SmsRule, b: SmsRule) => a.events === b.events && a.receivers === b.receivers;
/**
 * The server is told one change at a time (two at once make its workflow drop one), and every change waits in a
 * list kept in localStorage until the server has taken it. A refresh or leaving the page with changes still waiting
 * therefore loses nothing: the rest is sent when any page of the app loads again.
 */
type Op = { id: string; attempts?: number; kind: 'save' | 'delete'; userId: string | number; event: string; receiver: string; content?: string; tokens?: SmsToken[]; rule?: SmsRule };
const OUTBOX_KEY = 'p24-sms-outbox';
const outbox: Op[] = (() => {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(window.localStorage.getItem(OUTBOX_KEY) ?? '[]') as Op[];
  } catch {
    return [];
  }
})();
const saveOutbox = () => {
  setExtraPending(outbox.length);
  try {
    window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox));
  } catch {
    // private mode / quota
  }
};
const waiters = new Map<string, { resolve: () => void; reject: (error: unknown) => void }>();
const afterOp = new Set<() => void>();
let draining = false;
/**
 * The server finds the rule to delete by its exact text and tokens. A rule switched on a moment ago exists in our list only
 * as a stand-in, so deleting from it "succeeds" without removing anything. The real rule is read first.
 */
const sendDelete = async (op: Op) => {
  let rule = op.rule as SmsRule;
  try {
    const fresh = (await getSmsRules(op.userId)).find(item => item.events === op.event && item.receivers === op.receiver);
    if (fresh) rule = fresh;
  } catch {
    // the stand-in is the best we have
  }
  return deleteSmsRule(rule);
};
const send = (op: Op) =>
  op.kind === 'save'
    ? saveSmsRule({ userId: op.userId, event: op.event, receiver: op.receiver, content: op.content ?? '', tokens: op.tokens ?? [] })
    : sendDelete(op);
const RETRY_AFTER_MS = [2_000, 5_000, 10_000, 20_000, 30_000, 60_000];
const sleepMs = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
/** Kept for finding out why a change did not stick (read from the console / devtools). */
const noteFailure = (op: Op, error: unknown) => {
  try {
    const key = 'p24-sms-errors';
    const list = JSON.parse(window.localStorage.getItem(key) ?? '[]') as string[];
    const status = (error as { response?: { status?: number } })?.response?.status;
    list.push(`${new Date().toISOString()} ${op.kind} ${op.event}:${op.receiver} try ${op.attempts ?? 1} ${status ?? (error as Error)?.message ?? ''}`);
    window.localStorage.setItem(key, JSON.stringify(list.slice(-40)));
  } catch {
    // storage unavailable
  }
};
const drain = async () => {
  if (draining) return;
  draining = true;
  try {
    while (outbox.length) {
      const op = outbox[0];
      try {
        syncLog('SMS-SEND', `${op.kind} ${op.event}:${op.receiver} try ${(op.attempts ?? 0) + 1}`);
        await send(op);
        syncLog('SMS-OK', `${op.kind} ${op.event}:${op.receiver}`);
        waiters.get(op.id)?.resolve();
      } catch (error) {
        op.attempts = (op.attempts ?? 0) + 1;
        noteFailure(op, error);
        syncLog('SMS-FAIL', `${op.kind} ${op.event}:${op.receiver} try ${op.attempts} status=${(error as { response?: { status?: number } })?.response?.status ?? (error as Error)?.message}`);
        saveOutbox();
        // A weak connection or a busy server is not a refusal: the change stays on screen and is tried again, later ones wait behind it.
        if (op.attempts <= RETRY_AFTER_MS.length) {
          await sleepMs(RETRY_AFTER_MS[op.attempts - 1]);
          continue;
        }
        pending.delete(pendingKey(op.event, op.receiver));
        savePending();
        waiters.get(op.id)?.reject(error);
      }
      outbox.shift();
      saveOutbox();
      waiters.delete(op.id);
      afterOp.forEach(listener => listener());
    }
  } finally {
    draining = false;
  }
};
const enqueue = (op: Omit<Op, 'id'>) =>
  new Promise<void>((resolve, reject) => {
    syncLog('SMS-QUEUE', `${op.kind} ${op.event}:${op.receiver}`);
    const full = { ...op, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
    outbox.push(full);
    saveOutbox();
    waiters.set(full.id, { resolve, reject });
    void drain();
  });
if (typeof window !== 'undefined' && outbox.length) setTimeout(() => void drain(), 0);

const withPending = (data: SmsRule[]): SmsRule[] => {
  const now = Date.now();
  let list = pending.size ? [...data, ...lastKnown.filter(known => !data.some(rule => sameRule(rule, known)))] : data;
  pending.forEach(({ on, until, rule }, key) => {
    const [event, receiver] = key.split(':');
    // A switch is settled by what the SERVER shows, never by the remembered list (it already holds the optimistic rule).
    const fromServer = data.find(rule => rule.events === event && rule.receivers === receiver);
    const has = list.some(rule => rule.events === event && rule.receivers === receiver);
    const server = fromServer ?? list.find(rule => rule.events === event && rule.receivers === receiver);
    // An edit is done once the server shows the new text too, not only once the rule exists.
    const sameText = !rule || (!!fromServer && stripContent(fromServer.content).trim() === stripContent(rule.content).trim());
    // While its own change is still queued or on the way, a read cannot say anything about it.
    const inFlight = outbox.some(op => op.event === event && op.receiver === receiver);
    if (until < now || (!inFlight && !!fromServer === on && (!on || sameText))) {
      pending.delete(key);
      savePending();
    } else if (on) {
      const next = rule ?? { events: event, receivers: receiver, channels: 'sms', content: defaultSmsText(event, receiver) };
      list = has ? list.map(item => (item === server ? { ...item, ...next } : item)) : [...list, next];
    } else {
      list = list.filter(rule => !(rule.events === event && rule.receivers === receiver));
    }
  });
  lastKnown = list;
  return list;
};

const useSmsData = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  const rules = useQuery(smsRulesQueryKey(userId), () => getSmsRules(userId as string | number), {
    enabled: !!userId,
    refetchInterval: () => (pending.size ? 4000 : false),
  });
  const [tick, rerender] = useReducer((n: number) => n + 1, 0);
  const queryClient = useQueryClient();
  // A change that was left waiting by a refresh is sent from here too; each answer refreshes the list.
  useEffect(() => {
    const listener = () => queryClient.invalidateQueries(smsRulesQueryKey(userId));
    afterOp.add(listener);
    if (outbox.length) void drain();
    return () => {
      afterOp.delete(listener);
    };
  }, [queryClient, userId]);
  // `tick` is in the deps on purpose: a flipped switch is recorded in `pending` (outside React state), and only a new tick makes the list pick it up at once instead of after the server round trip.
  const merged = useMemo(() => {
    const result = withPending(rules.data ?? []);
    const name = (list: SmsRule[]) => list.map(rule => `${rule.events}:${rule.receivers}`).sort().join(',');
    syncLog('SMS-LIST', `server=[${name(rules.data ?? [])}] shown=[${name(result)}] pending=[${Array.from(pending.entries()).map(([key, value]) => `${key}=${value.on ? 'on' : 'off'}`).join(',')}] outbox=${outbox.length}`);
    return result;
  }, [rules.data, rules.dataUpdatedAt, rules.isFetching, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const catalog = useQuery(['appointment-sms-catalog'], getSmsCatalog, { staleTime: Infinity });
  return { userId, rules: { ...rules, data: rules.data ? merged : undefined }, catalog, rerender };
};

const RECEIVER_ORDER: Array<{ name: string; short: string; title: string; footer: string }> = [
  { name: 'patient', short: 'بیمار', title: 'پیامک نوبت به بیمار', footer: 'بیمار بعد از ثبت یا لغو نوبت و پیش از ویزیت، این پیامک‌ها را می‌گیرد. برای ویرایش متن، روی هر ردیف بزنید.' },
  { name: 'assistant', short: 'منشی', title: 'پیامک نوبت به منشی', footer: 'به شمارهٔ منشی‌ای می‌رود که در اطلاعات مطب ثبت کرده‌اید؛ با هر نوبت تازه یا لغوشده خبردار می‌شود تا هماهنگ کند.' },
  { name: 'doctor', short: 'خودتان', title: 'پیامک نوبت به خودتان', footer: 'شمارهٔ خودتان هم با هر نوبت تازه یا لغوشده پیامک می‌گیرد.' },
];
const EVENT_WHEN: Record<string, string> = {
  'submit-book': 'وقتی نوبت ثبت شد',
  'delete-book': 'وقتی نوبت لغو شد',
  'remind-book': 'یادآوری پیش از نوبت',
};
const EVENT_ORDER = ['submit-book', 'delete-book', 'remind-book'];

/**
 * «پیامک نوبت‌ها»: the automatic SMS around an appointment, laid out by who receives it (patient, secretary,
 * the doctor) with one switch per event, so «what does my secretary get?» is answered at a glance.
 * Tapping a row edits the text; the switch turns that message on (default text) or off.
 */
export const AppointmentSmsSection = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId, rules, rerender } = useSmsData();
  const [costSheetOpen, setCostSheetOpen] = useState(false);
  // The price is told once per visit to this page: switching several SMS on in a row never stops the doctor again.
  const costNoteShown = useRef(false);
  // The secretary's number: an SMS to the secretary needs one, so turning it on without a number asks for it first.
  const secretary = useQuery(secretaryNumberKey, getSecretaryNumber, { retry: false, staleTime: 60_000 });
  const [secretarySheet, setSecretarySheet] = useState<{ open: boolean; enableEvent: string | null }>({ open: false, enableEvent: null });
  const open = (value: string) =>
    router.push({ query: { ...router.query, [QUERY_KEY]: value } }, undefined, { shallow: true, scroll: false });
  const list = rules.data ?? [];
  const find = (event: string, receiver: string) => list.findIndex(rule => rule.events === event && rule.receivers === receiver);

  const toggle = useMutation(
    async ({ event, receiver, on, rule }: { event: string; receiver: string; on: boolean; rule?: SmsRule }) => {
      if (on) {
        await enqueue({ kind: 'save', userId: userId as string | number, event, receiver, content: defaultSmsText(event, receiver), tokens: [...DEFAULT_TOKENS] });
      } else {
        // `rule` was read at the tap, before the switch flipped: by the time this runs the shown list no longer has it.
        if (rule) await enqueue({ kind: 'delete', userId: userId as string | number, event, receiver, rule });
      }
    },
    {
      // The switch flips at once; the server answer only confirms (or rolls back) it.
      // No cancelQueries here: it waits for a slow in-flight fetch, which is exactly the lag we are removing.
      onMutate: ({ event, receiver, on }) => {
        pending.set(pendingKey(event, receiver), { on, until: Date.now() + PENDING_MS });
        savePending();
        rerender();
        // Turning an SMS on costs money: say so — once per visit.
        if (on && !costNoteShown.current) {
          costNoteShown.current = true;
          setCostSheetOpen(true);
        }
      },
      onError: (_error, { event, receiver }) => {
        pending.delete(pendingKey(event, receiver));
        savePending();
        rerender();
        setCostSheetOpen(false);
        // The switch simply goes back to its old position.
      },
      onSettled: () => queryClient.invalidateQueries(smsRulesQueryKey(userId)),
    },
  );

  const requestToggle = (event: string, receiver: string, on: boolean) => {
    if (on && receiver === 'assistant' && secretary.isSuccess && !secretary.data) {
      setSecretarySheet({ open: true, enableEvent: event });
      return;
    }
    syncLog('SMS-TAP', `${event}:${receiver} -> ${on ? 'on' : 'off'}`);
    toggle.mutate({ event, receiver, on, rule: on ? undefined : list[find(event, receiver)] });
  };

  return (
    <>
      {rules.isLoading && <RowsSkeleton rows={3} />}
      {!rules.isLoading && (
        <>
          {EVENT_ORDER.map(event => {
            const { icon: Icon } = eventIcon(event);
            const receivers = RECEIVER_ORDER.filter(({ name }) => event !== 'remind-book' || name === 'patient');
            return (
              <SettingsSection key={event} title={EVENT_WHEN[event] ?? eventLabel(event)}>
                <div className="flex items-center gap-1.5 px-4 pb-3 pt-1">
                  <Icon size={17} strokeWidth={1.9} className="shrink-0 text-[#6d7883]" aria-hidden />
                  <span className="shrink-0 pe-1 text-[12px] text-[#8a8a8a]">پیامک برای</span>
                  {receivers.map(({ name, short, title }) => {
                    const index = find(event, name);
                    const on = index >= 0;
                    return (
                      <span
                        key={name}
                        className={classNames(
                          'inline-flex h-7 shrink-0 items-center overflow-hidden rounded-full border text-[12.5px] font-medium',
                          'transition-colors duration-150',
                          on ? 'border-primary bg-primary text-white' : 'border-dashed border-[#c9c9c9] bg-white text-[#666]',
                        )}
                      >
                        <button
                          type="button"
                          aria-pressed={on}
                          aria-label={`${eventLabel(event)}، ${title}`}
                          onClick={() => requestToggle(event, name, !on)}
                          className="inline-flex h-full items-center gap-1 ps-2 pe-2.5 active:opacity-70"
                        >
                          {!on && <Plus size={13} strokeWidth={2.4} aria-hidden />}
                          {short}
                        </button>
                        {on && (
                          <button
                            type="button"
                            aria-label={`ویرایش متن پیامک ${short}`}
                            onClick={() => open(String(index))}
                            className="inline-flex h-full w-6 items-center justify-center border-s border-white/30 active:opacity-70"
                          >
                            <Pencil size={11} strokeWidth={2.4} aria-hidden />
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
              </SettingsSection>
            );
          })}
        </>
      )}
      <DsDrawer open={costSheetOpen} onOpenChange={setCostSheetOpen} title="هزینهٔ پیامک" description="هزینهٔ ارسال پیامک نوبت">
        <div className="px-5 pb-5 pt-1">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Check size={22} strokeWidth={2.6} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold leading-6 text-[#222]">پیامک فعال شد</p>
              <p className="text-[13px] leading-6 text-[#6b6b6b]">
                هزینهٔ هر پیامک <b className="text-[#222]">{SMS_PRICE_TOMAN} تومان</b>؛ پایان هر ماه با فاکتور حساب می‌شود.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCostSheetOpen(false)}
            className="mt-4 h-11 w-full rounded-[12px] bg-primary text-[15px] font-semibold text-white active:opacity-90"
          >
            متوجه شدم
          </button>
        </div>
      </DsDrawer>
      <SecretaryNumberSheet
        open={secretarySheet.open}
        onOpenChange={open => setSecretarySheet(prev => ({ ...prev, open }))}
        current={secretary.data ?? ''}
        onSaved={() => {
          const event = secretarySheet.enableEvent;
          if (event) toggle.mutate({ event, receiver: 'assistant', on: true });
        }}
      />
      <AppointmentSmsEditor />
    </>
  );
};

export default AppointmentSmsSection;

const AppointmentSmsEditor = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId, rules, catalog } = useSmsData();
  const secretary = useQuery(secretaryNumberKey, getSecretaryNumber, { retry: false, staleTime: 60_000 });
  const [secretarySheetOpen, setSecretarySheetOpen] = useState(false);
  const doctorName = useUserInfoStore(state => `${state.info?.name ?? ''} ${state.info?.family ?? ''}`.trim());
  const param = typeof router.query[QUERY_KEY] === 'string' ? (router.query[QUERY_KEY] as string) : null;
  const isNew = param === 'new' || !!param?.startsWith('new:');
  const [presetEvent, presetReceiver] = param?.startsWith('new:') ? param.split(':').slice(1) : [];
  const editing: SmsRule | null = param && !isNew ? rules.data?.[Number(param)] ?? null : null;
  const open = isNew || !!editing;

  const [event, setEvent] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [receiver, setReceiver] = useState('');
  const [content, setContent] = useState('');
  const [tokens, setTokens] = useState<SmsToken[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const events = catalog.data?.events ?? [];
  const receivers = useMemo(() => receiversForEvent(event, catalog.data?.receivers ?? []), [event, catalog.data]);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (editing) {
      setEvent(editing.events);
      setReceiver(editing.receivers);
      setContent(stripContent(editing.content));
      setTokens(parseTokens(editing.objectofcontent));
    } else if (events.length) {
      const first = events.find(e => e.name === (presetEvent || 'submit-book'))?.name ?? events[0].name;
      const to = receiversForEvent(first, catalog.data?.receivers ?? []);
      const who = to.find(r => r.name === (presetReceiver || 'patient'))?.name ?? to[0]?.name ?? '';
      setEvent(first);
      setReceiver(who);
      setContent(defaultSmsText(first, who));
      setTokens([...DEFAULT_TOKENS]);
    }
    // Reset only when the editor opens or the rule changes, not on every catalog refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, events.length]);

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [open]);

  const close = () => router.back();
  const refresh = () => queryClient.invalidateQueries(smsRulesQueryKey(userId));

  const [saveError, setSaveError] = useState('');
  const listKey = smsRulesQueryKey(userId);
  /** Puts the change into the list behind this screen right now; the returned function takes it back if the server refuses. */
  const applyNow = (rule: Pick<SmsRule, 'events' | 'receivers'>, entry: { on: boolean; rule?: SmsRule }) => {
    const key = pendingKey(rule.events, rule.receivers);
    const previousEntry = pending.get(key);
    const previousList = queryClient.getQueryData<SmsRule[]>(listKey);
    pending.set(key, { ...entry, until: Date.now() + PENDING_MS });
    savePending();
    queryClient.setQueryData<SmsRule[]>(listKey, old => withPending(old ?? []));
    return () => {
      if (previousEntry) pending.set(key, previousEntry);
      else pending.delete(key);
      savePending();
      queryClient.setQueryData(listKey, previousList);
      refresh();
    };
  };

  // Both close the screen at once with the list already updated; a refusal puts the old list back.
  const save = useMutation(() => enqueue({ kind: 'save', userId: userId as string | number, event, receiver, content: content.trim(), tokens }), {
    onMutate: () => {
      const rule: SmsRule = { ...(editing ?? {}), events: event, receivers: receiver, channels: 'sms', content: content.trim() } as SmsRule;
      const undo = applyNow(rule, { on: true, rule });
      close();
      return undo;
    },
    onError: (_error, _vars, undo) => (undo as (() => void) | undefined)?.(),
    onSuccess: refresh,
  });
  const remove = useMutation(() => enqueue({ kind: 'delete', userId: userId as string | number, event: (editing as SmsRule).events, receiver: (editing as SmsRule).receivers, rule: editing as SmsRule }), {
    onMutate: () => {
      const undo = applyNow(editing as SmsRule, { on: false });
      close();
      return undo;
    },
    onError: (_error, _vars, undo) => (undo as (() => void) | undefined)?.(),
    onSuccess: refresh,
  });

  if (!open) return null;

  const pickEvent = (name: string) => {
    const to = receiversForEvent(name, catalog.data?.receivers ?? []);
    const who = to.some(r => r.name === receiver) ? receiver : to[0]?.name ?? '';
    // Replace the text only while it is still the default one.
    if (!content.trim() || content === defaultSmsText(event, receiver)) setContent(defaultSmsText(name, who));
    setEvent(name);
    setReceiver(who);
  };
  const pickReceiver = (name: string) => {
    if (!content.trim() || content === defaultSmsText(event, receiver)) setContent(defaultSmsText(event, name));
    setReceiver(name);
  };
  const toggleToken = (id: SmsToken, on: boolean) =>
    setTokens(prev => (on ? [...prev.filter(t => t !== id), id] : prev.filter(t => t !== id)));

  const title = editing ? `${eventLabel(editing.events)}، پیامک به ${receiverLabel(editing.receivers)}` : 'پیامک خودکار جدید';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onScroll={e => setScrolled(e.currentTarget.scrollTop > 2)}
      className={classNames(
        'fixed inset-0 z-[60] flex flex-col overflow-y-auto overscroll-contain animate-[profileScreenIn_220ms_cubic-bezier(0.2,0,0,1)]',
        SETTINGS_PAGE_BG,
      )}
    >
      <SettingsBarActionHost
        renderBar={done => (
          <AppBar
            title={title}
            backButton
            onBackClick={close}
            notification={false}
            largeTitle
            className={classNames(
              'shrink-0 !shadow-none transition-colors duration-150',
              scrolled ? '!bg-white shadow-[0_1px_0_rgba(0,0,0,0.06)]' : '!bg-[#F2F2F2]',
            )}
            actionButton={done}
          />
        )}
      >
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 px-3 pb-6 pt-1">
          {editing ? null : !catalog.data ? (
            <SettingsSection>
              <div className="flex min-h-[46px] items-center px-4">
                <Skeleton w="50%" h="0.875rem" rounded="md" />
              </div>
            </SettingsSection>
          ) : (
            <>
              <SettingsSection title="چه زمانی؟">
                {events.map(item => {
                  const { icon, color } = eventIcon(item.name);
                  return (
                    <SettingsRow
                      key={item.name}
                      icon={icon}
                      iconColor={color}
                      title={eventLabel(item.name, item.Title)}
                      onClick={() => pickEvent(item.name)}
                      end={<SettingsRadio checked={event === item.name} />}
                    />
                  );
                })}
              </SettingsSection>
              <SettingsSection
                title="برای چه کسی؟"
                footer={event === 'remind-book' ? 'یادآور نوبت فقط برای بیمار فرستاده می‌شود.' : undefined}
              >
                {receivers.map(item => (
                  <SettingsRow
                    key={item.name}
                    title={receiverLabel(item.name, item.Title)}
                    onClick={() => pickReceiver(item.name)}
                    end={<SettingsRadio checked={receiver === item.name} />}
                  />
                ))}
              </SettingsSection>
            </>
          )}

          {receiver === 'assistant' && (
            <SettingsSection>
              <SettingsRow
                title="شمارهٔ منشی"
                value={secretary.data ? <bdi dir="ltr">{secretary.data}</bdi> : 'ثبت‌نشده'}
                onClick={() => setSecretarySheetOpen(true)}
              />
            </SettingsSection>
          )}

          <SettingsSection title="متن پیامک" footer={saveError ? <span className="text-red-500">{saveError}</span> : undefined}>
            <label className="block px-4 py-2">
              <textarea
                ref={textRef}
                value={content}
                rows={3}
                maxLength={300}
                onChange={e => {
                  setContent(e.target.value);
                  setSaveError('');
                }}
                placeholder="متن پیامک را بنویسید"
                className="block w-full resize-none bg-transparent text-[15px] leading-6 text-[#222] outline-none focus:outline-none focus-visible:outline-none placeholder:text-[#a3a3a3]"
              />
            </label>
          </SettingsSection>

          <SettingsSection title="پیوست به متن" footer="این موارد زیر متن شما در پیامک می‌آید.">
            {SMS_TOKENS.map(token => (
              <SettingsRow
                key={token.id}
                title={token.label}
                onClick={() => toggleToken(token.id, !tokens.includes(token.id))}
                end={
                  <span onClick={e => e.stopPropagation()}>
                    <Switch
                      checked={tokens.includes(token.id)}
                      aria-label={token.label}
                      onChange={e => toggleToken(token.id, e.target.checked)}
                    />
                  </span>
                }
              />
            ))}
          </SettingsSection>

          <SettingsSection title="پیش‌نمایش">
            <div className="px-4 py-3">
              <p className="w-fit max-w-[85%] whitespace-pre-line rounded-[16px] rounded-ss-[4px] bg-[#EFEFF4] px-3 py-2 text-[13px] leading-6 text-[#222]">
                {smsPreview(content, tokens, doctorName) || '—'}
              </p>
            </div>
          </SettingsSection>

          {editing && (
            <SettingsSection>
              <SettingsRow
                title={confirmDelete ? 'برای حذف دوباره بزنید' : 'حذف این پیامک خودکار'}
                tone="danger"
                onClick={() => (confirmDelete ? remove.mutate() : setConfirmDelete(true))}
              />
            </SettingsSection>
          )}

          <SettingsDone
            label="ذخیره"
            loading={save.isLoading || remove.isLoading}
            disabled={!event || !receiver}
            onClick={() => {
              if (!content.trim()) {
                setSaveError('متن پیامک را بنویسید.');
                textRef.current?.focus();
                return;
              }
              save.mutate();
            }}
          />
        </div>
      </SettingsBarActionHost>
      <SecretaryNumberSheet open={secretarySheetOpen} onOpenChange={setSecretarySheetOpen} current={secretary.data ?? ''} />
    </div>
  );
};
