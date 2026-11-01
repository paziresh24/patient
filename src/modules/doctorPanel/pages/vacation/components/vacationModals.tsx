import TimeWheelSheet from '@/common/components/settings/timeWheelSheet';
import classNames from '@/common/utils/classNames';
import { DsDrawer } from '@/modules/doctorHome/components/DsDrawer';
import moment from 'jalali-moment';
import { Clock, Info } from 'lucide-react';
import { PanelPrimaryButton, PanelTextButton } from '../../../components/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BookConflictResponse, PanelHoliday, Vacation } from '../../../apis/vacation';
import {
  buildHolidayTitleByDay,
  formatFullDate,
  getIranMobileValidation,
  getTodayStart,
  jalaliToTimestamp,
  normalizeIranMobileInput,
  timeToMinutes,
  toFaNumber,
} from '../utils';
import { JalaliCalendar } from './jalaliCalendar';
import { CancelButton, PanelCheckbox, SheetBody } from './ui';

export interface VacationFormPayload {
  from: number;
  to: number;
  fullDay?: boolean;
  fromTime?: string;
  toTime?: string;
}

const pickTime = (ts: number, hour: number, minute: number) => {
  const date = moment(ts * 1000);
  return jalaliToTimestamp(date.jYear(), date.jMonth() + 1, date.jDate(), hour, minute);
};

/** Wheel-sheet time field (nelson's «از ساعت» / «تا ساعت»): label above, trigger below; two sit side by side. */
const TimeField = ({ label, value, onChange, required }: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-w-0 flex-1">
      <p className="pb-2 text-[14px] font-medium text-[#222]">
        {label}
        {required && <span className="ms-1 text-red-500">*</span>}
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gray-100 px-3 text-[15px] font-medium tabular-nums text-[#222] transition-colors duration-150 active:bg-gray-200"
      >
        <Clock size={16} strokeWidth={1.8} className="text-[#8a8a8a]" aria-hidden />
        <span className={classNames(!value && 'text-[#a0a0a0]')}>{value ? toFaNumber(value) : 'انتخاب'}</span>
      </button>
      <TimeWheelSheet open={open} title={label} value={value || '00:00'} onChange={onChange} onClose={() => setOpen(false)} />
    </div>
  );
};

/** Add / edit a vacation: calendar, then (once a day is picked) full-day checkbox or from/to times. */
export const VacationFormSheet = ({
  open,
  editingVacation,
  holidays,
  onClose,
  onSave,
}: {
  open: boolean;
  editingVacation: Vacation | null;
  holidays: PanelHoliday[];
  onClose: () => void;
  onSave: (payload: VacationFormPayload) => Promise<void>;
}) => (
  <DsDrawer open={open} onOpenChange={next => !next && onClose()} title={editingVacation ? 'ویرایش تعطیلی' : 'ثبت تعطیلی جدید'} level={1}>
    {open && <VacationFormBody editingVacation={editingVacation} holidays={holidays} onClose={onClose} onSave={onSave} />}
  </DsDrawer>
);

