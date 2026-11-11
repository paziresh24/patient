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
import { getSecretaryNumber, secretaryNumberKey } from '../../apis/secretaryNumber';
import { SecretaryNumberSheet } from './SecretaryNumberSheet';
import { subscribeSmsWants, wantSms, withWants } from '../../utils/smsSync';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useFeatureValue } from '@growthbook/growthbook-react';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CalendarClock, CalendarX, Lock, MessageSquareText, MessageSquarePlus, Pencil, Plus, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { requirePlusUpgrade } from '../../../../lib/plus/plusClient';
import { GradientTile, ProBadge, ProFeatureSheet, planDay, usePlusSubscription } from './PlusSubscriptionPanel';
import { SMS_PRICE_TOMAN } from '../../../../lib/plus/plusClient';
import {
  DEFAULT_TOKENS,
  SMS_TOKENS,
  defaultSmsText,
  eventLabel,
  getSmsCatalog,
  getSmsRules,
  parseTokens,
  receiverLabel,
  receiversForEvent,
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
 * Turning an appointment SMS on is a Plus feature. While Plus is free (until Yalda) the paywall is a single
 * «فعال‌سازی رایگان» button; once prices exist the same gate asks for payment. GrowthBook `plus-sms-gate` set to
 * false is the kill switch (a missing flag means the gate is on).
 */
export const PLUS_SMS_GATE_FLAG = 'plus-sms-gate';

/**
 * Resolves true only when the doctor has Plus (or just took it in the paywall). Closing the paywall, or any failure
 * while checking, resolves false: no Plus, no SMS. Switching a message OFF is never gated.
 */
const usePlusGate = () => {
  const gateOn = useFeatureValue<boolean>(PLUS_SMS_GATE_FLAG, true);
  const hasPlus = useRef(false);
  return async (): Promise<boolean> => {
    if (!gateOn || hasPlus.current) return true;
    try {
      const ok = await requirePlusUpgrade();
      if (ok) hasPlus.current = true;
      return ok;
    } catch {
      return false;
    }
  };
};

const useSmsData = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  const rules = useQuery(smsRulesQueryKey(userId), () => getSmsRules(userId as string | number), {
    enabled: !!userId,
    // Right after a change the server's list is not to be trusted for a few seconds; the sync loop puts the settled one here.
    staleTime: 30_000,
  });
  const [tick, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => subscribeSmsWants(rerender), []);
  const merged = useMemo(() => withWants(userId, rules.data ?? []), [userId, rules.data, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const catalog = useQuery(['appointment-sms-catalog'], getSmsCatalog, { staleTime: Infinity });
  return { userId, rules: { ...rules, data: rules.data ? merged : undefined }, catalog };
};

const RECEIVER_ORDER: Array<{ name: string; short: string; title: string; footer: string }> = [
  { name: 'patient', short: 'بیمار', title: 'پیامک نوبت به بیمار', footer: 'بیمار بعد از ثبت یا لغو نوبت و پیش از ویزیت، این پیامک‌ها را می‌گیرد. برای ویرایش متن، روی هر ردیف بزنید.' },
  { name: 'assistant', short: 'منشی', title: 'پیامک نوبت به منشی', footer: 'به شمارهٔ منشی‌ای می‌رود که در اطلاعات مطب ثبت کرده‌اید؛ با هر نوبت تازه یا لغوشده خبردار می‌شود تا هماهنگ کند.' },
  { name: 'doctor', short: 'خودتان', title: 'پیامک نوبت به خودتان', footer: 'شمارهٔ خودتان هم با هر نوبت تازه یا لغوشده پیامک می‌گیرد.' },
];
const EVENT_ORDER = ['submit-book', 'delete-book', 'remind-book'];
/** Each moment of an appointment as a card: a gradient tile (the Pro page's language), a short title, then who gets it. */
const EVENT_CARD: Record<string, { title: string; icon: LucideIcon; gradient: string }> = {
  'submit-book': { title: 'ثبت نوبت', icon: CalendarCheck, gradient: 'from-[#3cc96b] to-[#22a65a]' },
  'delete-book': { title: 'لغو نوبت', icon: CalendarX, gradient: 'from-[#f2556f] to-[#e8336d]' },
  'remind-book': { title: 'یادآوری پیش از نوبت', icon: CalendarClock, gradient: 'from-[#f6a623] to-[#f2711c]' },
};

const faDigits = new Intl.NumberFormat('fa-IR');

/**
 * What appointment SMS costs, like a usage screen: paid per message, apart from the Pro subscription, and a gift of
 * Paziresh24 until the day. `sent` (this month's count) is shown only when a real count is passed in.
 */
export const SmsUsageCard = ({ sent, giftUntil }: { sent?: number | null; giftUntil?: number | null }) => {
  const hasCount = typeof sent === 'number';
  return (
    <section className="overflow-hidden rounded-[14px] bg-white px-4 py-4">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {hasCount ? (
            <>
              <p className="text-[30px] font-black leading-9 text-[#1c1c1e]">{faDigits.format(sent)}</p>
              <p className="text-[13px] leading-5 text-[#8e8e93]">پیامک این ماه</p>
            </>
          ) : (
            <>
              <p className="text-[22px] font-black leading-8 text-[#1c1c1e]">
                {faDigits.format(SMS_PRICE_TOMAN)} <span className="text-[14px] font-semibold text-[#8e8e93]">تومان</span>
              </p>
              <p className="text-[13px] leading-5 text-[#8e8e93]">هزینهٔ هر پیامک</p>
            </>
          )}
        </div>
        <div className="shrink-0 text-end">
          {giftUntil ? (
            <>
              <span className="inline-flex rounded-full bg-gradient-to-br from-[#e9c46a] to-[#c9952a] px-2.5 py-0.5 text-[12px] font-bold text-white">
                هدیهٔ پذیرش۲۴
              </span>
              {hasCount && sent > 0 && (
                <p className="mt-1 text-[13px] text-[#8e8e93] line-through">{faDigits.format(sent * SMS_PRICE_TOMAN)} تومان</p>
              )}
            </>
          ) : (
            hasCount && <p className="text-[17px] font-bold text-[#1c1c1e]">{faDigits.format(sent * SMS_PRICE_TOMAN)} تومان</p>
          )}
        </div>
      </div>
      <p className="mt-3 border-t border-black/[0.07] pt-3 text-[12.5px] leading-5 text-[#8e8e93]">
        {hasCount ? `هر پیامک ${faDigits.format(SMS_PRICE_TOMAN)} تومان، ` : ''}جدا از اشتراک و به‌اندازهٔ مصرف
        {giftUntil ? `؛ تا ${planDay(giftUntil, true)} هزینه‌ای ندارد` : ''}
      </p>
    </section>
  );
};

/**
 * «پیامک نوبت‌ها»: the automatic SMS around an appointment, laid out by who receives it (patient, secretary,
 * the doctor) with one switch per event, so «what does my secretary get?» is answered at a glance.
 * Tapping a row edits the text; the switch turns that message on (default text) or off.
 */
export const AppointmentSmsSection = () => {
  const router = useRouter();
  const { userId, rules } = useSmsData();
  const ensurePlus = usePlusGate();
  const gateOn = useFeatureValue<boolean>(PLUS_SMS_GATE_FLAG, true);
  const pro = usePlusSubscription().data;
  const doctorName = useUserInfoStore(state => `${state.info?.name ?? ''} ${state.info?.family ?? ''}`.trim());
  // No source gives this month's sent count yet; the usage card then shows the per-message price instead.
  const sentThisMonth: number | null = null;
  // The secretary's number: an SMS to the secretary needs one, so turning it on without a number asks for it first.
  const secretary = useQuery(secretaryNumberKey, getSecretaryNumber, { retry: false, staleTime: 60_000 });
  const [secretarySheet, setSecretarySheet] = useState<{ open: boolean; enableEvent: string | null }>({ open: false, enableEvent: null });
  const open = (value: string) =>
    router.push({ query: { ...router.query, [QUERY_KEY]: value } }, undefined, { shallow: true, scroll: false });
  const list = rules.data ?? [];
  const find = (event: string, receiver: string) => list.findIndex(rule => rule.events === event && rule.receivers === receiver);

  // The chip flips at once; the change is sent in the background (see utils/smsSync).
  const setOn = (event: string, receiver: string, on: boolean) => {
    wantSms(userId as string | number, event, receiver, { on });
  };

  const requestToggle = async (event: string, receiver: string, on: boolean) => {
    if (on && !(await ensurePlus())) return;
    if (on && receiver === 'assistant' && secretary.isSuccess && !secretary.data) {
      setSecretarySheet({ open: true, enableEvent: event });
      return;
    }
    setOn(event, receiver, on);
  };

  const locked = gateOn && !!pro && !pro.active;
  const [unlock, setUnlock] = useState<{ event: string; receiver: string } | null>(null);
  const openPro = () => router.push({ query: { ...router.query, screen: 'plus' } }, undefined, { shallow: true, scroll: false });

  return (
    <>
      {/* Telegram's way: the feature carries a small Pro mark; the price of a message is shown to whoever has Pro. */}
      {gateOn && pro && (
        <h3 className="-mb-1 flex items-center gap-1.5 px-4 pt-1 text-[13px] font-semibold text-[#8e8e93]">
          پیامک خودکار نوبت <ProBadge />
        </h3>
      )}
      {gateOn && pro?.active && <SmsUsageCard sent={sentThisMonth} giftUntil={pro.promo_until} />}
      {rules.isLoading && <RowsSkeleton rows={3} />}
      {!rules.isLoading &&
        EVENT_ORDER.map(event => {
          const card = EVENT_CARD[event];
          const receivers = RECEIVER_ORDER.filter(({ name }) => event !== 'remind-book' || name === 'patient');
          const sending = receivers.map(r => ({ ...r, index: find(event, r.name) })).filter(r => r.index >= 0);
          return (
            <section key={event} className="overflow-hidden rounded-[14px] bg-white">
              <div className="flex items-center gap-3 px-4 pb-2.5 pt-3.5">
                <GradientTile icon={card.icon} gradient={card.gradient} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15.5px] font-bold leading-6 text-[#1c1c1e]">{card.title}</span>
                  <span className="block text-[12.5px] leading-5 text-[#8e8e93]">پیامک برود برای</span>
                </span>
              </div>
              {/* One row of three 36px chips: never wraps, comfortable for a finger without crowding the card. */}
              <div className="grid grid-cols-3 gap-2 px-4 pb-3.5">
                {receivers.map(({ name, short, title }) => {
                  const index = find(event, name);
                  const on = index >= 0;
                  return (
                    <span
                      key={name}
                      className={classNames(
                        'flex h-9 min-w-0 items-stretch overflow-hidden rounded-full border text-[13.5px] font-medium',
                        'transition-colors duration-150',
                        on ? 'border-primary bg-primary text-white' : 'border-dashed border-[#c9c9c9] bg-white text-[#666]',
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={`${eventLabel(event)}، ${title}`}
                        // Without Pro an off chip carries a small gold lock and opens the Pro sheet for this message.
                        onClick={() => (locked && !on ? setUnlock({ event, receiver: name }) : requestToggle(event, name, !on))}
                        className="flex min-w-0 flex-1 items-center justify-center gap-1 px-2 active:opacity-70"
                      >
                        {!on &&
                          (locked ? (
                            <Lock size={13} strokeWidth={2.4} className="shrink-0 text-[#c9952a]" aria-hidden />
                          ) : (
                            <Plus size={14} strokeWidth={2.4} className="shrink-0" aria-hidden />
                          ))}
                        <span className="truncate">{short}</span>
                      </button>
                      {on && (
                        <button
                          type="button"
                          aria-label={`ویرایش متن پیامک ${short}`}
                          onClick={() => open(String(index))}
                          className="inline-flex w-7 shrink-0 items-center justify-center border-s border-white/30 active:opacity-70"
                        >
                          <Pencil size={13} strokeWidth={2.3} aria-hidden />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
              {sending.length > 0 && (
                // What each receiver reads, as a message bubble; tapping it opens the editor.
                <div className="flex flex-col gap-2.5 border-t border-black/[0.06] bg-[#fafafa] px-4 py-3">
                  {sending.map(({ name, short, index }) => {
                    const rule = list[index];
                    return (
                      <button key={name} type="button" onClick={() => open(String(index))} className="flex flex-col items-start gap-1 text-start active:opacity-70">
                        <span className="px-1 text-[11.5px] font-medium text-[#8e8e93]">{short}</span>
                        <span className="line-clamp-3 w-fit max-w-[88%] whitespace-pre-line rounded-[18px] rounded-ss-[5px] bg-[#e9e9eb] px-3 py-2 text-[13.5px] leading-6 text-[#1c1c1e]">
                          {smsPreview(rule.content, parseTokens(rule.objectofcontent), doctorName) || '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      {!rules.isLoading && (
        <p className="-mt-1 px-4 text-[12px] leading-[18px] text-[#8a8a8a]">
          روی هر نفر بزنید تا پیامک برایش روشن یا خاموش شود. با مداد یا روی متن، پیامک را عوض کنید.
        </p>
      )}
      {pro && (
        <ProFeatureSheet
          open={!!unlock}
          onOpenChange={next => !next && setUnlock(null)}
          icon={MessageSquareText}
          title="پیامک خودکار نوبت"
          description="با اشتراک پرو، بیمار، منشی و خودتان با هر نوبت پیامک می‌گیرید."
          preview={
            unlock && (
              <div className="flex flex-col items-start gap-1 text-start">
                <span className="px-1 text-[11.5px] font-medium text-[#8e8e93]">
                  {RECEIVER_ORDER.find(r => r.name === unlock.receiver)?.short}
                </span>
                <span className="w-fit max-w-[92%] whitespace-pre-line rounded-[18px] rounded-ss-[5px] bg-white px-3 py-2 text-[13.5px] leading-6 text-[#1c1c1e]">
                  {smsPreview(defaultSmsText(unlock.event, unlock.receiver), DEFAULT_TOKENS, doctorName)}
                </span>
                <span className="mt-1 px-1 text-[11.5px] text-[#8e8e93]">
                  {`هر پیامک ${faDigits.format(SMS_PRICE_TOMAN)} تومان، جدا از اشتراک`}
                  {pro.promo_until ? `؛ تا ${planDay(pro.promo_until, true)} هزینه‌ای ندارد` : ''}
                </span>
              </div>
            )
          }
          promoUntil={pro.promo_until}
          plan={pro.plans?.[0]}
          onMore={() => {
            setUnlock(null);
            openPro();
          }}
          onActivated={() => {
            const target = unlock;
            setUnlock(null);
            if (target) requestToggle(target.event, target.receiver, true);
          }}
        />
      )}
      <SecretaryNumberSheet
        open={secretarySheet.open}
        onOpenChange={open => setSecretarySheet(prev => ({ ...prev, open }))}
        current={secretary.data ?? ''}
        onSaved={() => {
          const event = secretarySheet.enableEvent;
          if (event) setOn(event, 'assistant', true);
        }}
      />
      <AppointmentSmsEditor />
    </>
  );
};

export default AppointmentSmsSection;

const AppointmentSmsEditor = () => {
  const router = useRouter();
  const { userId, rules, catalog } = useSmsData();
  const ensurePlus = usePlusGate();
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
  const [saveError, setSaveError] = useState('');
  // Both close the screen at once with the list already updated; the server is told in the background.
  const save = {
    mutate: async () => {
      // A new message switches an SMS on, so it needs Plus; changing the text of one already on does not.
      if (!editing && !(await ensurePlus())) return;
      wantSms(userId as string | number, event, receiver, { on: true, content: content.trim(), tokens });
      close();
    },
  };
  const remove = {
    mutate: () => {
      wantSms(userId as string | number, (editing as SmsRule).events, (editing as SmsRule).receivers, { on: false });
      close();
    },
  };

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
