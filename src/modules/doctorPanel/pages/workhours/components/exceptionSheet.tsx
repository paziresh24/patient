import Modal from '@/common/components/atom/modal';
import classNames from '@/common/utils/classNames';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useHolidays } from '../../../apis/vacation';
import { PanelPrimaryButton } from '../../../components/ui';
import { PanelCheckbox } from '../../vacation/components/ui';
import { API_DAY_TO_JALALI_INDEX, getDayName, getEndTimeOptions, getStartTimeOptions } from '../helpers';
import { formatFullDate, getTodayStart, toFaNumber } from '../jalali';
import type { ExceptionFlow } from '../useExceptionFlow';
import { JalaliCalendar, buildHolidayTitleByDay } from './calendar';
import { TextAction, TimePill } from './controls';

const dateLabel = (range: { from: number; to: number }) => (range.from === range.to ? formatFullDate(range.from) : `${formatFullDate(range.from)} تا ${formatFullDate(range.to)}`);

const timeOptions = (list: string[]) => list.map(time => ({ value: time, label: toFaNumber(time) }));

const FromToRow = ({ from, to, fromOptions, toOptions, onFrom, onTo }: { from: string; to: string; fromOptions: string[]; toOptions: string[]; onFrom: (v: string) => void; onTo: (v: string) => void }) => (
  <div className="flex items-center gap-2 text-[14px] text-[#767c86]">
    <span>از</span>
    <TimePill label="از ساعت" value={from} options={timeOptions(fromOptions)} onChange={onFrom} />
    <span>تا</span>
    <TimePill label="تا ساعت" value={to} options={timeOptions(toOptions)} onChange={onTo} />
  </div>
);