const VacationFormBody = ({
  editingVacation,
  holidays,
  onClose,
  onSave,
}: {
  editingVacation: Vacation | null;
  holidays: PanelHoliday[];
  onClose: () => void;
  onSave: (payload: VacationFormPayload) => Promise<void>;
}) => {
  const initial = useMemo(() => {
    if (!editingVacation) return null;
    const fromHour = moment(editingVacation.from * 1000).locale('en').format('HH:mm');
    const toHour = moment(editingVacation.to * 1000).locale('en').format('HH:mm');
    const sameDay = moment(editingVacation.from * 1000).isSame(moment(editingVacation.to * 1000), 'day');
    return { fromHour, toHour, fullDay: fromHour === '00:00' && toHour === '23:59', range: sameDay ? null : { from: editingVacation.from, to: editingVacation.to } };
  }, [editingVacation]);

  const [selectedDate, setSelectedDate] = useState<number | null>(editingVacation && !initial?.range ? editingVacation.from : null);
  const [selectedDateRange, setSelectedDateRange] = useState<{ from: number; to: number } | null>(initial?.range ?? null);
  const [pendingRangeStart, setPendingRangeStart] = useState<number | null>(null);
  const [fromHour, setFromHour] = useState(initial?.fromHour ?? '');
  const [toHour, setToHour] = useState(initial?.toHour ?? '');
  const [fullDay, setFullDay] = useState(initial?.fullDay ?? false);
  const [isSaving, setIsSaving] = useState(false);
  const timeSectionRef = useRef<HTMLDivElement>(null);

  const holidayTitleByDay = useMemo(() => buildHolidayTitleByDay(holidays), [holidays]);
  const todayStart = useMemo(() => getTodayStart(), []);
  const hasDate = !!selectedDate || !!selectedDateRange;
  const firstDay = selectedDateRange?.from ?? selectedDate;
  const holidayTitle = firstDay ? holidayTitleByDay.get(Math.floor(moment(firstDay * 1000).startOf('day').valueOf() / 1000)) || undefined : undefined;

  // Bring the time section into view once a day is picked.
  useEffect(() => {
    if (hasDate) requestAnimationFrame(() => timeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }, [hasDate]);

  const handleFullDayChange = (checked: boolean) => {
    setFullDay(checked);
    if (checked && hasDate) {
      setFromHour('00:00');
      setToHour('23:59');
    }
  };

  const timeInvalid = !!fromHour && !!toHour && timeToMinutes(toHour) <= timeToMinutes(fromHour);
  const valid = hasDate && (fullDay || (!!fromHour && !!toHour && !timeInvalid));

  const handleSave = async () => {
    const start = selectedDateRange?.from ?? selectedDate;
    const end = selectedDateRange?.to ?? selectedDate;
    if (!valid || !start || !end) return;
    setIsSaving(true);
    try {
      const [fromH, fromM] = fromHour.split(':').map(Number);
      const [toH, toM] = toHour.split(':').map(Number);
      await onSave({
        from: fullDay ? pickTime(start, 0, 0) : pickTime(start, fromH, fromM),
        to: fullDay ? pickTime(end, 23, 59) : pickTime(end, toH, toM),
        fullDay,
        fromTime: fromHour,
        toTime: toHour,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const summary = selectedDateRange
    ? `تاریخ انتخاب شده: ${formatFullDate(selectedDateRange.from)} تا ${formatFullDate(selectedDateRange.to)}`
    : selectedDate
      ? `تاریخ انتخاب شده: ${formatFullDate(selectedDate)}`
      : null;
  const introHint = !pendingRangeStart && !selectedDateRange && !selectedDate ? 'برای تعطیلی یک روز، همان روز را دو بار انتخاب کنید. برای چند روز، تاریخ شروع و سپس تاریخ پایان را بزنید.' : null;
  const activeHint = pendingRangeStart && !selectedDateRange ? `تاریخ شروع: ${formatFullDate(pendingRangeStart)} — حالا تاریخ پایان را انتخاب کنید` : null;

  return (
    <SheetBody
      title={editingVacation ? 'ویرایش تعطیلی' : 'ثبت تعطیلی جدید'}
      footer={
        <>
          <PanelPrimaryButton onClick={handleSave} disabled={!valid} loading={isSaving}>
            {editingVacation ? 'ذخیره تغییرات' : 'ثبت تعطیلی'}
          </PanelPrimaryButton>
          <CancelButton onClick={onClose} busy={isSaving} />
        </>
      }
    >
      {introHint && <p className="px-1 pb-2 text-[13px] leading-5 text-[#767c86]">{introHint}</p>}
      {activeHint && <p className="px-1 pb-2 text-[13px] font-medium leading-5 text-primary">{activeHint}</p>}
      <div>
        <JalaliCalendar
          selectedDate={selectedDate}
          selectedDateRange={selectedDateRange}
          onDateSelect={ts => {
            setSelectedDate(ts);
            setSelectedDateRange(null);
            if (fullDay) {
              setFromHour('00:00');
              setToHour('23:59');
            }
          }}
          showTodayButton
          extra={
            <>
              {summary && <p className="px-1 pt-3 text-[14px] font-medium leading-6 text-[#222]">{summary}</p>}
              {holidayTitle && (
                <p title={holidayTitle} className="mx-1 mt-2 rounded-xl bg-red-50 px-3 py-2 text-[13px] leading-5 text-red-600">
                  {holidayTitle}
                </p>
              )}
            </>
          }
          onDateRangeSelect={range => {
            setSelectedDateRange(range);
            setSelectedDate(null);
            if (fullDay) {
              setFromHour('00:00');
              setToHour('23:59');
            }
          }}
          onRangeStartChange={setPendingRangeStart}
          holidayTitleByDay={holidayTitleByDay}
          minDate={todayStart}
          allowRangeSelection
        />
      </div>

      {hasDate && (
        <div ref={timeSectionRef} className="mt-3 flex flex-col divide-y divide-black/[0.06] border-t border-black/[0.06]">
          <PanelCheckbox checked={fullDay} onChange={handleFullDayChange} label="ثبت تعطیلی برای تمام روز" />
          {!fullDay && (
            <div className="flex flex-wrap gap-3 py-3">
              <TimeField label="از ساعت" value={fromHour} onChange={setFromHour} required />
              <TimeField label="تا ساعت" value={toHour} onChange={setToHour} required />
              {timeInvalid && <p className="w-full text-[13px] text-red-500">ساعت پایان باید از ساعت شروع بیشتر باشد</p>}
            </div>
          )}
        </div>
      )}
    </SheetBody>
  );
};

/** Small centered confirm box. */
export const DeleteConfirmDialog = ({
  vacationDate,
  isDeleting,
  onConfirm,
  onClose,
}: {
  vacationDate: number;
  isDeleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) => {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[2147483000] flex items-center justify-center px-8" role="presentation">
      <button type="button" aria-label="بستن" disabled={isDeleting} onClick={onClose} className="absolute inset-0 animate-[wheelFade_150ms_ease-out] bg-black/40" />
      <div role="alertdialog" aria-label="حذف تعطیلی" dir="rtl" className="relative w-full max-w-[320px] rounded-2xl bg-white p-5 shadow-[0_8px_32px_rgba(0,0,0,0.2)]">
        <h2 className="text-[17px] font-semibold text-[#222]">حذف تعطیلی</h2>
        <p className="pt-2 text-[14px] leading-7 text-[#555]">
          آیا از حذف تعطیلی خود در تاریخ <span className="font-semibold text-[#222]">{formatFullDate(vacationDate)}</span> اطمینان دارید؟
        </p>
        <p className="pb-4 text-[13px] text-[#767c86]">این عمل قابل بازگشت نیست.</p>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-red-500 text-[15px] font-medium text-white active:opacity-85 disabled:opacity-50"
          >
            {isDeleting ? 'در حال حذف...' : 'حذف تعطیلی'}
          </button>
          <CancelButton onClick={onClose} busy={isDeleting} />
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** Booked appointments overlap the vacation: choose move / delete; «move» continues in the same sheet. */
export const ConflictSheet = ({
  conflict,
  holidays,
  isDeleting,
  onMove,
  onDelete,
  onClose,
}: {
  conflict: BookConflictResponse | null;
  holidays: PanelHoliday[];
  isDeleting: boolean;
  onMove: (targetFrom: number) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) => (
  <DsDrawer open={!!conflict} onOpenChange={next => !next && !isDeleting && onClose()} title="مدیریت نوبت‌ها" level={1}>
    {conflict && <ConflictBody conflict={conflict} holidays={holidays} isDeleting={isDeleting} onMove={onMove} onDelete={onDelete} onClose={onClose} />}
  </DsDrawer>
);

const ConflictBody = ({
  conflict,
  holidays,
  isDeleting,
  onMove,
  onDelete,
  onClose,
}: {
  conflict: BookConflictResponse;
  holidays: PanelHoliday[];
  isDeleting: boolean;
  onMove: (targetFrom: number) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) => {
  const [moving, setMoving] = useState(false);
  const [selectedDate, setSelectedDate] = useState<number | null>(null);
  const [selectedTime, setSelectedTime] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const holidayTitleByDay = useMemo(() => buildHolidayTitleByDay(holidays), [holidays]);
  const todayStart = useMemo(() => getTodayStart(), []);

  const count = conflict.data.books_count;
  const single = count === 1;

  const confirmMove = async () => {
    if (!selectedDate || !selectedTime) return;
    setIsProcessing(true);
    try {
      const [hour, minute] = selectedTime.split(':').map(Number);
      await onMove(pickTime(selectedDate, hour, minute));
    } finally {
      setIsProcessing(false);
    }
  };

  if (!moving) {
    return (
      <SheetBody
        title={single ? 'مدیریت نوبت' : 'مدیریت نوبت‌ها'}
        footer={
          <>
            <PanelPrimaryButton onClick={() => setMoving(true)} disabled={isDeleting}>
              {single ? 'جابجایی نوبت' : 'جابجایی نوبت‌ها'}
            </PanelPrimaryButton>
            <div className={classNames('flex flex-col', isDeleting && 'pointer-events-none opacity-50')}>
              <PanelTextButton tone="danger" onClick={isDeleting ? undefined : onDelete}>
                {isDeleting ? 'در حال حذف...' : single ? 'حذف نوبت' : 'حذف نوبت‌ها'}
              </PanelTextButton>
            </div>
            <CancelButton onClick={onClose} busy={isDeleting} />
          </>
        }
      >
        <p className="text-[14px] leading-7 text-[#222]">
          در این بازه زمانی {toFaNumber(count)} نوبت ثبت شده است. برای ثبت تعطیلی، وضعیت {single ? 'این نوبت را' : 'این نوبت‌ها را'} مشخص کنید.
        </p>
        <p className="flex items-start gap-2 pt-3 text-[12.5px] leading-6 text-[#767c86]">
          <Info size={16} strokeWidth={1.8} className="mt-1 shrink-0 text-primary" aria-hidden />
          <span>در نظر داشته باشید که پس از حذف یا جابجایی نوبت برای بیماران پیامک ارسال می‌شود.</span>
        </p>
      </SheetBody>
    );
  }

  return (
    <SheetBody
      title={single ? 'جابجایی نوبت' : 'جابجایی نوبت‌ها'}
      footer={
        <>
          <PanelPrimaryButton onClick={confirmMove} disabled={!selectedDate || !selectedTime} loading={isProcessing}>
            تأیید
          </PanelPrimaryButton>
          <CancelButton
            onClick={() => {
              setMoving(false);
              setSelectedDate(null);
              setSelectedTime('');
            }}
            busy={isProcessing}
          />
        </>
      }
    >
      <p className="pb-2 text-[14px] text-[#222]">{single ? 'زمان جدید برای انتقال نوبت را انتخاب کنید.' : 'زمان جدید برای انتقال نوبت‌ها را انتخاب کنید.'}</p>
      <p className="px-1 pb-1 text-[12.5px] text-[#767c86]">تاریخ انتقال</p>
      <div>
        <JalaliCalendar selectedDate={selectedDate} onDateSelect={setSelectedDate} holidayTitleByDay={holidayTitleByDay} minDate={todayStart} />
      </div>
      {selectedDate && (
        <div className="mt-3">
          <TimeField label="ساعت" value={selectedTime} onChange={setSelectedTime} />
        </div>
      )}
    </SheetBody>
  );
};

/** Center without vacation access: we tell its manager (by phone number) instead. */
export const NotifySheet = ({
  open,
  centerName,
  onNotify,
  onClose,
}: {
  open: boolean;
  centerName: string;
  onNotify: (phoneNumber: string) => Promise<void>;
  onClose: () => void;
}) => (
  <DsDrawer open={open} onOpenChange={next => !next && onClose()} title="اطلاع‌رسانی مرخصی" level={1}>
    {open && <NotifyBody centerName={centerName} onNotify={onNotify} onClose={onClose} />}
  </DsDrawer>
);

const PHONE_INVALID = 'شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.';

const NotifyBody = ({ centerName, onNotify, onClose }: { centerName: string; onNotify: (phoneNumber: string) => Promise<void>; onClose: () => void }) => {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const validation = getIranMobileValidation(phone);

  const submit = async () => {
    if (validation === 'empty') return setError('شماره موبایل مسئول مرکز را وارد کنید.');
    if (validation === 'invalid') return setError(PHONE_INVALID);
    setError(null);
    setIsSubmitting(true);
    try {
      await onNotify(normalizeIranMobileInput(phone));
    } catch {
      // the page already toasted; keep the sheet open
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SheetBody
      title="اطلاع‌رسانی مرخصی"
      footer={
        <>
          <PanelPrimaryButton onClick={submit} disabled={validation !== 'valid'} loading={isSubmitting}>
            ارسال اطلاع‌رسانی
          </PanelPrimaryButton>
          <CancelButton onClick={onClose} busy={isSubmitting} />
        </>
      }
    >
      <p className="text-[14px] leading-7 text-[#222]">شما دسترسی به اعمال مرخصی در مرکز {centerName} ندارید.</p>
      <p className="pb-3 text-[14px] leading-7 text-[#222]">ما مرخصی شما را به این مرکز اطلاع می‌دهیم. لطفاً شماره موبایل مسئول مرکز را وارد کنید.</p>
      <p className="px-1 pb-1 text-[12.5px] text-[#767c86]">شماره موبایل مسئول مرکز</p>
      <input
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        dir="ltr"
        maxLength={11}
        placeholder="09123456789"
        value={phone}
        disabled={isSubmitting}
        aria-label="شماره موبایل مسئول مرکز"
        aria-invalid={Boolean(error)}
        onChange={event => {
          setPhone(normalizeIranMobileInput(event.target.value));
          setError(null);
        }}
        onBlur={() => {
          if (phone && validation === 'invalid') setError(PHONE_INVALID);
        }}
        className={classNames(
          'h-11 w-full rounded-xl bg-gray-100 px-3 text-start text-[15px] text-[#222] outline-none placeholder:text-[#a3a3a3] focus:ring-2 disabled:opacity-50',
          error ? 'ring-2 ring-red-500/30' : 'focus:ring-primary/30',
        )}
      />
      {error && <p className="px-1 pt-1 text-[12.5px] text-red-500">{error}</p>}
    </SheetBody>
  );
};
