import type { ReactNode } from 'react';
import { CalendarDays, CalendarPlus, FilterX, RefreshCw, SearchX, AlertTriangle } from 'lucide-react';
import type { PrescriptionTrackingByBook } from './patientInfo/usePrescriptionTrackingByBook';
import { t } from '../messages';
import { useMyPatients } from '../myPatientsContext';
import type { AppointmentBook } from '../types';
import { DOCTOR_REGISTER_URL } from '../utils/centerStatus';
import AppointmentRow from './appointmentRow';
import { PanelTextButton } from '../../../components/ui';
import type { CalendarStatusKey } from '../utils/status';
import { DayPulse } from './dayPulse';
import { EmptyCard, ListSkeleton } from './ui';
import { OfflineState } from '@/modules/offline/OfflineState';
import { useAppOffline } from '@/modules/offline/useAppOffline';
import type { VisitStatusByBook } from './useVisitStatusByBook';

/** Day list (or its skeleton / empty / error states) as chat-list rows. */
export const AppointmentList = ({
  filtered,
  searchQuery,
  hasStatusFilter,
  nowSec,
  trackingByBook,
  visitStatusByBook,
  showNowBadge,
  pulseFocusBookId,
  dayPulseUiVisible,
  selectedStatuses,
  onToggleStatus,
  onJumpToBook,
  onClearSearch,
}: {
  filtered: AppointmentBook[];
  searchQuery: string;
  hasStatusFilter: boolean;
  nowSec: number;
  trackingByBook: PrescriptionTrackingByBook;
  visitStatusByBook: VisitStatusByBook;
  showNowBadge: boolean;
  pulseFocusBookId: string | null;
  dayPulseUiVisible: boolean;
  selectedStatuses: ReadonlySet<CalendarStatusKey>;
  onToggleStatus: (key: CalendarStatusKey) => void;
  onJumpToBook: (bookId: string) => void;
  onClearSearch: () => void;
}) => {
  const {
    centers,
    centersReady,
    centersError,
    selectedCenter,
    appointments,
    loadingBooks,
    booksTransition,
    booksError,
    loadAppointments,
    multiPlatform,
    visitChannels,
    pendingVisitIds,
    pendingSecureCallIds,
    emptyListMessage,
    showAddBookButton,
    handleOpenPatient,
    handleVisitToggle,
    handleSecureCall,
    openHamiChat,
    openAddChooser,
    reloadCenters,
  } = useMyPatients();
  const offline = useAppOffline();

  const renderStates = (): ReactNode => {
    // nothing to show yet and no internet: one calm offline state (not a red error or an endless skeleton)
    // (an empty center list offline means «not loaded», never «no centers»)
    if (offline && (centersError || booksError || !centersReady || loadingBooks || centers.length === 0)) return <OfflineState />;
    if (centersError) {
      return (
        <EmptyCard icon={AlertTriangle} tone="danger" title={t('page', 'centersLoadError')}>
          <PanelTextButton icon={RefreshCw} onClick={reloadCenters}>
            {t('common', 'retry')}
          </PanelTextButton>
        </EmptyCard>
      );
    }
    if (booksError) {
      return (
        <EmptyCard icon={AlertTriangle} tone="danger" title={t('page', 'booksLoadErrorTitle')} hint={t('page', 'booksLoadError')}>
          <PanelTextButton icon={RefreshCw} onClick={loadAppointments}>
            {t('common', 'retry')}
          </PanelTextButton>
        </EmptyCard>
      );
    }
    if (!centersReady || loadingBooks) {
      return (
        <>
          <p className="mb-3 px-1 text-[13px] text-[#767c86]">{t('page', 'loadingHint')}</p>
          <ListSkeleton />
        </>
      );
    }
    if (centers.length === 0) {
      return (
        <EmptyCard icon={CalendarPlus} title={t('center', 'noCentersEmpty')} hint={t('center', 'noCentersEmptyHint')}>
          <PanelTextButton icon={CalendarPlus} onClick={() => window.open(DOCTOR_REGISTER_URL, '_blank', 'noopener,noreferrer')}>
            {t('center', 'activateOffice')}
          </PanelTextButton>
        </EmptyCard>
      );
    }
    if (appointments.length === 0) {
      return (
        <EmptyCard icon={CalendarDays} title={emptyListMessage} hint={t('page', 'emptyHint')}>
          {showAddBookButton ? (
            <PanelTextButton icon={CalendarPlus} onClick={() => openAddChooser()}>
              {t('addNew', 'button')}
            </PanelTextButton>
          ) : null}
        </EmptyCard>
      );
    }
    if (filtered.length === 0) {
      return searchQuery ? (
        <EmptyCard icon={SearchX} title={t('listSearch', 'empty')} hint={t('listSearch', 'emptyHint')}>
          <PanelTextButton icon={FilterX} onClick={onClearSearch}>
            {t('listSearch', 'clearCta')}
          </PanelTextButton>
        </EmptyCard>
      ) : (
        <EmptyCard icon={FilterX} title={t('listFilter', 'empty')} hint={hasStatusFilter ? t('listFilter', 'emptyHint') : undefined} />
      );
    }

    return (
      <div
        className={booksTransition ? 'pointer-events-none opacity-60 transition-opacity' : 'transition-opacity'}
        aria-busy={booksTransition}
      >
        <div className="flex flex-col gap-3">
          {filtered.map(book => {
            const id = String(book.id);
            return (
              <AppointmentRow
                key={id}
                book={book}
                nowSec={nowSec}
                showPlatform={multiPlatform}
                highlightQuery={searchQuery}
                visitPending={pendingVisitIds.has(id)}
                secureCallPending={pendingSecureCallIds.has(id)}
                visitChannels={visitChannels}
                centers={centers}
                selectedCenter={selectedCenter}
                trackingEntry={trackingByBook.get(id) ?? null}
                visitStatus={visitStatusByBook.get(id)}
                visitStatusKnown={visitStatusByBook.has(id)}
                showNowBadge={showNowBadge}
                pulseFocus={pulseFocusBookId === id}
                onOpenDetails={handleOpenPatient}
                onVisitToggle={handleVisitToggle}
                onSecureCall={handleSecureCall}
                onOpenHamiChat={openHamiChat}
              />
            );
          })}
        </div>
      </div>
    );
  };

  const showDayPulse = dayPulseUiVisible && centersReady && !booksError && !centersError && (loadingBooks || appointments.length > 0);
  return (
    <>
      {showDayPulse ? (
        <div className="mb-3">
          <DayPulse
            appointments={appointments}
            nowSec={nowSec}
            selected={selectedStatuses}
            loading={loadingBooks}
            onToggleStatus={onToggleStatus}
            onJumpToBook={onJumpToBook}
          />
        </div>
      ) : null}
      {renderStates()}
    </>
  );
};
