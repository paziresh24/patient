import classNames from '@/common/utils/classNames';
import { useSelectedCenterStore } from '@/modules/doctorHome/store/selectedCenter';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import moment from 'jalali-moment';
import { AlertTriangle, CalendarDays, CheckCircle2, Clock, Info } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { PanelCenter, useDoctorPanelCenters } from '../../apis/vacation';
import { deleteWorkhourDateException, useOfficeServicesQuery, useSampleDurationsQuery } from '../../apis/workhours';
import { PanelIcon, PanelRow, PanelPrimaryButton, PanelSection } from '../../components/ui';
import { ConfirmDialog, RowsSkeleton } from './components/controls';
import { PanelCenterChooser, PanelCenterSelect } from '../../components/centerSelect';
import { DurationWheelField } from '../../components/workhourDurationWheel';
import { CopySheet } from './components/copySheet';
import { DaySection, countDaySlots } from './components/daySection';
import { ExceptionSheet } from './components/exceptionSheet';
import {
  WorkhourDateException,
  buildDeleteDateExceptionPayload,
  compareDateExceptionsForDisplay,
  dateExceptionDatedMessage,
  dateExceptionDeleteErrorMessage,
  dateExceptionDeleteSuccessMessage,
  dateExceptionRowKey,
  getDateExceptionDisplayDay,
  jalaliSlashToTimestamp,
} from './dateExceptions';
import { CUSTOM_DURATION_OPTIONS, DISPLAY_ORDER, addedSlotsCount, computeOverlappingSlotIndices, getDayName, getSuggestedDurationForSlots } from './helpers';
import { readCenterIdFromLocation, toFaNumber } from './jalali';
import { useExceptionFlow } from './useExceptionFlow';
import { useWorkhoursEditor } from './useWorkhoursEditor';

const ONLINE_VISIT_CENTER_ID = '5532';
const FALLBACK_SAMPLE_DURATIONS = [10, 15, 20, 25, 30];

const isOfficeCenter = (center: PanelCenter | null) => !!center && Number(center.type_id) === 1 && String(center.id) !== ONLINE_VISIT_CENTER_ID;
const cleanName = (name: unknown) => String(name ?? '').replace(/\u200c|\u200d|\ufeff/g, '').trim();
const centerTitle = (center: PanelCenter) => (String(center.id) === ONLINE_VISIT_CENTER_ID ? 'ویزیت آنلاین پذیرش۲۴' : cleanName(center.name) || 'مرکز');

/** Centers already in the signed-in user's profile, so the page has them before the centers request answers. */
const centersFromProfile = (profileCenters: any[] | undefined): PanelCenter[] =>
  (profileCenters ?? [])
    .filter(c => c?.id && (String(c.id) === ONLINE_VISIT_CENTER_ID || Number(c.type_id ?? c.center_type) === 1))
    .map(c => ({
      ...c,
      id: c.id,
      name: cleanName(c.name ?? c.title),
      address: typeof c.address === 'string' ? c.address : '',
      type_id: Number(c.type_id ?? c.center_type),
      user_center_id: c.user_center_id,
    }));

/** Day-start unix of every day covered by a special-hours record, for the calendar dots. */
const markedDaysOf = (exceptions: WorkhourDateException[]): Set<number> => {
  const marked = new Set<number>();
  exceptions.forEach(ex => {
    const from = jalaliSlashToTimestamp(ex.from_date);
    const to = jalaliSlashToTimestamp(ex.to_date) ?? from;
    if (from == null || to == null) return;
    const cursor = moment(Math.min(from, to) * 1000).startOf('day');
    const end = moment(Math.max(from, to) * 1000).startOf('day');
    for (let i = 0; i < 400 && cursor.valueOf() <= end.valueOf(); i += 1) {
      marked.add(Math.floor(cursor.valueOf() / 1000));
      cursor.add(1, 'day');
    }
  });
  return marked;
};

const chipClass = 'flex h-11 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-[14px] font-medium transition-colors duration-150';

