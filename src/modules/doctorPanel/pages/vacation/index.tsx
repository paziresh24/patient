import { SETTINGS_PAGE_BG } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { RowsSkeleton } from '@/modules/doctorHome/components/profileSettings/chatSettingsUi';
import { useSelectedCenterStore } from '@/modules/doctorHome/store/selectedCenter';
import { Plus, AlertTriangle } from 'lucide-react';
import { PanelIcon, PanelPrimaryButton } from '../../components/ui';
import { useQueryClient } from '@tanstack/react-query';
import moment from 'jalali-moment';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  BookConflictResponse,
  PanelCenter,
  Vacation,
  createVacation,
  deleteBooks,
  deleteVacation,
  moveBooks,
  notifyVacation,
  updateVacation,
  useDoctorPanelCenters,
  useHolidays,
  useVacations,
  vacationsKey,
} from '../../apis/vacation';
import { CenterChooser, CenterSelectBox, getCenterName } from './components/centerPicker';
import { PillPicker } from './components/ui';
import { VacationList } from './components/vacationList';
import { ConflictSheet, DeleteConfirmDialog, NotifySheet, VacationFormPayload, VacationFormSheet } from './components/vacationModals';
import { JALALI_MONTHS, readCenterIdFromLocation, toFaNumber } from './utils';

const YEAR_OPTIONS = [1404, 1405, 1406];
const LAST_CENTER_KEY = 'p24-panel-vacation-center';

const canManageVacationForCenter = (center: PanelCenter) => {
  const typeId = center.type_id;
  return typeId === 1 || (typeId === 3 && String(center.id) === '5532');
};

type Pending = { from: number; to: number };
type Flow = { centerId: number | string; pending: Pending; editing: Vacation | null; conflict: BookConflictResponse };
type NotifyData = { from: number; to: number; fullDay: boolean; fromTime: string; toTime: string };

const readLastCenter = () => {
  try {
    return localStorage.getItem(LAST_CENTER_KEY);
  } catch {
    return null;
  }
};

