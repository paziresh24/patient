import { SETTINGS_PAGE_BG } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { Plus, RefreshCw, AlertTriangle } from 'lucide-react';
import { Component, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { t, tf } from '../messages';
import { useMyPatients } from '../myPatientsContext';
import { booksForDay, getCalendarViewDayStarts } from '../utils/calendar';
import { bookDayTimestamp, formatJalaliDayWithWeekday, toPersianNumber } from '../utils/dates';
import { isDayPulseUiEnabled } from '../utils/dayPulse';
import { filterAppointmentsByPatientSearch, resolveCalendarSearchFocusIndex, sortCalendarSearchMatches } from '../utils/search';
import { CalendarStatusKey, filterAppointmentsByStatusSelection } from '../utils/status';
import { useCalendarStatusColors } from '../utils/statusColors';
import { AddFlow } from './addFlow';
import { AppointmentList } from './appointmentList';
import { CalendarSection, DaySheetRow } from './calendarSection';
import { CentersScreen } from './centersScreen';
import { DateNavCard } from './dayControls';
import { ColorsButton, FilterButton, CenterSelect, OnlineToggleBlock, ToolbarRow } from './pageHeader';
import { FilterSheet } from './filterSheet';
import { MultiAccountBanner } from './multiAccountBanner';
import PatientFlow from './patientInfo';
import { usePrescriptionTrackingByBook } from './patientInfo/usePrescriptionTrackingByBook';
import { AddChooserScreen, ChatScreen, ColorsScreen, DateScreen, RulesScreen, SettingsScreen, StatsScreen } from './screens';
import { SearchField } from './searchField';
import { PanelTextButton } from '../../../components/ui';
import { EmptyCard, ListSkeleton, Section, SubScreen } from './ui';
import Skeleton from '@/common/components/atom/skeleton';
import { useVisitStatusByBook } from './useVisitStatusByBook';

const useNowSec = () => {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
};

/** A render error in one section must not blank the whole page. */
class SectionBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <EmptyCard icon={AlertTriangle} tone="danger" title={t('page', 'calendarErrorTitle')} hint={t('page', 'calendarError')}>
        <PanelTextButton icon={RefreshCw} onClick={() => this.setState({ failed: false })}>
          {t('common', 'retry')}
        </PanelTextButton>
      </EmptyCard>
    );
  }
}

/** A render error inside the patient sheet / add flow closes only that surface (nelson's PatientInfo / AddPatient boundaries). */
class ScreenBoundary extends Component<{ children: ReactNode; title: string; message: string; onClose: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { title, message, onClose } = this.props;
    return (
      <SubScreen title={title} onBack={onClose}>
        <EmptyCard icon={AlertTriangle} tone="danger" title={title} hint={message}>
          <PanelTextButton icon={RefreshCw} onClick={() => this.setState({ failed: false })}>
            {t('common', 'retry')}
          </PanelTextButton>
        </EmptyCard>
      </SubScreen>
    );
  }
}