/** «ساعت کاری» in nelson's flow: center, visit duration, every weekday inline, one save button, special hours in a sheet. */
export const WorkhoursPage = () => {
  const profileCenters = useUserInfoStore(state => state.info?.provider?.centers);
  const storeCenterId = useSelectedCenterStore(state => state.selectedCenterId);
  const centersQuery = useDoctorPanelCenters();
  const centers = useMemo(() => {
    if (centersQuery.data && centersQuery.data.length > 0) return centersQuery.data;
    return centersFromProfile(profileCenters);
  }, [centersQuery.data, profileCenters]);

  const [pickedCenterId, setPickedCenterId] = useState<string | null>(() => readCenterIdFromLocation());
  // like nelson: a deep link (?center_id=) or the doctor home's center is used straight away, a single center too; otherwise the doctor picks first
  const center = useMemo(
    () => centers.find(c => String(c.id) === pickedCenterId) ?? centers.find(c => String(c.id) === storeCenterId) ?? (centers.length === 1 ? centers[0] : null),
    [centers, pickedCenterId, storeCenterId],
  );
  const office = isOfficeCenter(center);
  const centerKey = center ? String(center.id) : '';

  const editor = useWorkhoursEditor(center);
  const sampleQuery = useSampleDurationsQuery();
  const samples = sampleQuery.data?.length ? sampleQuery.data : sampleQuery.isLoading ? [] : FALLBACK_SAMPLE_DURATIONS;
  const servicesQuery = useOfficeServicesQuery(center?.id, center?.user_center_id ?? center?.id, office);
  const officeServices = servicesQuery.data ?? [];
  const hasOfficeService = officeServices.length > 0;
  const serviceNames = useMemo(() => Object.fromEntries(officeServices.map(s => [String(s.service_id), String(s.alias_title ?? '')])), [officeServices]);

  const [durationInfo, setDurationInfo] = useState(false);
  const [customPicked, setCustomPicked] = useState(false);
  const [copyDay, setCopyDay] = useState<number | null>(null);
  const [exceptionDay, setExceptionDay] = useState<number | null>(null);
  const [forcedOn, setForcedOn] = useState<Set<number>>(() => new Set());
  const [forcedOff, setForcedOff] = useState<Set<number>>(() => new Set());
  const [deletingKeys, setDeletingKeys] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setForcedOn(new Set());
    setForcedOff(new Set());
    setCustomPicked(false);
  }, [centerKey]);

  useEffect(() => {
    if (editor.isError) toast.error('بارگذاری ساعت کاری با خطا مواجه شد.');
  }, [editor.isError]);

  const flow = useExceptionFlow({
    centerId: center ? String(center.id) : null,
    userCenterId: center ? String(center.user_center_id ?? center.id) : null,
    officeServices,
    weeklySlots: editor.slots,
    duration: editor.duration,
    onChanged: () => {
      void editor.reload();
    },
  });

  const markedDays = useMemo(() => markedDaysOf(editor.dateExceptions), [editor.dateExceptions]);
  const overlapping = useMemo(() => computeOverlappingSlotIndices(editor.slots), [editor.slots]);
  const exceptionsByDay = useMemo(() => {
    const map = new Map<number, WorkhourDateException[]>();
    [...editor.dateExceptions].sort(compareDateExceptionsForDisplay).forEach(ex => {
      const day = getDateExceptionDisplayDay(ex);
      map.set(day, [...(map.get(day) ?? []), ex]);
    });
    return map;
  }, [editor.dateExceptions]);

  const setForced = (day: number, on: boolean) =>
    setForcedOn(prev => {
      const next = new Set(prev);
      if (on) next.add(day);
      else next.delete(day);
      return next;
    });

  const toggleDay = (day: number, on: boolean) => {
    setForced(day, on);
    setForcedOff(prev => {
      const next = new Set(prev);
      if (on) next.delete(day);
      else next.add(day);
      return next;
    });
    const hasExceptions = (exceptionsByDay.get(day)?.length ?? 0) > 0;
    // Exception-only days expand without inventing a recurring weekly slot.
    if (on && hasExceptions) return;
    editor.setDayActive(day, on);
  };

  const removeSlot = (index: number) => {
    const day = editor.slots[index]?.day;
    if (day != null && editor.slots.filter(s => s.day === day).length === 1) setForced(day, true);
    editor.removeSlot(index);
  };

  const openException = (day: number) => {
    if (!hasOfficeService) {
      toast.error('خدمت مطب برای ثبت ساعت خاص یافت نشد.');
      return;
    }
    flow.reset();
    setExceptionDay(day);
  };

  const deleteException = async (exception: WorkhourDateException) => {
    if (!center) return;
    const key = dateExceptionRowKey(exception);
    setDeletingKeys(prev => new Set(prev).add(key));
    try {
      const payload = buildDeleteDateExceptionPayload(String(center.id), exception);
      if (!payload) {
        toast.error('شناسه ساعت کاری از سرور دریافت نشد. لطفاً صفحه را بارگذاری مجدد کنید.');
        return;
      }
      await deleteWorkhourDateException(payload);
      toast.success(dateExceptionDeleteSuccessMessage(exception));
      await editor.reload();
    } catch {
      toast.error(dateExceptionDeleteErrorMessage(exception));
    } finally {
      setDeletingKeys(prev => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  // like nelson: the suggested duration lights its sample chip, or the custom one when it is not a sample
  const editDurationFromMismatch = () => {
    const suggested = getSuggestedDurationForSlots(editor.slots, editor.duration);
    if (suggested != null) setCustomPicked(!samples.includes(suggested));
    editor.editDurationFromMismatch();
  };

  const pickDuration = (mins: number, custom: boolean) => {
    setCustomPicked(custom);
    editor.setDuration(mins);
  };

  const holidaysLink = center ? `https://providers.paziresh24.com/app/holidays/?${new URLSearchParams({ center_id: String(center.id) }).toString()}` : '';
  const centersLoading = centers.length === 0 && centersQuery.isLoading;
  const customActive = customPicked || (!sampleQuery.isLoading && !samples.includes(editor.duration));
  const customOptions = useMemo(
    () => Array.from(new Set([...CUSTOM_DURATION_OPTIONS, editor.duration])).sort((a, b) => a - b),
    [editor.duration],
  );

  const dialog = editor.dialog;
  const suggestedDuration = dialog?.type === 'mismatch' ? getSuggestedDurationForSlots(editor.slots, editor.duration) : null;
  const longMessage = dialog?.type === 'long' ? dialog.message : '';
  const longQuestionEnd = longMessage.search(/[؟?]/);
  const longQuestion = longQuestionEnd === -1 ? longMessage : longMessage.slice(0, longQuestionEnd + 1);
  const longRest = longQuestionEnd === -1 ? '' : longMessage.slice(longQuestionEnd + 1).trim();

  return (
    <div className="min-h-full flex-1 bg-[#F2F2F2]">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pb-28 pt-3">
        {centersLoading ? (
          <RowsSkeleton rows={2} />
        ) : centers.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3">
            <PanelIcon icon={AlertTriangle} />
            <p className="min-w-0 flex-1 text-[14px] leading-6 text-[#222]">هیچ مرکزی یافت نشد. لطفاً ابتدا مرکز خود را ثبت کنید.</p>
          </div>
        ) : !center ? (
          <PanelCenterChooser instruction="مرکزی که می‌خواهید ساعت کاری آن را مدیریت کنید انتخاب کنید" centers={centers.map(item => ({ id: item.id, name: centerTitle(item), address: item.address }))} onSelect={setPickedCenterId} />
        ) : (
          <PanelCenterSelect
            centers={centers.map(item => ({ id: item.id, name: centerTitle(item), address: item.address }))}
            selectedId={centerKey}
            onSelect={setPickedCenterId}
          />
        )}

        {center && (
          <div className="rounded-2xl bg-white px-4 pb-4 pt-3.5">
            <div className="mb-2 flex items-center gap-1">
              <span className="text-[13px] font-medium text-primary">مدت ویزیت</span>
              <button type="button" aria-label="راهنما" onClick={() => setDurationInfo(true)} className="flex h-11 w-11 -my-3 items-center justify-center rounded-full text-[#8a8a8a] transition-colors duration-150 active:bg-gray-100">
                <Info className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
              </button>
            </div>
            {sampleQuery.isLoading || editor.isLoading ? (
              <div className="flex gap-2" aria-hidden>
                {[0, 1, 2, 3].map(i => (
                  <span key={i} className="h-11 w-20 animate-pulse rounded-full bg-gray-100" />
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {samples.map(mins => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => pickDuration(mins, false)}
                      className={classNames(chipClass, !customActive && editor.duration === mins ? 'bg-primary text-white' : 'bg-gray-100 text-[#222] active:bg-gray-200')}
                    >
                      {toFaNumber(mins)} دقیقه
                    </button>
                  ))}
                </div>
                <DurationWheelField
                  title="مدت ویزیت دلخواه"
                  value={editor.duration}
                  options={customOptions}
                  onChange={mins => pickDuration(mins, true)}
                  active={customActive}
                />
              </div>
            )}
          </div>
        )}

        {center && (
          <>
            <h2 className="px-1 pt-1 text-[13px] font-medium text-primary">ساعت کاری</h2>
            {editor.isLoading ? (
              <RowsSkeleton rows={7} />
            ) : (
              <>
                {editor.isError && <p className="px-1 text-[12.5px] text-red-500" role="alert">بارگذاری ساعت کاری با خطا مواجه شد. صفحه را دوباره باز کنید.</p>}
                {DISPLAY_ORDER.map(day => {
                  const daySlots = editor.slots.map((slot, index) => ({ slot, index })).filter(item => item.slot.day === day);
                  const dayExceptions = exceptionsByDay.get(day) ?? [];
                  return (
                    <DaySection
                      key={day}
                      day={day}
                      slots={daySlots}
                      duration={editor.duration}
                      on={!forcedOff.has(day) && (daySlots.length > 0 || forcedOn.has(day) || dayExceptions.length > 0)}
                      total={countDaySlots(editor.slots, day, editor.duration)}
                      overlapping={overlapping}
                      exceptions={dayExceptions}
                      canManageExceptions={office}
                      exceptionDisabled={!hasOfficeService}
                      deletingKeys={deletingKeys}
                      onToggle={on => toggleDay(day, on)}
                      onUpdateSlot={editor.updateSlot}
                      onRemoveSlot={removeSlot}
                      onAddSlot={() => {
                        setForcedOff(prev => {
                          const next = new Set(prev);
                          next.delete(day);
                          return next;
                        });
                        editor.addSlot(day);
                      }}
                      onCopy={() => setCopyDay(day)}
                      onAddException={() => openException(day)}
                      onDeleteException={exception => void deleteException(exception)}
                    />
                  );
                })}
                <div className="sticky bottom-0 z-10 -mx-4 bg-gradient-to-t from-[#F2F2F2] via-[#F2F2F2] to-[#F2F2F2]/0 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-4">
                  <PanelPrimaryButton
                    loading={editor.saving}
                    onClick={() =>
                      editor.save(() => {
                        // after a save the list is rebuilt from the server, like nelson's reload
                        setForcedOn(new Set());
                        setForcedOff(new Set());
                        setCustomPicked(false);
                      })
                    }
                  >
                    ذخیره تغییرات
                  </PanelPrimaryButton>
                </div>
              </>
            )}
          </>
        )}

        {center && office && (
          <section aria-labelledby="workhour-holidays-title">
            <h2 id="workhour-holidays-title" className="px-1 pt-1 text-[13px] font-medium text-primary">
              مدیریت تعطیلی‌ها
            </h2>
            <p className="px-1 pb-2 pt-1 text-[12px] leading-[18px] text-[#8a8a8a]">
              شما می‌توانید در روزهای تعطیل نوبت‌دهی اینترنتی مطب خود را فعال کنید و به بیماران در روزهای تعطیل در مطب خود خدمت ارائه دهید.
            </p>
            <PanelSection>
              <PanelRow icon={CalendarDays} title="مدیریت تعطیلی‌های مطب" onClick={() => window.open(holidaysLink, '_blank', 'noopener')} chevron />
            </PanelSection>
          </section>
        )}
      </div>

      <CopySheet
        sourceDay={copyDay}
        onClose={() => setCopyDay(null)}
        onApply={days => {
          if (copyDay != null) {
            editor.copyDay(copyDay, days);
            // copying switches the target days on, like nelson
            setForcedOff(prev => {
              const next = new Set(prev);
              days.forEach(d => next.delete(d));
              return next;
            });
          }
          setCopyDay(null);
        }}
      />

      <ExceptionSheet
        day={exceptionDay}
        flow={flow}
        markedDays={markedDays}
        duration={editor.duration}
        hasOfficeService={hasOfficeService}
        serviceNames={serviceNames}
        onClose={done => {
          setExceptionDay(null);
          if (done) toast.success(dateExceptionDatedMessage('addSuccess', done.fromTs, done.toTs));
        }}
      />

      <ConfirmDialog open={durationInfo} title="مدت ویزیت" onDismiss={() => setDurationInfo(false)} actions={[{ label: 'متوجه شدم', tone: 'primary', onClick: () => setDurationInfo(false) }]}>
        <p>مدت زمان ایده‌آل هر ویزیت بیمار را انتخاب کنید. بر اساس این مدت، تعداد نوبت‌های هر بازه و هر روز به‌طور خودکار محاسبه می‌شود.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.type === 'mismatch'}
        title="ساعات کاری نیاز به اصلاح دارند"
        onDismiss={editor.closeDialog}
        inline
        actions={[
          { label: 'ویرایش مدت زمان', sub: suggestedDuration != null ? `(${toFaNumber(suggestedDuration)} دقیقه)` : undefined, onClick: editDurationFromMismatch },
          { label: 'اعمال پیشنهاد', tone: 'primary', loading: editor.saving, onClick: editor.applyMismatchSuggestion },
        ]}
      >
        {dialog?.type === 'mismatch' && (
          <>
            <p>مدت ویزیت شما {toFaNumber(dialog.effectiveDuration)} دقیقه است، اما بعضی از ساعات کاری با این مدت زمان هماهنگ نیستند.</p>
            <div className="mt-2 space-y-2">
              {dialog.invalidSlots.map(item => (
                <div key={item.index} className="rounded-xl bg-gray-100 px-3 py-2 text-[13px] leading-6">
                  <p className="font-semibold text-[#222]">{getDayName(item.day)}</p>
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-[18px] w-[18px] shrink-0 text-[#8a8a8a]" strokeWidth={1.8} aria-hidden />
                    <span>بازه فعلی:</span>
                    <span className="font-medium text-[#222]">
                      {toFaNumber(item.from)} – {toFaNumber(item.to)}
                    </span>
                    <span className="ms-auto text-[12px] text-red-500">ناسازگار</span>
                  </p>
                  <p className="flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden />
                    <span>بازه پیشنهادی:</span>
                    <span className="font-medium">
                      {toFaNumber(item.from)} – {toFaNumber(item.suggestedTo)}
                    </span>
                  </p>
                </div>
              ))}
            </div>
            {addedSlotsCount(dialog.invalidSlots, dialog.effectiveDuration) > 0 && (
              <p className="mt-2 text-[13px] text-emerald-700">با این تغییر، {toFaNumber(addedSlotsCount(dialog.invalidSlots, dialog.effectiveDuration))} نوبت ویزیت دیگر اضافه می‌شود.</p>
            )}
          </>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.type === 'long'}
        title="توجه"
        onDismiss={editor.closeDialog}
        actions={[
          { label: 'ویرایش ساعت کاری', tone: 'primary', onClick: editor.closeDialog },
          { label: 'ساعت کاری صحیح است، ذخیره شود', loading: editor.saving, onClick: () => dialog?.type === 'long' && dialog.onConfirm() },
        ]}
      >
        <p className="font-semibold text-[#222]">{longQuestion}</p>
        {longRest && <p className="mt-1">{longRest}</p>}
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.type === 'conflict'}
        title="توجه"
        onDismiss={editor.closeDialog}
        actions={[
          { label: 'نوبت‌ها حذف شود', tone: 'danger', loading: editor.saving, onClick: editor.deleteConflictingBookings },
          { label: 'بررسی می‌کنم', loading: editor.saving, onClick: editor.saveAfterConflict },
        ]}
      >
        {dialog?.type === 'conflict' && (
          <>
            <p>در بازه زمانی حذف شده، بیماران نوبت دارند!</p>
            <table className="mt-2 w-full overflow-hidden rounded-xl bg-gray-100 text-[13px]">
              <thead>
                <tr className="text-[#767c86]">
                  <th className="px-3 py-2 text-start font-medium">تاریخ</th>
                  <th className="px-3 py-2 text-end font-medium">تعداد نوبت</th>
                </tr>
              </thead>
              <tbody>
                <tr className="text-[#222]">
                  <td className="px-3 pb-2">{dialog.conflict.date}</td>
                  <td className="px-3 pb-2 text-end">{toFaNumber(dialog.conflict['count of book'])}</td>
                </tr>
              </tbody>
            </table>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
};

export default WorkhoursPage;
