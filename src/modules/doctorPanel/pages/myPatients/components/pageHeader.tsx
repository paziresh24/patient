import { Section } from './ui';
import classNames from '@/common/utils/classNames';
import Skeleton from '@/common/components/atom/skeleton';
import { BarChart3, ChevronDown, ListFilter, Palette, Plus, Settings } from 'lucide-react';
import { memo } from 'react';
import { t, tf } from '../messages';
import { useMyPatients } from '../myPatientsContext';
import { useAppOffline } from '@/modules/offline/useAppOffline';
import { OFFLINE_TITLE } from '@/modules/offline/OfflineState';
import { centerLabel } from '../utils/centerStatus';
import { formatJalaliDayShort, toPersianNumber } from '../utils/dates';
import { OnlineVisitRow } from './onlineVisitToggle';

const roundBtn =
  'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-primary transition-colors duration-150 active:bg-gray-100';

/** Segmented list/calendar switch with the stats and settings buttons at the other corner (nelson's toolbar row). */
export const ToolbarRow = memo(function ToolbarRow() {
  const {
    pageViewMode,
    setPageViewMode,
    openScreen,
    appointments,
    loadingBooks,
    centersReady,
    selectedDate,
    showAddBookButton,
    openAddChooser,
  } = useMyPatients();
  const statsPending = !centersReady || loadingBooks;
  const statsLabel = tf('today', 'statsAria', { date: formatJalaliDayShort(selectedDate) });
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="grid w-48 grid-cols-2 gap-0.5 rounded-full bg-white p-1" role="tablist" aria-label={t('viewMode', 'ariaLabel')}>
        {(['list', 'calendar'] as const).map(mode => (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={pageViewMode === mode}
            onClick={() => setPageViewMode(mode)}
            className={classNames(
              'h-9 rounded-full text-[13.5px] font-medium transition-colors duration-150',
              pageViewMode === mode ? 'bg-primary text-white' : 'text-[#222] active:bg-gray-100',
            )}
          >
            {t('viewMode', mode)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        {/* nelson: the header «+ جدید» menu is desktop-only (mobile has the floating button) */}
        {showAddBookButton ? (
          <button
            type="button"
            aria-haspopup="menu"
            aria-label={t('addNew', 'menuAria')}
            onClick={() => openAddChooser()}
            className="hidden h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-[14px] font-medium text-white transition-colors duration-150 active:bg-primary/90 md:inline-flex"
          >
            <Plus size={18} strokeWidth={1.8} aria-hidden />
            {t('addNew', 'button')}
            <ChevronDown size={14} strokeWidth={1.8} aria-hidden />
          </button>
        ) : null}
        <button type="button" aria-label={t('settings', 'openAria')} onClick={() => openScreen('settings')} className={roundBtn}>
          <Settings size={20} strokeWidth={1.8} aria-hidden />
        </button>
        <button
          type="button"
          aria-label={statsLabel}
          title={statsLabel}
          aria-busy={statsPending}
          onClick={() => openScreen('stats')}
          className={roundBtn}
        >
          <BarChart3 size={20} strokeWidth={1.8} aria-hidden />
          {statsPending ? (
            <span aria-hidden className="absolute -end-1 -top-1 h-[18px] w-[18px] animate-pulse rounded-full bg-gray-200" />
          ) : appointments.length > 0 ? (
            <span className="absolute -end-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium leading-none text-white">
              {toPersianNumber(appointments.length)}
            </span>
          ) : null}
        </button>
      </div>
    </div>
  );
});

/** «نمایش نوبت‌ها:» + a select-looking button; the options (centers with their status actions) open as a sheet. */
export const CenterSelect = memo(function CenterSelect() {
  const { centers, centersReady, centersError, selectedCenter, selectedCenterObj, openScreen, reloadCenters } = useMyPatients();
  const offlineError = useAppOffline() && (centersError || centers.length === 0);

  const loading = !centersReady && centers.length === 0;
  const label =
    selectedCenter === 'all'
      ? centers.length > 0
        ? t('center', 'allAppointments')
        : t('center', 'selectCenter')
      : selectedCenterObj
      ? centerLabel(selectedCenterObj)
      : t('center', 'selectCenter');

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-2.5" aria-busy={loading}>
      <span className="shrink-0 text-[14px] text-[#767c86]">{t('center', 'label')}</span>
      {loading ? (
        <Skeleton w="100%" h="2.75rem" rounded="lg" />
      ) : (
        <button
          type="button"
          disabled={offlineError || (!centersError && centers.length === 0)}
          onClick={centersError ? reloadCenters : () => openScreen('centers')}
          aria-haspopup="dialog"
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-black/15 bg-white px-3 py-2 text-start transition-colors duration-150 active:bg-gray-50 disabled:opacity-50"
        >
          <span className="min-w-0 flex-1 line-clamp-2 break-words text-center text-[14.5px] font-medium leading-5 text-[#222]">
            {offlineError ? OFFLINE_TITLE : centersError ? t('page', 'centersLoadError') : label}
          </span>
          {offlineError ? null : centersError ? (
            <span className="shrink-0 text-[12px] text-primary">{t('common', 'retry')}</span>
          ) : (
            <ChevronDown size={18} strokeWidth={1.8} className="shrink-0 text-[#767c86]" aria-hidden />
          )}
        </button>
      )}
    </div>
  );
});

/** Online-visit switch (shown under the controls while the online center is selected), hint above like nelson. */
export const OnlineToggleBlock = memo(function OnlineToggleBlock() {
  const { showOnlineToggle, canBooking, onlineServicesLoading } = useMyPatients();
  if (!showOnlineToggle) return null;
  return (
    <>
      {!onlineServicesLoading && canBooking === 0 ? (
        <p className="px-1 text-[12.5px] leading-6 text-[#767c86]">{t('center', 'onlineInactiveHint')}</p>
      ) : null}
      <Section>
        <OnlineVisitRow />
      </Section>
    </>
  );
});

export const FilterButton = ({ count, onClick }: { count: number; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={t('listFilter', 'ariaLabel')}
    title={t('listFilter', 'ariaLabel')}
    className={classNames(
      'relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl transition-colors duration-150 active:opacity-80',
      count > 0 ? 'bg-primary text-white' : 'bg-white text-primary',
    )}
  >
    <ListFilter size={20} strokeWidth={1.8} aria-hidden />
    {count > 0 ? (
      <span className="absolute -end-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-white px-1 text-[10px] font-medium leading-none text-primary ring-1 ring-primary">
        {toPersianNumber(count)}
      </span>
    ) : null}
  </button>
);

export const ColorsButton = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={t('calendarSidebar', 'customizeColors')}
    title={t('calendarSidebar', 'customizeColors')}
    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-primary transition-colors duration-150 active:opacity-80"
  >
    <Palette size={20} strokeWidth={1.8} aria-hidden />
  </button>
);