/** nelson's special-hours modal: date/range + hours + services -> questions -> confirm -> summary, all inside one sheet. */
export const ExceptionSheet = ({
  day,
  flow,
  markedDays,
  duration,
  hasOfficeService,
  serviceNames,
  onClose,
}: {
  day: number | null;
  flow: ExceptionFlow;
  markedDays: ReadonlySet<number>;
  duration: number;
  hasOfficeService: boolean;
  serviceNames: Record<string, string>;
  /** `done` is the finished special-hours selection when the sheet was closed from the success step */
  onClose: (done?: { fromTs: number; toTs: number }) => void;
}) => {
  const { step, range } = flow;
  const holidays = useHolidays().data;
  const holidayTitles = useMemo(() => buildHolidayTitleByDay(holidays ?? []), [holidays]);
  const timeSectionRef = useRef<HTMLDivElement>(null);
  const hasRange = !!range;
  // choosing a date brings the hours section into view
  useEffect(() => {
    if (day == null || step !== 'form' || !hasRange) return;
    const frame = requestAnimationFrame(() => timeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [day, step, hasRange]);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (!flow.conflict) setMoving(false);
  }, [flow.conflict]);

  const close = () => {
    if ((flow.pending && !flow.conflict) || flow.busy) return;
    const done = step === 'success' && flow.summary ? { fromTs: flow.summary.fromTs, toTs: flow.summary.toTs } : undefined;
    flow.reset();
    onClose(done);
  };

  const count = flow.conflict?.booksCount ?? 0;
  let title = 'ساعت کاری برای تاریخ مشخص';
  let body: ReactNode = null;

  if (flow.conflict) {
    title = moving ? (count === 1 ? 'جابجایی نوبت' : 'جابجایی نوبت‌ها') : count === 1 ? 'مدیریت نوبت' : 'مدیریت نوبت‌ها';
    body = moving ? (
      <>
        <p className="mb-2 text-[14px] text-[#767c86]">{count === 1 ? 'زمان جدید برای انتقال نوبت را انتخاب کنید.' : 'زمان جدید برای انتقال نوبت‌ها را انتخاب کنید.'}</p>
        <JalaliCalendar
          value={flow.moveDate != null ? { from: flow.moveDate, to: flow.moveDate } : null}
          minDate={getTodayStart()}
          onSelect={picked => flow.setMoveDate(picked.from)}
        />
        {flow.moveDate != null && (
          <div className="mt-2 flex items-center gap-2 text-[14px] text-[#767c86]">
            <span>ساعت</span>
            <TimePill label="ساعت انتقال" value={flow.moveTime} options={timeOptions(getStartTimeOptions(5))} onChange={flow.setMoveTime} />
          </div>
        )}
        <div className="mt-4 flex flex-col gap-1">
          <PanelPrimaryButton disabled={flow.moveDate == null} loading={flow.busy} onClick={() => flow.moveConflictBooks().catch(() => undefined)}>
            تأیید و جابجایی
          </PanelPrimaryButton>
          <TextAction onClick={() => setMoving(false)}>بازگشت</TextAction>
        </div>
      </>
    ) : (
      <>
        <p className="text-[15px] leading-7 text-[#222]">
          در این بازه زمانی {toFaNumber(count)} نوبت ثبت شده است. برای ثبت تعطیلی، وضعیت {count === 1 ? 'این نوبت را' : 'این نوبت‌ها را'} مشخص کنید.
        </p>
        <p className="mt-1 text-[13px] text-[#767c86]">در نظر داشته باشید که پس از حذف یا جابجایی نوبت برای بیماران پیامک ارسال می‌شود.</p>
        <div className="mt-4 flex flex-col gap-1">
          <PanelPrimaryButton onClick={() => setMoving(true)}>{count === 1 ? 'جابجایی نوبت' : 'جابجایی نوبت‌ها'}</PanelPrimaryButton>
          <TextAction tone="danger" loading={flow.busy} onClick={flow.deleteConflictBooks}>
            {count === 1 ? 'حذف نوبت' : 'حذف نوبت‌ها'}
          </TextAction>
          <TextAction onClick={flow.cancelConflict}>انصراف</TextAction>
        </div>
      </>
    );
  } else if (step === 'form') {
    const holidayTitle = range ? holidayTitles.get(range.from) || undefined : undefined;
    const introHint = flow.rangeStart == null && !range ? 'برای یک روز، همان روز را دو بار انتخاب کنید. برای چند روز، تاریخ شروع و سپس تاریخ پایان را بزنید.' : null;
    const activeHint = flow.rangeStart != null && !range ? `تاریخ شروع: ${formatFullDate(flow.rangeStart)} — حالا تاریخ پایان را انتخاب کنید` : null;
    const selectedSummary = range ? (range.from === range.to ? `تاریخ انتخاب‌شده: ${formatFullDate(range.from)}` : `تاریخ انتخاب‌شده: ${formatFullDate(range.from)} تا ${formatFullDate(range.to)}`) : null;
    const allSelected = flow.allServiceIds.every(id => flow.serviceIds.has(id));
    body = (
      <>
        {day != null && <p className="mb-2 text-[13px] text-[#767c86]">{`روز ${getDayName(day)} — تاریخ را انتخاب کنید و بازه زمانی را مشخص نمایید.`}</p>}
        <JalaliCalendar
          value={range}
          rangeStart={flow.rangeStart}
          allowRange
          minDate={getTodayStart()}
          markedDays={markedDays}
          holidays={holidayTitles}
          highlightWeekdayIndex={day != null ? API_DAY_TO_JALALI_INDEX[day] : undefined}
          onSelect={flow.selectRange}
          onRangeStartChange={flow.setRangeStart}
        />
        {introHint && <p className="mb-3 text-center text-[12.5px] leading-6 text-[#767c86]">{introHint}</p>}
        {activeHint && <p className="mb-3 text-center text-[12.5px] leading-6 text-primary">{activeHint}</p>}
        {selectedSummary && <p className="mb-2 rounded-xl bg-primary/5 px-3 py-2 text-center text-[13px] font-medium leading-6 text-primary">{selectedSummary}</p>}
        {holidayTitle && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-center text-[12.5px] leading-6 text-red-600">{holidayTitle}</p>}
        {range && (
          <div className="mb-3" ref={timeSectionRef}>
            <h3 className="mb-2 text-[13px] font-medium text-primary">بازه زمانی</h3>
            <FromToRow
              from={flow.fromTime}
              to={flow.toTime}
              fromOptions={getStartTimeOptions(duration)}
              toOptions={getEndTimeOptions(flow.fromTime, duration)}
              onFrom={flow.pickFrom}
              onTo={flow.setToTime}
            />
          </div>
        )}
        {range && flow.allServiceIds.length > 1 && (
          <div className="mb-3">
            <h3 className="mb-1 text-[13px] font-medium text-primary">این ساعت کاری برای کدام خدمات فعال شود؟</h3>
            {[{ id: '', name: 'همهٔ خدمات', checked: allSelected, toggle: flow.toggleAllServices }, ...flow.allServiceIds.map(id => ({ id, name: serviceNames[id] || id, checked: flow.serviceIds.has(id), toggle: () => flow.toggleService(id) }))].map(item => (
              <PanelCheckbox key={item.id || 'all'} checked={item.checked} onChange={item.toggle} label={item.name} />
            ))}
          </div>
        )}
        {!hasOfficeService && <p className="mb-2 text-[12.5px] text-red-500">خدمت مطب برای ثبت ساعت خاص یافت نشد.</p>}
        <PanelPrimaryButton disabled={!flow.canContinue || !hasOfficeService} loading={flow.pending} onClick={flow.continueFromForm}>
          ادامه
        </PanelPrimaryButton>
        {flow.pending && <p className="mt-2 text-center text-[12.5px] text-[#767c86]">{flow.patience ? 'در حال ذخیره‌سازی... لطفاً صبوری کنید' : 'در حال ذخیره‌سازی'}</p>}
      </>
    );
  } else if (step === 'questions') {
    const current = flow.questions[flow.questionIndex];
    title = `سؤال ${toFaNumber(flow.questionIndex + 1)} از ${toFaNumber(flow.questions.length)}`;
    body = current ? (
      <>
        <div className="mb-4 flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={flow.questions.length} aria-valuenow={flow.questionIndex + 1}>
          {flow.questions.map((_, index) => (
            <span key={index} className={classNames('h-1 flex-1 rounded-full', index <= flow.questionIndex ? 'bg-primary' : 'bg-[#e3e6ea]')} />
          ))}
        </div>
        <p className="text-[15px] leading-7 text-[#222]">
          در تاریخ {range ? dateLabel(range) : ''}، آیا از {toFaNumber(current.from)} تا {toFaNumber(current.to)} در مطب حضور دارید؟
        </p>
        <p className="my-4 text-center text-[26px] font-bold tracking-wide text-primary" dir="ltr">
          {toFaNumber(current.from)} → {toFaNumber(current.to)}
        </p>
        <div className="flex flex-col gap-2">
          <PanelPrimaryButton disabled={flow.pending || flow.answerLocked} onClick={() => flow.answer('at_office')}>
            در مطب هستم
          </PanelPrimaryButton>
          <TextAction disabled={flow.pending || flow.answerLocked} onClick={() => flow.answer('on_vacation')}>
            در مطب نیستم (مرخصی)
          </TextAction>
        </div>
      </>
    ) : null;
  } else if (step === 'confirm') {
    title = 'تأیید نهایی';
    body = (
      <>
        <p className="mb-3 text-[14px] text-[#767c86]">با تأیید، موارد زیر ثبت می‌شود:</p>
        <h3 className="mb-1 text-[13px] font-medium text-primary">
          {range ? (range.from === range.to ? `ساعات نوبت‌دهی تاریخ ${formatFullDate(range.from)}` : `ساعات نوبت‌دهی از تاریخ ${formatFullDate(range.from)} تا ${formatFullDate(range.to)}`) : 'ساعات نوبت‌دهی'}
        </h3>
        {flow.plan.addRanges.length === 0 ? (
          <p className="text-[13px] text-[#767c86]">هیچ بازهٔ نوبت‌دهی جدیدی ثبت نمی‌شود.</p>
        ) : (
          flow.plan.addRanges.map(item => (
            <p key={`${item.from}-${item.to}`} className="rounded-xl bg-emerald-50 px-3 py-2 text-[14px] text-emerald-700">
              {toFaNumber(item.from)} تا {toFaNumber(item.to)}
            </p>
          ))
        )}
        {flow.plan.vacationRanges.length > 0 && (
          <>
            <h3 className="mb-1 mt-3 text-[13px] font-medium text-primary">مرخصی</h3>
            {flow.plan.vacationRanges.map(item => (
              <p key={`${item.from}-${item.to}`} className="rounded-xl bg-red-50 px-3 py-2 text-[14px] text-red-700">
                مرخصی {toFaNumber(item.from)} تا {toFaNumber(item.to)}
              </p>
            ))}
          </>
        )}
        <div className="mt-4 flex flex-col gap-1">
          <PanelPrimaryButton loading={flow.pending} onClick={flow.confirmSubmit}>
            ثبت نهایی
          </PanelPrimaryButton>
          {flow.pending && <p className="text-center text-[12.5px] text-[#767c86]">{flow.patience ? 'در حال ذخیره‌سازی... لطفاً صبوری کنید' : 'در حال ذخیره‌سازی'}</p>}
          <TextAction disabled={flow.pending} onClick={() => flow.back()}>
            بازگشت
          </TextAction>
        </div>
      </>
    );
  } else {
    const summary = flow.summary;
    title = 'ساعات کاری ثبت شده';
    body = summary ? (
      <>
        <p className="mb-3 text-[14px] leading-7 text-[#767c86]">
          {summary.fromTs === summary.toTs
            ? `برای ${getDayName(summary.apiDay)} تاریخ ${formatFullDate(summary.fromTs)} ساعات کاری مطب بدین صورت ثبت شد`
            : `برای بازهٔ ${formatFullDate(summary.fromTs)} تا ${formatFullDate(summary.toTs)} ساعات کاری مطب بدین صورت ثبت شد`}
        </p>
        {summary.ranges.length === 0 ? (
          <p className="text-[13px] text-[#767c86]">هیچ بازهٔ نوبت‌دهی جدیدی ثبت نمی‌شود.</p>
        ) : (
          summary.ranges.map(item => (
            <p key={`${item.from}-${item.to}`} className="mb-1 rounded-xl bg-emerald-50 px-3 py-2 text-[14px] text-emerald-700">
              {toFaNumber(item.from)} تا {toFaNumber(item.to)}
            </p>
          ))
        )}
        <div className="mt-4"><PanelPrimaryButton onClick={close}>
          متوجه شدم
        </PanelPrimaryButton></div>
      </>
    ) : null;
  }

  return (
    <Modal isOpen={day != null} onClose={close} title={title} name="workhours-exception" bodyClassName="!px-4">
      {body}
    </Modal>
  );
};