export const VacationPage = () => {
  const queryClient = useQueryClient();
  const storeCenterId = useSelectedCenterStore(state => state.selectedCenterId);
  const centersQuery = useDoctorPanelCenters();
  const centers = centersQuery.data ?? [];
  const holidays = useHolidays().data ?? [];

  const [pickedId, setPickedId] = useState<string | null>(null);
  const [preferredId, setPreferredId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState(() => moment().jYear());
  const [selectedMonth, setSelectedMonth] = useState(() => moment().jMonth() + 1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vacation | null>(null);
  const [deleting, setDeleting] = useState<Vacation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [flow, setFlow] = useState<Flow | null>(null);
  const [isDeletingBooks, setIsDeletingBooks] = useState(false);
  const [pendingNotify, setPendingNotify] = useState<NotifyData | null>(null);

  // deep link (?center_id=) first, then the last center used here; the doctor home's choice comes after
  useEffect(() => {
    setPreferredId(readCenterIdFromLocation() ?? readLastCenter());
  }, []);

  const wantedId = pickedId ?? preferredId ?? storeCenterId;
  const selectedCenter = centers.find(c => String(c.id) === wantedId) ?? null; // nelson never auto-picks a center: with none known it shows the chooser
  const canManage = !!selectedCenter && canManageVacationForCenter(selectedCenter);

  const vacationsQuery = useVacations(selectedCenter?.id, selectedYear, selectedMonth, canManage);
  const vacations = canManage ? vacationsQuery.data ?? [] : [];

  useEffect(() => {
    if (centersQuery.isError && !centersQuery.data) toast.error('خطا در بارگذاری اطلاعات');
  }, [centersQuery.isError, centersQuery.data]);
  useEffect(() => {
    if (vacationsQuery.isError) toast.error('خطا در بارگذاری لیست تعطیلی‌ها');
  }, [vacationsQuery.isError]);

  const refreshVacations = (centerId: number | string) => queryClient.invalidateQueries(vacationsKey(centerId));

  const pickCenter = (center: PanelCenter) => {
    setPickedId(String(center.id));
    try {
      localStorage.setItem(LAST_CENTER_KEY, String(center.id));
    } catch {
      // storage blocked: the choice just isn't remembered
    }
  };

  const openForm = (vacation: Vacation | null) => {
    setEditing(vacation);
    setFormOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleting || !selectedCenter) return;
    setIsDeleting(true);
    try {
      await deleteVacation(selectedCenter.id, deleting.from, deleting.to);
      toast.success('تعطیلی با موفقیت حذف شد');
      await refreshVacations(selectedCenter.id);
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'خطا در حذف تعطیلی');
    } finally {
      setIsDeleting(false);
      setDeleting(null);
    }
  };

  const openConflict = (conflict: BookConflictResponse, data: Pending) => {
    if (!selectedCenter) return;
    setFlow({ centerId: selectedCenter.id, pending: { from: data.from, to: data.to }, editing, conflict });
    setFormOpen(false);
  };

  const handleSaveVacation = async (data: VacationFormPayload) => {
    if (!selectedCenter) return;
    const fromTime = data.fromTime || moment(data.from * 1000).locale('en').format('HH:mm');
    const toTime = data.toTime || moment(data.to * 1000).locale('en').format('HH:mm');

    if (!canManage) {
      setPendingNotify({ from: data.from, to: data.to, fullDay: !!data.fullDay, fromTime, toTime });
      setFormOpen(false);
      return;
    }

    try {
      const response = editing
        ? await updateVacation(selectedCenter.id, { from: data.from, to: data.to, old_from: editing.from, old_to: editing.to })
        : await createVacation(selectedCenter.id, data);

      if (response.status === 'BOOK_CONFLICT') {
        openConflict(response as BookConflictResponse, data);
        return;
      }
      toast.success('تعطیلی با موفقیت ثبت شد');
      setFormOpen(false);
      await refreshVacations(selectedCenter.id);
    } catch (error: any) {
      const responseData = error.response?.data;
      if (responseData?.status === 'BOOK_CONFLICT') {
        openConflict(responseData as BookConflictResponse, data);
        return;
      }
      toast.error(responseData?.message || 'خطا در ثبت تعطیلی');
    }
  };

  const applyPendingVacation = async (current: Flow) => {
    if (current.editing) {
      await updateVacation(current.centerId, {
        from: current.pending.from,
        to: current.pending.to,
        old_from: current.editing.from,
        old_to: current.editing.to,
      });
    } else {
      await createVacation(current.centerId, current.pending);
    }
  };

  const handleMoveBooks = async (targetFrom: number) => {
    if (!flow) return;
    try {
      await moveBooks(String(flow.centerId), { book_from: flow.pending.from, book_to: flow.pending.to, target_from: targetFrom, confirmed: true });
      await applyPendingVacation(flow);
      await refreshVacations(flow.centerId);
      setFlow(null);
      toast.success('نوبت‌ها با موفقیت جابجا شدند');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'خطا در جابجایی نوبت‌ها');
    }
  };

  const handleDeleteBooks = async () => {
    if (!flow) return;
    setIsDeletingBooks(true);
    try {
      await deleteBooks(String(flow.centerId), { from: flow.pending.from, to: flow.pending.to });
      await applyPendingVacation(flow);
      await refreshVacations(flow.centerId);
      setFlow(null);
      toast.success('نوبت‌ها با موفقیت حذف شدند');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'خطا در حذف نوبت‌ها');
    } finally {
      setIsDeletingBooks(false);
    }
  };

  const handleNotify = async (phoneNumber: string) => {
    if (!selectedCenter || !pendingNotify) return;
    try {
      await notifyVacation(phoneNumber, pendingNotify, selectedCenter);
      toast.success('اطلاع‌رسانی با موفقیت ارسال شد');
      setPendingNotify(null);
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'خطا در ارسال اطلاع‌رسانی');
      throw error;
    }
  };

  const yearOptions = YEAR_OPTIONS.includes(selectedYear) ? YEAR_OPTIONS : [...YEAR_OPTIONS, selectedYear].sort();

  return (
    <div className={classNames('min-h-full flex-grow', SETTINGS_PAGE_BG)}>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pb-28 pt-3">
        {centers.length === 0 ? (
          centersQuery.isError || (centersQuery.isFetched && !centersQuery.isFetching) ? (
            <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3">
              <PanelIcon icon={AlertTriangle} />
              <p className="min-w-0 flex-1 text-[14px] leading-6 text-[#222]">هیچ مرکزی یافت نشد. لطفاً ابتدا مرکز خود را ثبت کنید.</p>
            </div>
          ) : (
            <RowsSkeleton rows={3} />
          )
        ) : !selectedCenter ? (
          <CenterChooser centers={centers} onSelect={pickCenter} />
        ) : (
          <>
            <CenterSelectBox centers={centers} selectedCenterId={selectedCenter.id} onSelect={pickCenter} />

            <div className="rounded-2xl bg-white p-4">
              {/* nelson .vacation-page-toolbar (mobile): add button, then the title, then the year/month filters centered, hairline under */}
              <div className="flex flex-col gap-4 border-b border-black/[0.06] pb-4">
                <PanelPrimaryButton onClick={() => openForm(null)}>
                  <Plus size={20} strokeWidth={2} aria-hidden />
                  افزودن تعطیلی
                </PanelPrimaryButton>
                <h3 className="text-[15px] font-medium text-[#222]">لیست تعطیلی‌های ثبت شده</h3>
                <div className="flex items-center justify-center gap-2">
                  <PillPicker
                    label="سال"
                    value={selectedYear}
                    valueLabel={toFaNumber(selectedYear)}
                    options={yearOptions.map(year => ({ value: year, label: toFaNumber(year) }))}
                    onChange={setSelectedYear}
                  />
                  <PillPicker
                    label="ماه"
                    value={selectedMonth}
                    valueLabel={JALALI_MONTHS[selectedMonth - 1]}
                    options={JALALI_MONTHS.map((label, index) => ({ value: index + 1, label }))}
                    onChange={setSelectedMonth}
                  />
                </div>
              </div>

              <div className={classNames('-mx-4 -mb-4 overflow-hidden rounded-b-2xl transition-opacity duration-150', vacationsQuery.isFetching && 'opacity-60')}>
                {canManage && !vacationsQuery.data ? (
                  <RowsSkeleton rows={3} />
                ) : (
                  <VacationList vacations={vacations} onEdit={openForm} onDelete={setDeleting} />
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <VacationFormSheet open={formOpen} editingVacation={editing} holidays={holidays} onClose={() => setFormOpen(false)} onSave={handleSaveVacation} />
      <ConflictSheet
        conflict={flow?.conflict ?? null}
        holidays={holidays}
        isDeleting={isDeletingBooks}
        onMove={handleMoveBooks}
        onDelete={handleDeleteBooks}
        onClose={() => setFlow(null)}
      />
      <NotifySheet
        open={!!pendingNotify}
        centerName={selectedCenter ? getCenterName(selectedCenter) : ''}
        onNotify={handleNotify}
        onClose={() => setPendingNotify(null)}
      />
      {deleting && <DeleteConfirmDialog vacationDate={deleting.from} isDeleting={isDeleting} onConfirm={handleConfirmDelete} onClose={() => setDeleting(null)} />}
    </div>
  );
};

export default VacationPage;
