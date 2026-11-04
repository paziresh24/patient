import { SettingsDone } from '@/common/components/settings/settingsList';
import { RowSwitch } from '@/modules/doctorHome/components/profileSettings/chatSettingsUi';
import { CalendarCheck, Headphones, CalendarPlus, MessageCircle, RotateCcw, UserRoundPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { acceptPaymentRulesBookList, buildHamiChatUrl, getSelectedOnlineVisitChannels } from '../../../apis/myPatients';
import { t, tf } from '../messages';
import { useMyPatients } from '../myPatientsContext';
import { parseSelectedOnlineChannel } from '../utils/books';
import { formatClock, formatJalaliDay, formatJalaliDayShort, getTodayStart, toPersianNumber } from '../utils/dates';
import { isPaidPaymentStatus, isUnpaidPaymentStatus } from '../utils/payment';
import { formatBookDisplayName } from '../utils/patient';
import { CALENDAR_STATUS_KEYS } from '../utils/status';
import type { CalendarStatusKey } from '../utils/status';
import type { CalendarStatusPalette } from '../utils/statusColors';
import { SUPPORT_URL } from '../utils/centerStatus';
import { JalaliPicker } from './jalaliPicker';
import { ActionButton, ActionRow, Row, Section, Spinner, SubScreen } from './ui';

// ---- date picker ------------------------------------------------------------------------------------

export const DateScreen = () => {
  const { selectedDate, setSelectedDate, holidayTitleByDay, closeScreen, pageViewMode, handleCalendarSelectDay, calendarAnchor } = useMyPatients();
  const pick = (dayTs: number) => {
    if (pageViewMode === 'calendar') handleCalendarSelectDay(dayTs);
    else setSelectedDate(dayTs);
    closeScreen();
  };
  return (
    <SubScreen title={t('dateNav', 'monthCalendar')} onBack={closeScreen}>
      {/* calendar mode highlights the calendar's own anchor (prev/next move it without touching the list date) */}
      <JalaliPicker selectedDate={pageViewMode === 'calendar' ? calendarAnchor : selectedDate} onSelect={pick} holidayTitleByDay={holidayTitleByDay} />
      <Section>
        <ActionRow icon={CalendarCheck} title={t('common', 'today')} onClick={() => pick(getTodayStart())} />
      </Section>
    </SubScreen>
  );
};

// ---- stats of the day ---------------------------------------------------------------------------------

const StatTile = ({ value, label, tone }: { value: string; label: string; tone?: 'ok' | 'warn' }) => (
  <div className="flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-2xl border border-black/[0.06] bg-gray-50 px-3 py-3">
    <span
      className={
        tone === 'ok'
          ? 'text-[26px] font-bold leading-8 text-emerald-600'
          : tone === 'warn'
          ? 'text-[26px] font-bold leading-8 text-amber-600'
          : 'text-[26px] font-bold leading-8 text-[#222]'
      }
    >
      {value}
    </span>
    <span className="text-[13px] text-[#767c86]">{label}</span>
  </div>
);

/** nelson's stats sheet: selected date + total tile, then 2x2 tiles (in person / online / unpaid / paid). */
export const StatsScreen = () => {
  const { appointments, loadingBooks, selectedDate, closeScreen, isViewingToday } = useMyPatients();
  const summary = useMemo(() => {
    let online = 0;
    let unpaid = 0;
    let paid = 0;
    for (const book of appointments) {
      if (book.type === 'online') online += 1;
      if (isUnpaidPaymentStatus(book.payment_status)) unpaid += 1;
      if (isPaidPaymentStatus(book.payment_status)) paid += 1;
    }
    return { inPerson: appointments.length - online, online, unpaid, paid };
  }, [appointments]);
  const fa = (n: number) => toPersianNumber(n);

  return (
    <SubScreen title={tf('today', 'statsTitle', { date: formatJalaliDayShort(selectedDate) })} onBack={closeScreen}>
      <section className="flex flex-col gap-4 rounded-2xl bg-white p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] text-[#767c86]">{isViewingToday ? t('common', 'today') : t('dateNav', 'selectedDate')}</p>
            <h3 className="mt-0.5 text-[17px] font-bold leading-7 text-[#222]">{formatJalaliDay(selectedDate)}</h3>
          </div>
          <div className="flex h-[84px] w-[104px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border border-black/[0.06] bg-gray-50">
            {/* nelson: while loading the count block is just «···» (no unit); the four tiles keep their numbers */}
            {loadingBooks ? (
              <span className="text-[28px] font-bold leading-8 text-[#8a8a8a]">···</span>
            ) : (
              <>
                <span className="text-[28px] font-bold leading-8 text-[#222]">{fa(appointments.length)}</span>
                <span className="text-[13px] text-[#767c86]">{t('today', 'appointmentUnit')}</span>
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-black/[0.06] pt-4">
          <StatTile value={fa(summary.inPerson)} label={t('today', 'inPerson')} />
          <StatTile value={fa(summary.online)} label={t('today', 'online')} />
          <StatTile value={fa(summary.unpaid)} label={t('today', 'unpaid')} tone="warn" />
          <StatTile value={fa(summary.paid)} label={t('today', 'paid')} tone="ok" />
        </div>
        {loadingBooks ? (
          <p className="text-center text-[12.5px] text-[#767c86]">{t('today', 'loadingStats')}</p>
        ) : appointments.length === 0 ? (
          <p className="text-center text-[12.5px] text-[#767c86]">{t('today', 'emptyDay')}</p>
        ) : null}
      </section>
    </SubScreen>
  );
};

// ---- status colours ------------------------------------------------------------------------------------

/** nelson's colour panel: one row per status (dot, label, colour input) and a reset button that is always available. */
export const ColorsScreen = ({
  palettes,
  onChange,
  onReset,
}: {
  palettes: Record<CalendarStatusKey, CalendarStatusPalette>;
  onChange: (key: CalendarStatusKey, border: string) => void;
  onReset: () => void;
}) => {
  const { closeScreen } = useMyPatients();
  return (
    <SubScreen title={t('calendarSidebar', 'customizeColors')} onBack={closeScreen}>
      <Section>
        {CALENDAR_STATUS_KEYS.map(key => (
          <label key={key} className="flex min-h-[56px] w-full items-center gap-3 border-t border-black/[0.06] px-4 py-2 first:border-t-0">
            <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: palettes[key].border }} />
            <span className="min-w-0 flex-1 truncate text-[15px] text-[#222]">{t('calendarSidebar', `status_${key}` as 'status_waiting')}</span>
            <input
              type="color"
              value={palettes[key].border}
              onChange={event => onChange(key, event.target.value)}
              aria-label={tf('calendarSidebar', 'colorPickerAria', { status: t('calendarSidebar', `status_${key}` as 'status_waiting') })}
              className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-black/10 bg-transparent p-0.5"
            />
          </label>
        ))}
      </Section>
      <Section>
        <ActionRow icon={RotateCcw} title={t('calendarSidebar', 'resetColors')} onClick={onReset} />
      </Section>
    </SubScreen>
  );
};

// ---- +New chooser --------------------------------------------------------------------------------------

export const AddChooserScreen = () => {
  const { closeScreen, handleOpenAddPatient, handleOpenAddPatientFromCalendarSlot, pendingCalendarSlot, clearPendingCalendarSlot } =
    useMyPatients();
  return (
    <SubScreen
      title={t('addNew', 'chooserTitle')}
      onBack={() => {
        clearPendingCalendarSlot();
        closeScreen();
      }}
    >
      <Section>
        <Row
          icon={UserRoundPlus}
          title={t('addNew', 'patientOption')}
          subtitle={t('addNew', 'patientOptionHint')}
          onClick={() => (pendingCalendarSlot ? handleOpenAddPatientFromCalendarSlot(pendingCalendarSlot) : handleOpenAddPatient())}
        />
        <Row
          icon={CalendarPlus}
          title={t('addNew', 'eventOption')}
          subtitle={t('addNew', 'eventOptionHint')}
          onClick={() => {
            toast(t('addNew', 'eventComingSoon'));
            clearPendingCalendarSlot();
            closeScreen();
          }}
        />
      </Section>
    </SubScreen>
  );
};

// ---- payment rules --------------------------------------------------------------------------------------

export const RulesScreen = () => {
  const { userId, closeScreen } = useMyPatients();
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const confirm = async () => {
    if (!accepted || !userId || submitting) return;
    setSubmitting(true);
    try {
      await acceptPaymentRulesBookList(userId);
      closeScreen();
    } catch {
      toast.error(t('onlineToggle', 'toggleError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SubScreen title={t('paymentRules', 'title')} onBack={closeScreen}>
      <SettingsDone label={t('common', 'confirm')} disabled={!accepted} loading={submitting} onClick={() => void confirm()} />
      <Section>
        <p className="px-4 py-4 text-[14px] leading-8 text-[#222]">{t('paymentRules', 'body')}</p>
      </Section>
      <Section
        footer={
          <a href="/rules" target="_blank" rel="noopener noreferrer" className="font-medium text-primary">
            {t('paymentRules', 'rulesLink')}
          </a>
        }
      >
        <Row
          icon={CalendarCheck}
          title={t('paymentRules', 'acceptLabel')}
          onClick={() => setAccepted(v => !v)}
          end={<RowSwitch checked={accepted} label={t('paymentRules', 'acceptLabel')} onChange={setAccepted} />}
        />
      </Section>
      <ActionButton variant="plain" onClick={closeScreen}>
        {t('paymentRules', 'later')}
      </ActionButton>
    </SubScreen>
  );
};

// ---- hami chat -------------------------------------------------------------------------------------------

type ChatStatus = 'checking' | 'loading' | 'ready' | 'eitaa';
const FRAME_LOAD_TIMEOUT_MS = 12_000;

/** Mini chat of the patient (hami chat webhook in an iframe), after the eitaa gate. */
export const ChatScreen = () => {
  const { hamiChatBook: book, closeScreen, centersReady } = useMyPatients();
  const [status, setStatus] = useState<ChatStatus>('checking');
  const bookId = book ? String(book.id) : null;

  useEffect(() => {
    if (!bookId) return undefined;
    let cancelled = false;
    setStatus('checking');
    (async () => {
      try {
        const channels = await getSelectedOnlineVisitChannels(bookId);
        if (cancelled) return;
        if (parseSelectedOnlineChannel(channels) === 'eitaa') {
          setStatus('eitaa');
          return;
        }
      } catch {
        // کانال خوانده نشد — وب‌هوک مرجع نهایی است
      }
      if (!cancelled) setStatus('loading');
    })();
    return () => {
      cancelled = true;
    };
  }, [bookId]);

  useEffect(() => {
    if (status !== 'loading') return undefined;
    const timer = window.setTimeout(() => setStatus('ready'), FRAME_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  const chatUrl = book ? buildHamiChatUrl(book.id) : '';
  const title = book ? `${t('patient', 'hamiChatDrawerTitle')} · ${formatBookDisplayName(book)}` : t('patient', 'hamiChatDrawerTitle');

  return (
    <SubScreen title={title} onBack={closeScreen} tall>
      {!book ? (
        centersReady ? null : (
          <div className="flex justify-center py-10 text-primary">
            <Spinner />
          </div>
        )
      ) : status === 'eitaa' ? (
        <Section>
          <div className="flex items-center gap-3 px-4 py-5">
            <MessageCircle size={22} strokeWidth={1.8} className="shrink-0 text-primary" aria-hidden />
            <p className="text-[14px] leading-7 text-[#767c86]">{t('patient', 'hamiChatEitaa')}</p>
          </div>
        </Section>
      ) : (
        <>
          <p className="px-1 text-[12.5px] text-[#767c86]">
            {formatClock(book.from)} ·{' '}
            <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="text-primary">
              {t('patient', 'hamiChatOpenTab')}
            </a>
          </p>
          <div className="relative -mx-4 -mb-28 flex-1 overflow-hidden bg-white">
            {status !== 'ready' ? (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white text-[13px] text-[#767c86]">
                <Spinner className="text-primary" />
                {t('patient', 'hamiChatLoading')}
              </div>
            ) : null}
            <iframe
              className="h-full min-h-[calc(100dvh-120px)] w-full border-0"
              src={status === 'checking' ? undefined : chatUrl}
              title={t('patient', 'hamiChatDrawerTitle')}
              onLoad={() => setStatus(prev => (prev === 'eitaa' ? prev : 'ready'))}
              allow="clipboard-read; clipboard-write"
            />
          </div>
        </>
      )}
    </SubScreen>
  );
};

// ---- settings gear --------------------------------------------------------------------------------------------

/** nelson's settings sheet: the language / theme rows are SPA-only there, the support link is what applies here. */
export const SettingsScreen = () => {
  const { closeScreen } = useMyPatients();
  return (
    <SubScreen title={t('settings', 'sheetTitle')} onBack={closeScreen}>
      <Section>
        <Row
          icon={Headphones}
          title={t('settings', 'supportLabel')}
          subtitle={t('settings', 'supportHint')}
          onClick={() => window.open(SUPPORT_URL, '_blank', 'noopener,noreferrer')}
        />
      </Section>
    </SubScreen>
  );
};
