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
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, CalendarClock, CalendarX, Check, FileText, MessageSquarePlus, Plus, Wallet, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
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
const PENDING_MS = 60_000;
/** Per-SMS price the notifications service bills; the invoice is issued to the doctor at month end (opium-dashboard's notifications page says the same). */
const SMS_PRICE_TOMAN = '۷۵۰';
const pending = new Map<string, { on: boolean; until: number }>();
/** For tests: forget switches still waiting for the server. */
export const resetPendingSmsSwitches = () => pending.clear();
const pendingKey = (event: string, receiver: string) => `${event}:${receiver}`;
const withPending = (data: SmsRule[]): SmsRule[] => {
  const now = Date.now();
  let list = data;
  pending.forEach(({ on, until }, key) => {
    const [event, receiver] = key.split(':');
    const has = list.some(rule => rule.events === event && rule.receivers === receiver);
    if (until < now || has === on) {
      pending.delete(key);
    } else if (on) {
      list = [...list, { events: event, receivers: receiver, channels: 'sms', content: defaultSmsText(event, receiver) }];
    } else {
      list = list.filter(rule => !(rule.events === event && rule.receivers === receiver));
    }
  });
  return list;
};

const useSmsData = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  const rules = useQuery(smsRulesQueryKey(userId), () => getSmsRules(userId as string | number), {
    enabled: !!userId,
    refetchInterval: () => (pending.size ? 4000 : false),
  });
  const [tick, rerender] = useReducer((n: number) => n + 1, 0);
  // `tick` is in the deps on purpose: a flipped switch is recorded in `pending` (outside React state), and only a new tick makes the list pick it up at once instead of after the server round trip.
  const merged = useMemo(() => withPending(rules.data ?? []), [rules.data, rules.dataUpdatedAt, rules.isFetching, tick]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const open = (value: string) =>
    router.push({ query: { ...router.query, [QUERY_KEY]: value } }, undefined, { shallow: true, scroll: false });
  const list = rules.data ?? [];
  const find = (event: string, receiver: string) => list.findIndex(rule => rule.events === event && rule.receivers === receiver);

  const toggle = useMutation(
    async ({ event, receiver, on }: { event: string; receiver: string; on: boolean }) => {
      if (on) {
        await saveSmsRule({ userId: userId as string | number, event, receiver, content: defaultSmsText(event, receiver), tokens: [...DEFAULT_TOKENS] });
      } else {
        const rule = list[find(event, receiver)];
        if (rule) await deleteSmsRule(rule);
      }
    },
    {
      // The switch flips at once; the server answer only confirms (or rolls back) it.
      // No cancelQueries here: it waits for a slow in-flight fetch, which is exactly the lag we are removing.
      onMutate: ({ event, receiver, on }) => {
        pending.set(pendingKey(event, receiver), { on, until: Date.now() + PENDING_MS });
        rerender();
        // Turning an SMS on costs money: say so right away, in a sheet the doctor has to dismiss.
        if (on) setCostSheetOpen(true);
      },
      onError: (_error, { event, receiver }) => {
        pending.delete(pendingKey(event, receiver));
        rerender();
        setCostSheetOpen(false);
        toast.error('ذخیره نشد؛ دوباره تلاش کنید');
      },
      onSettled: () => queryClient.invalidateQueries(smsRulesQueryKey(userId)),
    },
  );

  return (
    <>
      {rules.isLoading && <RowsSkeleton rows={3} />}
      {!rules.isLoading && (
        <>
          {EVENT_ORDER.map(event => {
            const { icon: Icon } = eventIcon(event);
            const receivers = RECEIVER_ORDER.filter(({ name }) => event !== 'remind-book' || name === 'patient');
            const active = receivers.filter(({ name }) => find(event, name) >= 0);
            return (
              <SettingsSection key={event} title={EVENT_WHEN[event] ?? eventLabel(event)}>
                <div className="flex flex-wrap items-center gap-2 px-4 pb-2 pt-1">
                  <Icon size={18} strokeWidth={1.9} className="text-[#6d7883]" aria-hidden />
                  <span className="text-[13px] text-[#8a8a8a]">پیامک برای</span>
                  {receivers.map(({ name, short, title }) => {
                    const on = find(event, name) >= 0;
                    return (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${eventLabel(event)}، ${title}`}
                        onClick={() => toggle.mutate({ event, receiver: name, on: !on })}
                        className={classNames(
                          'inline-flex h-9 items-center gap-1.5 rounded-full border ps-2.5 pe-3.5 text-[14px] font-medium',
                          'transition-all duration-150 active:scale-95',
                          on
                            ? 'border-primary bg-primary text-white shadow-[0_2px_8px_rgba(59,130,246,0.35)]'
                            : 'border-dashed border-[#c9c9c9] bg-white text-[#555]',
                        )}
                      >
                        {on ? <Check size={16} strokeWidth={2.6} aria-hidden /> : <Plus size={16} strokeWidth={2.2} aria-hidden />}
                        {short}
                      </button>
                    );
                  })}
                </div>
                {active.map(({ name, short }) => {
                  const index = find(event, name);
                  const rule = list[index];
                  return (
                    <SettingsRow
                      key={name}
                      title={`متن پیامک ${short}`}
                      subtitle={stripContent(rule.content)}
                      onClick={() => open(String(index))}
                    />
                  );
                })}
              </SettingsSection>
            );
          })}
          <p className="px-4 text-[12px] leading-[18px] text-[#8a8a8a]">
            پیامک منشی به شمارهٔ ثبت‌شده در اطلاعات مطب می‌رود. برای ویرایش متن، روی ردیف متن همان پیامک بزنید.
          </p>
        </>
      )}
      <DsDrawer open={costSheetOpen} onOpenChange={setCostSheetOpen} title="هزینهٔ پیامک" description="هزینهٔ ارسال پیامک نوبت">
        <div className="px-5 pb-6 pt-2">
          <div className="flex flex-col items-center text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Check size={28} strokeWidth={2.6} aria-hidden />
            </span>
            <p className="mt-3 text-[18px] font-bold leading-8 text-[#222]">پیامک فعال شد</p>
            <p className="text-[13px] leading-6 text-[#8a8a8a]">از این پس برای نوبت‌ها ارسال می‌شود.</p>
          </div>
          <div className="mt-4 divide-y divide-black/[0.06] overflow-hidden rounded-[14px] bg-[#F5F6F8]">
            <div className="flex items-center gap-3 px-4 py-3.5">
              <Wallet size={20} strokeWidth={1.9} className="text-[#6d7883]" aria-hidden />
              <span className="min-w-0 flex-1 text-[14px] text-[#555]">هزینهٔ هر پیامک</span>
              <span className="text-[16px] font-bold text-[#222]">{SMS_PRICE_TOMAN} تومان</span>
            </div>
            <div className="flex items-center gap-3 px-4 py-3.5">
              <FileText size={20} strokeWidth={1.9} className="text-[#6d7883]" aria-hidden />
              <span className="min-w-0 flex-1 text-[14px] text-[#555]">پرداخت</span>
              <span className="text-[14px] font-semibold text-[#222]">پایان هر ماه، با فاکتور</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCostSheetOpen(false)}
            className="mt-5 h-12 w-full rounded-[12px] bg-primary text-[15px] font-semibold text-white active:opacity-90"
          >
            متوجه شدم
          </button>
        </div>
      </DsDrawer>
      <AppointmentSmsEditor />
    </>
  );
};

export default AppointmentSmsSection;

const AppointmentSmsEditor = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId, rules, catalog } = useSmsData();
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

  const save = useMutation(
    async () => {
      await saveSmsRule({ userId: userId as string | number, event, receiver, content: content.trim(), tokens });
      return true;
    },
    {
      onSuccess: saved => {
        if (!saved) return;
        toast.success(editing ? 'تغییرات ذخیره شد' : 'پیامک خودکار ساخته شد');
        refresh();
        close();
      },
      onError: () => toast.error('ذخیره نشد؛ دوباره تلاش کنید'),
    },
  );
  const remove = useMutation(() => deleteSmsRule(editing as SmsRule), {
    onSuccess: () => {
      toast.success('پیامک خودکار حذف شد');
      refresh();
      close();
    },
    onError: () => toast.error('حذف نشد؛ دوباره تلاش کنید'),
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

          <SettingsSection title="متن پیامک">
            <label className="block px-4 py-2">
              <textarea
                ref={textRef}
                value={content}
                rows={3}
                maxLength={300}
                onChange={e => setContent(e.target.value)}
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
                toast.error('متن پیامک را بنویسید');
                textRef.current?.focus();
                return;
              }
              save.mutate();
            }}
          />
        </div>
      </SettingsBarActionHost>
    </div>
  );
};