/** One month-grid day opened as a sheet. */
const CalendarDayScreen = () => {
  const {
    screenParam,
    closeScreen,
    calendarAppointments,
    calendarLoadingDays,
    calendarFailedDays,
    retryCalendarDay,
    handleOpenPatient,
    pageViewMode,
    setPageViewMode,
    calendarView,
    setCalendarView,
    setCalendarAnchor,
  } = useMyPatients();
  const dayTs = Number(screenParam);

  // opened from a shared URL: make sure the day's data is part of the calendar window
  useEffect(() => {
    if (!Number.isFinite(dayTs) || dayTs <= 0) return;
    if (pageViewMode !== 'calendar') setPageViewMode('calendar');
    if (calendarView !== 'month') setCalendarView('month');
    setCalendarAnchor(dayTs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayTs]);

  const books = useMemo(() => booksForDay(calendarAppointments, dayTs), [calendarAppointments, dayTs]);
  const loading = calendarLoadingDays.has(dayTs);
  const failed = calendarFailedDays.has(dayTs);

  return (
    <SubScreen
      title={Number.isFinite(dayTs) ? formatJalaliDayWithWeekday(dayTs) : t('calendar', 'day')}
      onBack={closeScreen}
      header={
        <div className="flex flex-col items-center">
          <h2 className="truncate text-[16px] font-bold leading-6 text-[#222]">{Number.isFinite(dayTs) ? formatJalaliDayWithWeekday(dayTs) : t('calendar', 'day')}</h2>
          <span className="text-[12px] font-medium text-[#767c86]">
            {books.length > 0 ? tf('calendar', 'dayCount', { count: toPersianNumber(books.length) }) : t('calendar', 'noAppointments')}
          </span>
        </div>
      }
    >
      {loading ? (
        <ListSkeleton rows={3} />
      ) : failed ? (
        <EmptyCard icon={AlertTriangle} tone="danger" title={t('calendar', 'dayLoadFailedRetry')}>
          <PanelTextButton icon={RefreshCw} onClick={() => retryCalendarDay(dayTs)}>
            {t('common', 'retry')}
          </PanelTextButton>
        </EmptyCard>
      ) : books.length === 0 ? (
        <EmptyCard title={t('today', 'emptyDay')} />
      ) : (
        <Section>
          {books.map(book => (
            <DaySheetRow key={String(book.id)} book={book} onSelect={handleOpenPatient} />
          ))}
        </Section>
      )}
    </SubScreen>
  );
};

const PATIENT_SCREENS = new Set(['patient', 'block', 'insurance', 'nationalCode', 'otp']);
const ADD_SCREENS = new Set(['add', 'addPrefer', 'addCustom']);

export const MyPatientsContent = () => {
  const router = useRouter();
  const ctx = useMyPatients();
  const {
    userId,
    userLoading,
    centers,
    centersReady,
    selectedCenter,
    appointments,
    calendarAppointments,
    loadingBooks,
    pageViewMode,
    setPageViewMode,
    otherAccounts,
    showAddBookButton,
    openAddChooser,
    prescriptionV2Enabled,
    prescriptionInsuranceEligible,
    hamiChatBook,
    screen,
    openScreen,
    selectedDate,
    setSelectedDate,
    calendarView,
    calendarAnchor,
    handleCloseAddPatient,
    handleClosePatient,
  } = ctx;

  const nowSec = useNowSec();
  const { palettes, setStatusBorderColor, resetStatusColors } = useCalendarStatusColors();
  const [searchQuery, setSearchQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const [pulseFocusBookId, setPulseFocusBookId] = useState<string | null>(null);
  const [statusSelection, setStatusSelection] = useState<ReadonlySet<CalendarStatusKey>>(() => new Set());
  const [filterOpen, setFilterOpen] = useState(false);

  const calendarMode = pageViewMode === 'calendar';
  // nelson: the calendar (search matches, status counts, grid) only sees the days of the visible day / week / month
  const calendarViewDaySet = useMemo(() => new Set(getCalendarViewDayStarts(calendarAnchor, calendarView)), [calendarAnchor, calendarView]);
  const calendarInView = useMemo(
    () => calendarAppointments.filter(book => calendarViewDaySet.has(bookDayTimestamp(book))),
    [calendarAppointments, calendarViewDaySet],
  );
  const source = calendarMode ? calendarInView : appointments;
  const dayPulseUiVisible = useMemo(() => isDayPulseUiEnabled(), []);
  // tracking codes come from the whole day (not the filtered list) so they stay searchable
  const trackingByBook = usePrescriptionTrackingByBook(
    appointments,
    centers,
    selectedCenter,
    prescriptionV2Enabled && prescriptionInsuranceEligible === true,
  );
  const searched = useMemo(
    () => filterAppointmentsByPatientSearch(source, searchQuery, trackingByBook),
    [source, searchQuery, trackingByBook],
  );
  const filtered = useMemo(
    () => filterAppointmentsByStatusSelection(searched, statusSelection, nowSec),
    [searched, statusSelection, nowSec],
  );
  // status-filter counts: calendar = visible days narrowed by the search, list = the whole day
  const filterSource = calendarMode ? searched : appointments;
  const visitStatusByBook = useVisitStatusByBook(appointments, { chatBookId: hamiChatBook ? String(hamiChatBook.id) : null });

  const toggleStatus = useCallback((key: CalendarStatusKey) => {
    setStatusSelection(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // search match navigation (calendar mode highlights one booking at a time, chronologically)
  const matches = useMemo(
    () => (calendarMode && searchQuery ? sortCalendarSearchMatches(filtered) : []),
    [calendarMode, searchQuery, filtered],
  );
  const matchCount = matches.length;
  // the first match for a query is the nearest upcoming booking; arrows move from there. The focus follows the
  // appointment id (not an index), so reloads / filter changes never jump to a different match.
  const desiredFocusRef = useRef('');
  const lastQueryRef = useRef('');
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    if (!calendarMode || !searchQuery.trim()) {
      setFocusId(null);
      setMatchIndex(0);
      desiredFocusRef.current = '';
      lastQueryRef.current = '';
      return;
    }
    if (matches.length === 0) {
      setFocusId(null);
      return;
    }
    if (lastQueryRef.current !== searchQuery) {
      lastQueryRef.current = searchQuery;
      desiredFocusRef.current = '';
    }
    const resolved = resolveCalendarSearchFocusIndex(matches, desiredFocusRef.current);
    if (!resolved) {
      setFocusId(null);
      return;
    }
    desiredFocusRef.current = resolved.id;
    setMatchIndex(current => (current === resolved.index ? current : resolved.index));
    setFocusId(current => (current === resolved.id ? current : resolved.id));
  }, [calendarMode, searchQuery, matches]);
  const stepMatch = useCallback(
    (delta: number) => {
      if (matches.length < 2) return;
      const current = matches.findIndex(book => String(book.id) === desiredFocusRef.current);
      const next = (Math.max(current, 0) + delta + matches.length) % matches.length;
      const id = String(matches[next].id);
      desiredFocusRef.current = id;
      setMatchIndex(next);
      setFocusId(id);
    },
    [matches],
  );

  // ?rxBook=<bookId> (return from prescription): scroll + highlight the row, then strip the param
  const rxBookParam = typeof router.query.rxBook === 'string' ? router.query.rxBook.trim() : '';
  useEffect(() => {
    if (!rxBookParam || appointments.length === 0) return undefined;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tryScroll = () => {
      const el = document.querySelector(`[data-book-id="${CSS.escape(rxBookParam)}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setPulseFocusBookId(rxBookParam);
        window.setTimeout(() => setPulseFocusBookId(null), 4000);
        const { rxBook: _rx, ...rest } = router.query;
        void router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true, scroll: false });
        return;
      }
      tries += 1;
      if (tries < 20) timer = setTimeout(tryScroll, 300);
    };
    tryScroll();
    return () => {
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rxBookParam, appointments]);

  const pulseTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (pulseTimer.current != null) window.clearTimeout(pulseTimer.current);
    },
    [],
  );
  const handleDayPulseJump = useCallback((bookId: string) => {
    setPulseFocusBookId(bookId);
    if (pulseTimer.current != null) window.clearTimeout(pulseTimer.current);
    pulseTimer.current = window.setTimeout(() => {
      setPulseFocusBookId(current => (current === bookId ? null : current));
      pulseTimer.current = null;
    }, 2600);
    window.requestAnimationFrame(() => {
      document.getElementById(`book-card-${bookId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, []);

  const hasActiveSearch = searchQuery.length > 0;
  const hasStatusFilter = statusSelection.size > 0;
  const calendarEmptyHint =
    filtered.length === 0 && source.length > 0 ? (hasActiveSearch ? 'search' : hasStatusFilter ? 'status' : null) : null;
  const clearSearch = useCallback(() => setSearchQuery(''), []);

  if (userLoading) {
    return (
      <div className={classNames('min-h-full pb-28', SETTINGS_PAGE_BG)} dir="rtl">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pt-3" aria-busy="true" aria-label={t('page', 'loadingAria')}>
          <div aria-hidden className="flex items-center justify-between gap-2">
            <Skeleton w="12rem" h="2.75rem" rounded="lg" />
            <Skeleton w="5.5rem" h="2.75rem" rounded="lg" />
          </div>
          <Skeleton w="100%" h="3.5rem" rounded="lg" />
          <Skeleton w="100%" h="3.5rem" rounded="lg" />
          <p className="px-1 text-[13px] text-[#767c86]">{t('page', 'loadingHint')}</p>
          <ListSkeleton />
        </div>
      </div>
    );
  }

  if (!userId) {
    return (
      <div className={classNames('min-h-full', SETTINGS_PAGE_BG)} dir="rtl">
        <div className="mx-auto w-full max-w-xl px-4 py-4">
          <EmptyCard icon={AlertTriangle} tone="danger" title={t('page', 'userIdMissing')} />
        </div>
      </div>
    );
  }

  // nelson: the FAB / + New exist only while one active office is the selected centre (calendar slots add on their own)
  const showFab = showAddBookButton;

  return (
    <div className={classNames('min-h-full pb-28', SETTINGS_PAGE_BG)} dir="rtl">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pt-3">
        {otherAccounts ? <MultiAccountBanner data={otherAccounts} /> : null}
        <ToolbarRow />
        <CenterSelect />
        {!calendarMode ? <DateNavCard /> : null}

        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <SearchField
              value={searchQuery}
              onChange={setSearchQuery}
              matchIndex={matchIndex}
              matchCount={calendarMode ? matchCount : 0}
              onNextMatch={() => stepMatch(1)}
              onPrevMatch={() => stepMatch(-1)}
            />
          </div>
          <FilterButton count={statusSelection.size} onClick={() => setFilterOpen(true)} />
          {calendarMode ? <ColorsButton onClick={() => openScreen('colors')} /> : null}
        </div>

        <OnlineToggleBlock />

        <SectionBoundary key={`${pageViewMode}-${calendarView}`}>
          {calendarMode ? (
            <CalendarSection
              appointments={filtered}
              focusId={focusId}
              palettes={palettes}
              nowSec={nowSec}
              emptyHint={calendarEmptyHint}
              onClearSearch={clearSearch}
            />
          ) : (
            <AppointmentList
              filtered={filtered}
              searchQuery={searchQuery}
              hasStatusFilter={hasStatusFilter}
              nowSec={nowSec}
              trackingByBook={trackingByBook}
              visitStatusByBook={visitStatusByBook}
              showNowBadge={dayPulseUiVisible}
              dayPulseUiVisible={dayPulseUiVisible}
              selectedStatuses={statusSelection}
              onToggleStatus={toggleStatus}
              onJumpToBook={handleDayPulseJump}
              pulseFocusBookId={pulseFocusBookId}
              onClearSearch={clearSearch}
            />
          )}
        </SectionBoundary>
      </div>

      {showFab && !screen ? (
        <button
          type="button"
          onClick={() => openAddChooser()}
          aria-label={t('addBook', 'button')}
          className="fixed bottom-24 end-4 z-30 flex h-14 md:hidden items-center gap-1.5 rounded-full bg-primary px-5 text-[15px] font-medium text-white shadow-lg transition-colors duration-150 active:bg-primary/90 "
        >
          <Plus size={22} strokeWidth={1.8} aria-hidden />
          {t('addNew', 'button')}
        </button>
      ) : null}

      {filterOpen ? (
        <FilterSheet
          appointments={filterSource}
          selected={statusSelection}
          nowSec={nowSec}
          palettes={palettes}
          loading={loadingBooks}
          onToggle={toggleStatus}
          onClose={() => setFilterOpen(false)}
        />
      ) : null}
      {screen === 'settings' ? <SettingsScreen /> : null}
      {screen === 'centers' ? <CentersScreen /> : null}
      {screen === 'date' ? <DateScreen /> : null}
      {screen === 'stats' ? <StatsScreen /> : null}
      {screen === 'colors' ? (
        <ColorsScreen palettes={palettes} onChange={setStatusBorderColor} onReset={resetStatusColors} />
      ) : null}
      {screen === 'calendarDay' ? <CalendarDayScreen /> : null}
      {screen === 'addNew' ? <AddChooserScreen /> : null}
      {screen && ADD_SCREENS.has(screen) ? (
        <ScreenBoundary title={t('page', 'addPatientErrorTitle')} message={t('page', 'addPatientError')} onClose={handleCloseAddPatient}>
          <AddFlow />
        </ScreenBoundary>
      ) : null}
      {screen === 'rules' ? <RulesScreen /> : null}
      {screen === 'chat' ? <ChatScreen /> : null}
      {screen && PATIENT_SCREENS.has(screen) ? (
        <ScreenBoundary title={t('page', 'patientInfoErrorTitle')} message={t('page', 'patientInfoError')} onClose={handleClosePatient}>
          <PatientFlow />
        </ScreenBoundary>
      ) : null}
    </div>
  );
};

export default MyPatientsContent;
