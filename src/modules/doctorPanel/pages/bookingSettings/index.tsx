import { SETTINGS_PAGE_BG } from '@/common/components/settings/settingsList';
import { CenterChooser, CenterSelect } from './components/centerSelect';
import { ChatSections } from './components/chatSections';
import { OfficeSections } from './components/officeSections';
import { EmptyState, LoadFailed, RowsSkeleton } from './components/ui';
import { bsT } from './messages';
import { useBookingSettings } from './useBookingSettings';

const Body = () => {
  const state = useBookingSettings();
  const { centers, centersLoading, centersError, refetchCenters, selectedCenter, selectCenter, isOnline, hasActiveOfficeBooking } = state;

  if (centersLoading) return <RowsSkeleton rows={3} />;
  if (centersError) return <LoadFailed message={bsT('page', 'centersLoadError')} onRetry={() => refetchCenters()} />;
  if (centers.length === 0) {
    return (
      <EmptyState title={bsT('page', 'title')} message={bsT('page', 'noCenters')} />
    );
  }
  if (!selectedCenter) return <CenterChooser centers={centers} onSelect={selectCenter} />;

  return (
    <>
      <CenterSelect centers={centers} selected={selectedCenter} onSelect={selectCenter} />
      {isOnline ? (
        <ChatSections />
      ) : hasActiveOfficeBooking ? (
        <OfficeSections key={String(selectedCenter.id)} state={state} />
      ) : (
        <EmptyState title={bsT('page', 'noActiveCenter')} message={bsT('page', 'noActiveCenterHint')} />
      )}
    </>
  );
};

export const BookingSettingsPage = () => (
  <div className={`min-h-full ${SETTINGS_PAGE_BG}`} dir="rtl">
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pb-28 pt-3">
      <Body />
    </div>
  </div>
);

export default BookingSettingsPage;
