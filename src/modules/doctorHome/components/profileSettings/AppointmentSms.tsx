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
import { RowSwitch, RowsSkeleton } from './chatSettingsUi';
import { ChatSmsRow } from './ChatSmsSection';
import { SmsPreview } from './ChannelPreviews';
import { ProNameBadge } from './Sparkles';
import { SmsDots, SmsSlide, useSmsCarousel } from './SmsCarousel';
import { getSecretaryNumber, secretaryNumberKey } from '../../apis/secretaryNumber';
import { SecretaryNumberSheet } from './SecretaryNumberSheet';
import { useSmsWalletConsent } from './SmsWalletConsent';
import { subscribeSmsWants, wantSms, withWants } from '../../utils/smsSync';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useFeatureValue } from '@growthbook/growthbook-react';
import { useQuery } from '@tanstack/react-query';
import {
  Lock,
  MessageSquareDot,
  MessageSquareX,
  UserCog,
  MessageSquareText,
  MessageSquarePlus,
  Pencil,
  Plus,
  Stethoscope,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { requirePlusUpgrade } from '../../../../lib/plus/plusClient';
import { ProFeatureSheet, usePlusSubscription } from './PlusSubscriptionPanel';
import {
  defaultTokens,
  requiredTokens,
  withRequiredTokens,
  SMS_TOKENS,
  defaultSmsText,
  eventLabel,
  getSmsCatalog,
  getSmsRules,
  parseTokens,
  receiverLabel,
  receiversForEvent,
  SMS_EXAMPLE,
  smsPreview,
  smsRulesQueryKey,
  stripContent,
  type SmsRule,
  type SmsToken,
} from '../../apis/appointmentNotifications';

const EVENT_ICONS: Record<string, { icon: LucideIcon; color: string }> = {
  // Every SMS row is a message bubble, so it reads apart from the bell of in-app notifications without any extra text.
  'submit-book': { icon: MessageSquarePlus, color: 'bg-green-500' },
  'delete-book': { icon: MessageSquareX, color: 'bg-green-500' },
  'remind-book': { icon: MessageSquareDot, color: 'bg-green-500' },
};
const eventIcon = (code: string) => EVENT_ICONS[code] ?? EVENT_ICONS['submit-book'];

/** `?sms=new` or `?sms=<index>` opens the editor over the «اعلان‌ها» screen (Android back closes it). */
const QUERY_KEY = 'sms';
/** `?smsEvent=<event>` opens that moment's own screen (who gets it, a preview, the texts), like Telegram's sub-screens. */
const EVENT_QUERY_KEY = 'smsEvent';
const RECEIVER_ICONS: Record<string, { icon: LucideIcon; color: string }> = {
  patient: { icon: User, color: 'bg-blue-500' },
  assistant: { icon: UserCog, color: 'bg-violet-500' },
  doctor: { icon: Stethoscope, color: 'bg-teal-500' },
};

/**
 * Turning an appointment SMS on is a Plus feature. While Plus is a gift (until its set date) the paywall is a single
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
  {
    name: 'patient',
    short: 'بیمار',
    title: 'پیامک نوبت به بیمار',
    footer: 'بیمار بعد از ثبت یا لغو نوبت و پیش از ویزیت، این پیامک‌ها را می‌گیرد. برای ویرایش متن، روی هر ردیف بزنید.',
  },
  {
    name: 'assistant',
    short: 'منشی',
    title: 'پیامک نوبت به منشی',
    footer: 'به شمارهٔ منشی‌ای می‌رود که در اطلاعات مطب ثبت کرده‌اید؛ با هر نوبت تازه یا لغوشده خبردار می‌شود تا هماهنگ کند.',
  },
  { name: 'doctor', short: 'خودتان', title: 'پیامک نوبت به خودتان', footer: 'شمارهٔ خودتان هم با هر نوبت تازه یا لغوشده پیامک می‌گیرد.' },
];
const EVENT_ORDER = ['submit-book', 'delete-book', 'remind-book'];
/** Each moment of an appointment as a card: a gradient tile (the Pro page's language), a short title, then who gets it. */
const EVENT_CARD: Record<string, { title: string; icon: LucideIcon; gradient: string }> = {
  'submit-book': { title: 'ثبت نوبت', icon: MessageSquarePlus, gradient: 'from-[#3cc96b] to-[#22a65a]' },
  'delete-book': { title: 'لغو نوبت', icon: MessageSquareX, gradient: 'from-[#f2556f] to-[#e8336d]' },
  'remind-book': { title: 'یادآوری پیش از نوبت', icon: MessageSquareDot, gradient: 'from-[#f6a623] to-[#f2711c]' },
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
  // The secretary's number: an SMS to the secretary needs one, so turning it on without a number asks for it first.
  const secretary = useQuery(secretaryNumberKey, getSecretaryNumber, { retry: false, staleTime: 60_000 });
  const [secretarySheet, setSecretarySheet] = useState<{ open: boolean; enableEvent: string | null }>({ open: false, enableEvent: null });
  const open = (value: string) =>
    router.push({ query: { ...router.query, [QUERY_KEY]: value } }, undefined, { shallow: true, scroll: false });
  const list = rules.data ?? [];
  const find = (event: string, receiver: string) => list.findIndex(rule => rule.events === event && rule.receivers === receiver);

  // A patient's text saved before the doctor's name and tracking code were required is resent once with them,
  // keeping the doctor's own text and attachments.
  const repaired = useRef(new Set<string>());
  useEffect(() => {
    if (!userId || !rules.data) return;
    rules.data.forEach(rule => {
      const tokens = parseTokens(rule.objectofcontent);
      const fixedTokens = withRequiredTokens(rule.receivers, tokens);
      const k = `${rule.events}:${rule.receivers}`;
      if (fixedTokens.length === tokens.length || repaired.current.has(k)) return;
      repaired.current.add(k);
      wantSms(userId as string | number, rule.events, rule.receivers, {
        on: true,
        content: stripContent(rule.content),
        tokens: fixedTokens,
      });
    });
  }, [userId, rules.data]);

  // The chip flips at once; the change is sent in the background (see utils/smsSync).
  const setOn = (event: string, receiver: string, on: boolean) => {
    wantSms(userId as string | number, event, receiver, { on });
  };

  // The first SMS switched on asks once that each message is paid from the wallet.
  const consent = useSmsWalletConsent(userId);

  /** The SMS this moment sends to this receiver, as the doctor will see it: their own text if they edited it. */
  const smsTextFor = (event: string, receiver: string) => {
    const index = find(event, receiver);
    const rule = index >= 0 ? list[index] : null;
    return rule
      ? smsPreview(rule.content, parseTokens(rule.objectofcontent), doctorName, SMS_EXAMPLE)
      : smsPreview(defaultSmsText(event, receiver), defaultTokens(receiver), doctorName, SMS_EXAMPLE);
  };

  // `proJustOn`: Pro was turned on a moment ago in the Pro sheet, so the gate is not asked again
  const requestToggle = async (event: string, receiver: string, on: boolean, proJustOn = false) => {
    if (on && !proJustOn && !(await ensurePlus())) return;
    if (on && !(await consent.ask(smsTextFor(event, receiver)))) return;
    if (on && receiver === 'assistant' && secretary.isSuccess && !secretary.data) {
      setSecretarySheet({ open: true, enableEvent: event });
      return;
    }
    setOn(event, receiver, on);
  };

  /** Turning a moment on from the list sends it to everyone it can go to: patient, secretary and the doctor. */
  const enableAll = async (event: string, proJustOn = false) => {
    if (!proJustOn && !(await ensurePlus())) return;
    const names = RECEIVER_ORDER.map(r => r.name).filter(name => event !== 'remind-book' || name === 'patient');
    // the sheet shows the first message this switches on (the patient's)
    if (!(await consent.ask(smsTextFor(event, names[0])))) return;
    names.forEach(name => {
      if (find(event, name) >= 0) return;
      // no secretary number yet: the others go on now, the secretary once a number is given
      if (name === 'assistant' && secretary.isSuccess && !secretary.data) return setSecretarySheet({ open: true, enableEvent: event });
      setOn(event, name, true);
    });
  };

  const locked = gateOn && !!pro && !pro.active;
  // what the doctor tried to switch on when the Pro sheet came up: one receiver, or the whole moment (`all`)
  const [unlock, setUnlock] = useState<{ event: string; receiver: string; all?: boolean } | null>(null);
  const carousel = useSmsCarousel(unlock?.event);
  const eventParam = typeof router.query[EVENT_QUERY_KEY] === 'string' ? (router.query[EVENT_QUERY_KEY] as string) : null;
  const openEvent = (event: string) =>
    router.push({ query: { ...router.query, [EVENT_QUERY_KEY]: event } }, undefined, { shallow: true, scroll: false });

  return (
    <>
      {rules.isLoading && <RowsSkeleton rows={3} />}
      {!rules.isLoading && (
        // Telegram's notifications list: the text opens the moment's own screen, the switch after a hairline turns it
        // on or off right there. Pro moments carry a small gold mark; without Pro the switch opens the Pro sheet.
        <SettingsSection
          heading="پیامک"
          dividers={false}
        >
          <SmsPreview />
          <ChatSmsRow />
          {EVENT_ORDER.map(event => {
            const card = EVENT_CARD[event];
            const Icon = card.icon;
            const receivers = RECEIVER_ORDER.filter(({ name }) => event !== 'remind-book' || name === 'patient');
            const sending = receivers.filter(r => find(event, r.name) >= 0);
            const on = sending.length > 0;
            const setAll = (next: boolean) => {
              if (next) {
                if (locked) return setUnlock({ event, receiver: 'patient', all: true });
                return enableAll(event);
              }
              sending.forEach(r => requestToggle(event, r.name, false));
            };
            return (
              <div key={event} className="flex w-full items-center gap-[19px] ps-[18px]">
                {/* the icon opens the moment too (the button beside it is the one for keyboard and screen readers) */}
                <span
                  aria-hidden
                  onClick={() => openEvent(event)}
                  className={classNames(
                    'relative flex h-[28px] w-[28px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[8px] text-white active:opacity-60 after:pointer-events-none after:absolute after:inset-0 after:bg-gradient-to-b after:from-white/20 after:to-black/[0.08] after:content-[""]',
                    eventIcon(event).color,
                  )}
                >
                  <Icon size={20} strokeWidth={2.1} className="relative z-[1]" aria-hidden />
                </span>
                <span className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 self-stretch pe-4">
                  <button
                    type="button"
                    // always opens the moment's screen, even without Pro, so they can see what it sends
                    onClick={() => openEvent(event)}
                    className="min-w-0 flex-1 py-1.5 text-start active:opacity-60"
                  >
                    <span className="flex items-center gap-1.5 text-[15px] leading-[23px] text-[#222]">
                      {card.title}
                      {gateOn && <ProNameBadge />}
                    </span>
                    <span className="mt-1 block truncate text-[12.5px] leading-[19px] text-[#767c86]">
                      {on ? sending.map(r => r.short).join('، ') : 'خاموش'}
                    </span>
                  </button>
                  <span aria-hidden className="h-7 w-px shrink-0 bg-black/[0.1]" />
                  <RowSwitch checked={on} label={`پیامک ${card.title}`} onChange={setAll} />
                </span>
              </div>
            );
          })}
        </SettingsSection>
      )}
      {eventParam && EVENT_CARD[eventParam] && !rules.isLoading && (
        <AppointmentSmsEventScreen
          event={eventParam}
          isOn={name => find(eventParam, name) >= 0}
          preview={name => smsTextFor(eventParam, name)}
          onToggle={(name, on) => (locked && on ? setUnlock({ event: eventParam, receiver: name }) : requestToggle(eventParam, name, on))}
          onEdit={name => open(String(find(eventParam, name)))}
          locked={locked}
        />
      )}
      {pro && (
        <ProFeatureSheet
          open={!!unlock}
          onOpenChange={next => !next && setUnlock(null)}
          icon={MessageSquareText}
          title="پیامک خودکار نوبت"
          description="این امکان با اشتراک پرو فعال می‌شود."
          perks={[
            { icon: MessageSquarePlus, text: 'پیامک ثبت و لغو هر نوبت' },
            { icon: MessageSquareDot, text: 'یادآوری پیش از نوبت به بیمار' },
            { icon: Pencil, text: 'متن هر پیامک را خودتان تنظیم می‌کنید' },
          ]}
          preview={<SmsSlide index={carousel.index} doctorName={doctorName} />}
          pager={<SmsDots index={carousel.index} onSelect={carousel.setIndex} />}
          stageProps={carousel.swipe}
          promoUntil={pro.promo_until}
          // Once Pro is on, carry on with exactly what they tapped: switch that message on (the wallet consent sheet
          // comes up first if they have not agreed yet), after the Pro sheet has gone down.
          onActivated={() => {
            const tapped = unlock;
            setUnlock(null);
            if (!tapped) return;
            window.setTimeout(() => {
              if (tapped.all) enableAll(tapped.event, true);
              else requestToggle(tapped.event, tapped.receiver, true, true);
            }, 350);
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
      {consent.sheet}
      <AppointmentSmsEditor />
    </>
  );
};

export default AppointmentSmsSection;

/**
 * One moment of the appointment on its own screen (Telegram/iOS sub-screen): a preview of what is sent on a soft
 * chat background, a switch per person, and a row per message that is on to edit its text.
 */
const AppointmentSmsEventScreen = ({
  event,
  isOn,
  preview,
  onToggle,
  onEdit,
  locked,
}: {
  event: string;
  isOn: (receiver: string) => boolean;
  preview: (receiver: string) => string;
  onToggle: (receiver: string, on: boolean) => void;
  onEdit: (receiver: string) => void;
  locked: boolean;
}) => {
  const router = useRouter();
  const card = EVENT_CARD[event];
  const [scrolled, setScrolled] = useState(false);
  const receivers = RECEIVER_ORDER.filter(({ name }) => event !== 'remind-book' || name === 'patient');
  const sending = receivers.filter(r => isOn(r.name));
  const shown = sending.length ? sending : receivers.slice(0, 1);
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={card.title}
      onScroll={e => setScrolled(e.currentTarget.scrollTop > 2)}
      className={classNames(
        'fixed inset-0 z-[55] flex flex-col overflow-y-auto overscroll-contain animate-[profileScreenIn_220ms_cubic-bezier(0.2,0,0,1)]',
        SETTINGS_PAGE_BG,
      )}
    >
      <AppBar
        title={card.title}
        backButton
        onBackClick={() => router.back()}
        notification={false}
        largeTitle
        className={classNames(
          'shrink-0 !shadow-none transition-colors duration-150',
          scrolled ? '!bg-white shadow-[0_1px_0_rgba(0,0,0,0.06)]' : '!bg-[#F2F2F2]',
        )}
      />
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 px-3 pb-6 pt-1">
        <SettingsSection title="ارسال به" dividers={false}>
          {receivers.map(({ name, short, title }) => {
            const on = isOn(name);
            const { icon, color } = RECEIVER_ICONS[name];
            return (
              <SettingsRow
                key={name}
                icon={icon}
                iconColor={color}
                title={short}
                onClick={() => onToggle(name, !on)}
                // the same switch on every row; a locked one opens the Pro sheet instead of turning on
                end={<RowSwitch checked={on} label={`${eventLabel(event)}، ${title}`} onChange={next => onToggle(name, next)} />}
              />
            );
          })}
        </SettingsSection>

        {/* Preview below the switches, like Telegram's chat-appearance box: the messages on a soft background, faded while off. */}
        <section className="overflow-hidden rounded-[14px] bg-[linear-gradient(160deg,#dfe9f3_0%,#eef1f6_55%,#f6efe4_100%)] px-4 py-4">
          <div className={classNames('flex flex-col gap-3', !sending.length && 'opacity-50')}>
            {shown.map(({ name, short }) => (
              <div key={name} className="flex flex-col items-end gap-1">
                <span className="px-1 text-[11.5px] font-medium text-[#6e6e73]">{short}</span>
                <div className="flex w-full items-end justify-end gap-2">
                  {/* a message that is on is edited from right beside it */}
                  {isOn(name) && (
                    <button
                      type="button"
                      onClick={() => onEdit(name)}
                      aria-label={`ویرایش متن پیامک ${short}`}
                      className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/80 text-primary shadow-[0_1px_2px_rgba(0,0,0,0.08)] backdrop-blur active:opacity-60"
                    >
                      <Pencil size={15} strokeWidth={2.2} aria-hidden />
                    </button>
                  )}
                  <span className="w-fit max-w-[80%] whitespace-pre-line rounded-[18px] rounded-ee-[5px] bg-white px-3 py-2 text-[13.5px] leading-[22px] text-[#1c1c1e] shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
                    {preview(name) || '—'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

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
      setTokens(withRequiredTokens(editing.receivers, parseTokens(editing.objectofcontent)));
    } else if (events.length) {
      const first = events.find(e => e.name === (presetEvent || 'submit-book'))?.name ?? events[0].name;
      const to = receiversForEvent(first, catalog.data?.receivers ?? []);
      const who = to.find(r => r.name === (presetReceiver || 'patient'))?.name ?? to[0]?.name ?? '';
      setEvent(first);
      setReceiver(who);
      setContent(defaultSmsText(first, who));
      setTokens(defaultTokens(who));
    }
    // Reset only when the editor opens or another rule is picked, not on every refetch of the same rule.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing && `${editing.events}:${editing.receivers}`, events.length]);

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
    setTokens(prev => withRequiredTokens(who, prev));
  };
  const pickReceiver = (name: string) => {
    if (!content.trim() || content === defaultSmsText(event, receiver)) setContent(defaultSmsText(event, name));
    setReceiver(name);
    setTokens(prev => withRequiredTokens(name, prev));
  };
  // the doctor's name and the tracking code cannot be taken off a patient's text
  const fixed = requiredTokens(receiver);
  const toggleToken = (id: SmsToken, on: boolean) =>
    !fixed.includes(id) && setTokens(prev => (on ? [...prev.filter(t => t !== id), id] : prev.filter(t => t !== id)));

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

          <SettingsSection
            title="پیوست به متن"
            footer={
              fixed.length
                ? 'این موارد زیر متن شما در پیامک می‌آید. نام پزشک و کد پیگیری همیشه برای بیمار فرستاده می‌شود.'
                : 'این موارد زیر متن شما در پیامک می‌آید.'
            }
          >
            {SMS_TOKENS.map(token => (
              <SettingsRow
                key={token.id}
                title={token.label}
                onClick={() => toggleToken(token.id, !tokens.includes(token.id))}
                end={
                  <span onClick={e => e.stopPropagation()}>
                    <Switch
                      checked={tokens.includes(token.id)}
                      disabled={fixed.includes(token.id)}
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
              <p className="ms-auto w-fit max-w-[85%] whitespace-pre-line rounded-[16px] rounded-ee-[4px] bg-[#EFEFF4] px-3 py-2 text-[13px] leading-6 text-[#222]">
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
