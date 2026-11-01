import { RowSwitch } from '@/modules/doctorHome/components/profileSettings/chatSettingsUi';
import { Video } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { deleteBooksAfterDeactiveOnlineVisit, getOnlineVisitCountAfterDeactivation, toggleCanBooking } from '../../../apis/myPatients';
import { t, tf } from '../messages';
import { useMyPatients } from '../myPatientsContext';
import { extractOvGuardConflictMessage } from '../utils/books';
import { toPersianNumber } from '../utils/dates';
import { enableOnlineVisit } from '../utils/enableOnlineVisit';
import { OvGuardDialog, type GuardBlocked } from './ovGuardDialog';
import { ConfirmDialog, Row, Spinner } from './ui';

const TOAST_MS = 6000;

/** Online-visit on/off row: enabling = single-source luthuli guard (with legacy fallback), disabling = future-bookings count + legacy switch. */
export const OnlineVisitRow = () => {
  const { onlineCenter, canBooking, updateCanBooking, onlineServicesLoading: statusLoading } = useMyPatients();
  const userCenterId = onlineCenter?.user_center_id as string | number;
  const [loading, setLoading] = useState(false);
  const [pendingDirection, setPendingDirection] = useState<'enable' | 'disable' | null>(null);
  const [showDialog, setShowDialog] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [guardBlocked, setGuardBlocked] = useState<GuardBlocked | null>(null);

  const isActive = canBooking === 1;
  const busy = statusLoading || loading;

  const applyToggleResult = (newCanBooking: number, wasActive: boolean, futureCount: number) => {
    updateCanBooking(newCanBooking);
    toast.success(t('onlineToggle', newCanBooking === 1 ? 'activateFromSwitch' : 'deactivateFromSwitch'), { duration: TOAST_MS });
    if (wasActive && futureCount > 0) {
      setPendingCount(futureCount);
      setShowDialog(true);
    }
  };

  /** A blocked result changes nothing: the chats sheet opens; network errors are thrown to the caller's toast. */
  const runEnable = async () => {
    const result = await enableOnlineVisit(userCenterId);
    if (result.blocked) {
      setGuardBlocked({ openCount: result.openCount, chats: result.chats });
      return;
    }
    // read-back سرور ملاک است — نه مقدار درخواستی
    applyToggleResult(result.canBooking, false, 0);
  };

  const handleToggle = async () => {
    if (busy) return;
    const previousBooking = canBooking;
    const wasActive = previousBooking === 1;
    setLoading(true);
    setPendingDirection(wasActive ? 'disable' : 'enable');

    try {
      if (!wasActive) {
        await runEnable();
        return;
      }
      // switching off: the same path for everyone
      let futureCount = 0;
      try {
        futureCount = await getOnlineVisitCountAfterDeactivation(userCenterId);
      } catch {
        toast.error(t('onlineToggle', 'futureBooksError'));
        return;
      }
      const newCanBooking = await toggleCanBooking(userCenterId, previousBooking);
      applyToggleResult(newCanBooking, wasActive, futureCount);
    } catch (err) {
      // 409 of the legacy path = a covered doctor with an open chat: show the server's Persian reason
      toast.error(extractOvGuardConflictMessage(err) ?? t('onlineToggle', 'toggleError'));
    } finally {
      setLoading(false);
      setPendingDirection(null);
    }
  };

  const handleCancelBooks = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await deleteBooksAfterDeactiveOnlineVisit(userCenterId);
      toast.success(t('onlineToggle', 'cancelBooksSuccess'), { duration: TOAST_MS });
      setShowDialog(false);
    } catch {
      toast.error(t('onlineToggle', 'cancelBooksError'));
    } finally {
      setLoading(false);
    }
  };

  const status = statusLoading
    ? t('onlineToggle', 'statusLoading')
    : pendingDirection
    ? t('onlineToggle', pendingDirection === 'enable' ? 'enabling' : 'disabling')
    : `(${t('onlineToggle', isActive ? 'active' : 'inactive')})`;

  return (
    <>
      <Row
        icon={Video}
        title={t('onlineToggle', 'title')}
        subtitle={status}
        onClick={() => void handleToggle()}
        end={
          statusLoading || pendingDirection ? (
            <Spinner className="text-primary" />
          ) : (
            <RowSwitch checked={isActive} label={t('onlineToggle', 'switchAria')} disabled={loading} onChange={() => void handleToggle()} />
          )
        }
      />

      <ConfirmDialog
        open={showDialog}
        title={t('onlineToggle', 'modalTitle')}
        onDismiss={() => !loading && setShowDialog(false)}
        actions={[
          { label: t('onlineToggle', 'cancelBook'), tone: 'danger', onClick: () => void handleCancelBooks(), loading },
          {
            label: pendingCount === 1 ? t('onlineToggle', 'willVisitOne') : t('onlineToggle', 'willVisitMany'),
            tone: 'plain',
            onClick: () => setShowDialog(false),
            disabled: loading,
          },
        ]}
      >
        <p>
          {pendingCount === 1
            ? t('onlineToggle', 'pendingOne')
            : tf('onlineToggle', 'pendingMany', { count: toPersianNumber(pendingCount) })}
        </p>
        <p className="mt-1 font-medium text-[#222]">{t('onlineToggle', 'cancelQuestion')}</p>
        <p className="mt-1 text-[12.5px] text-[#767c86]">{t('onlineToggle', 'cancelSmsHint')}</p>
      </ConfirmDialog>

      <OvGuardDialog blocked={guardBlocked} onDismiss={() => setGuardBlocked(null)} />
    </>
  );
};
