import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { BookConflictResponse, createVacation, deleteBooks, moveBooks } from '../../apis/vacation';
import { DrService, addWorkhourDateExceptions } from '../../apis/workhours';
import {
  DateExceptionAnswer,
  DateExceptionTimeRange,
  areAnswersComplete,
  buildAddDateExceptionPayloads,
  buildDateExceptionPlan,
  buildDeskWorkhourLabelForSelection,
  computeDateExceptionQuestions,
  dateExceptionDatedMessage,
  dateExceptionTimeRangeToUnix,
  getApiDayFromTimestamp,
  isUserRangeIdenticalToWeeklySlot,
  listMatchingApiDayTimestampsInRange,
  sortTimeRanges,
  timestampToSlashDate,
  DateExceptionPlan,
} from './dateExceptions';
import { EditableSlot, getEndTimeOptions, timeToMinutes } from './helpers';
import { formatFullDate, jalaliToTimestamp } from './jalali';
import moment from 'jalali-moment';

export type ExceptionStep = 'form' | 'questions' | 'confirm' | 'success';

type PendingVacation = { from: number; to: number; fromTime: string; toTime: string };
type Conflict = { booksCount: number; vacation: PendingVacation };

export interface ExceptionFlowInput {
  centerId: string | null;
  userCenterId: string | null;
  officeServices: DrService[];
  weeklySlots: EditableSlot[];
  duration: number;
  /** a plan finished: refresh the weekly list */
  onChanged: (selection: { fromTs: number; toTs: number }) => void;
}

const DEFAULT_FROM = '08:00';
const DEFAULT_TO = '12:00';

const isBookConflict = (data: unknown, httpStatus?: number): data is BookConflictResponse => {
  if (!data || typeof data !== 'object') return false;
  const body = data as BookConflictResponse;
  if (body.status === 'BOOK_CONFLICT') return true;
  return httpStatus === 409 && typeof body.data?.books_count === 'number';
};

const messageOf = (error: unknown, fallback: string) => (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

/** The add-special-hours flow of nelson (date/range -> hours -> «are you in the office» questions -> confirm), kept in the page so full screens can share it. */
export const useExceptionFlow = ({ centerId, userCenterId, officeServices, weeklySlots, duration, onChanged }: ExceptionFlowInput) => {
  const [step, setStep] = useState<ExceptionStep>('form');
  const [range, setRange] = useState<{ from: number; to: number } | null>(null);
  const [rangeStart, setRangeStart] = useState<number | null>(null);
  const [fromTime, setFromTime] = useState(DEFAULT_FROM);
  const [toTime, setToTime] = useState(DEFAULT_TO);
  const [serviceIds, setServiceIds] = useState<Set<string>>(() => new Set());
  const [questions, setQuestions] = useState<DateExceptionTimeRange[]>([]);
  const [answers, setAnswers] = useState<DateExceptionAnswer[]>([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [includeUserRange, setIncludeUserRange] = useState(true);
  const [pending, setPending] = useState(false);
  const [summary, setSummary] = useState<{ fromTs: number; toTs: number; apiDay: number; ranges: DateExceptionTimeRange[] } | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [moveDate, setMoveDate] = useState<number | null>(null);
  const [moveTime, setMoveTime] = useState('09:00');
  const [busy, setBusy] = useState(false);
  const resumeRef = useRef<(() => Promise<void>) | null>(null);
  // after a tap on an answer the next question ignores taps for a moment, so a double tap can't answer two questions
  const [answerLocked, setAnswerLocked] = useState(false);
  const unlockTimer = useRef<number | null>(null);
  // a long save says so after 30 seconds
  const [patience, setPatience] = useState(false);

  useEffect(() => {
    setPatience(false);
    if (!pending) return undefined;
    const timer = window.setTimeout(() => setPatience(true), 30_000);
    return () => window.clearTimeout(timer);
  }, [pending]);

  useEffect(
    () => () => {
      if (unlockTimer.current != null) window.clearTimeout(unlockTimer.current);
    },
    [],
  );

  const allServiceIds = useMemo(() => officeServices.map(s => String(s.service_id)).filter(Boolean), [officeServices]);
  // One service: nothing to pick, it's used as is.
  const selectedServiceIds = useMemo(() => (allServiceIds.length === 1 ? allServiceIds : allServiceIds.filter(id => serviceIds.has(id))), [allServiceIds, serviceIds]);

  const reset = useCallback(() => {
    setStep('form');
    setRange(null);
    setRangeStart(null);
    setFromTime(DEFAULT_FROM);
    setToTime(DEFAULT_TO);
    setServiceIds(new Set());
    setQuestions([]);
    setAnswers([]);
    setQuestionIndex(0);
    setIncludeUserRange(true);
    setPending(false);
    setSummary(null);
    setConflict(null);
    setMoveDate(null);
    setMoveTime('09:00');
    resumeRef.current = null;
    setAnswerLocked(false);
    if (unlockTimer.current != null) {
      window.clearTimeout(unlockTimer.current);
      unlockTimer.current = null;
    }
  }, []);

  const selectRange = (next: { from: number; to: number }) => {
    setRange(next);
    setRangeStart(null);
    const options = getEndTimeOptions(fromTime, duration);
    // like nelson: a freshly chosen date starts at the shortest valid range
    if (options.length > 0) setToTime(options[0]);
  };

  const pickFrom = (time: string) => {
    setFromTime(time);
    const options = getEndTimeOptions(time, duration);
    if (options.length > 0 && !(options.includes(toTime) && timeToMinutes(toTime) > timeToMinutes(time))) setToTime(options[0]);
  };

  const toggleService = (id: string) =>
    setServiceIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAllServices = () =>
    setServiceIds(prev => (allServiceIds.length > 0 && allServiceIds.every(id => prev.has(id)) ? new Set() : new Set(allServiceIds)));

  const canContinue = !!range && selectedServiceIds.length > 0 && !pending && step === 'form';

  const plan = useMemo(
    () => buildDateExceptionPlan(fromTime, toTime, questions, answers, includeUserRange),
    [fromTime, toTime, questions, answers, includeUserRange],
  );

  const createVacationFor = async (dateTs: number, vacationRange: DateExceptionTimeRange): Promise<'ok' | 'conflict'> => {
    const unix = dateExceptionTimeRangeToUnix(dateTs, vacationRange.from, vacationRange.to);
    const open = (booksCount: number) => {
      setConflict({ booksCount, vacation: { ...unix, fromTime: vacationRange.from, toTime: vacationRange.to } });
    };
    try {
      const response = await createVacation(centerId as string, unix);
      if (isBookConflict(response)) {
        open(response.data?.books_count ?? 0);
        return 'conflict';
      }
      return 'ok';
    } catch (error: unknown) {
      const axiosError = error as { response?: { status?: number; data?: unknown } };
      const data = axiosError.response?.data;
      if (isBookConflict(data, axiosError.response?.status)) {
        open(data.data?.books_count ?? 0);
        return 'conflict';
      }
      toast.error(messageOf(error, 'ثبت مرخصی برای بازهٔ انتخاب‌شده با خطا مواجه شد.'));
      throw error;
    }
  };

  const executePlan = async (usePlan: DateExceptionPlan = plan) => {
    if (!range || !centerId || selectedServiceIds.length === 0 || pending) return;
    if (questions.length > 0 && !areAnswersComplete(questions, answers)) {
      setStep('questions');
      setQuestionIndex(Math.min(answers.length, Math.max(0, questions.length - 1)));
      return;
    }
    setPending(true);
    let paused = false;
    const { from: fromTs, to: toTs } = range;
    const fromDateSlash = timestampToSlashDate(fromTs);
    const toDateSlash = timestampToSlashDate(toTs);
    const apiDay = getApiDayFromTimestamp(fromTs);
    const deskLabel = buildDeskWorkhourLabelForSelection(apiDay, fromTs, toTs);
    const serviceIdsToSubmit = [...selectedServiceIds];

    const finish = async (addRanges: DateExceptionTimeRange[]) => {
      if (addRanges.length > 0) {
        for (const serviceId of serviceIdsToSubmit) {
          await addWorkhourDateExceptions(
            buildAddDateExceptionPayloads(
              { center_id: centerId, user_center_id: String(userCenterId ?? centerId), service_id: serviceId },
              addRanges,
              apiDay,
              fromDateSlash,
              toDateSlash,
              deskLabel,
            ),
          );
        }
      }
      setSummary({ fromTs, toTs, apiDay, ranges: sortTimeRanges(addRanges) });
      setStep('success');
      onChanged({ fromTs, toTs });
    };

    // مرخصی leftover برای هر وقوع همان روزِ هفته داخل بازه
    const dates = listMatchingApiDayTimestampsInRange(fromTs, toTs, apiDay);
    const jobs = usePlan.vacationRanges.flatMap(vacationRange => dates.map(dateTs => ({ dateTs, vacationRange })));

    const runFrom = async (start: number): Promise<'ok' | 'conflict'> => {
      for (let i = start; i < jobs.length; i += 1) {
        const result = await createVacationFor(jobs[i].dateTs, jobs[i].vacationRange);
        if (result === 'conflict') {
          resumeRef.current = async () => {
            setPending(true);
            let nestedPause = false;
            try {
              if ((await runFrom(i + 1)) === 'conflict') {
                nestedPause = true;
                return;
              }
              await finish(usePlan.addRanges);
            } catch {
              toast.error(dateExceptionDatedMessage('addError', fromTs, toTs));
            } finally {
              if (!nestedPause) setPending(false);
            }
          };
          return 'conflict';
        }
      }
      return 'ok';
    };

    try {
      if ((await runFrom(0)) === 'conflict') {
        paused = true;
        return;
      }
      await finish(usePlan.addRanges);
    } catch {
      toast.error(dateExceptionDatedMessage('addError', fromTs, toTs));
    } finally {
      if (!paused) setPending(false);
    }
  };

  const continueFromForm = async () => {
    if (!canContinue || !range) return;
    const apiDay = getApiDayFromTimestamp(range.from);
    const identical = isUserRangeIdenticalToWeeklySlot(weeklySlots, apiDay, fromTime, toTime);
    const nextQuestions = computeDateExceptionQuestions(weeklySlots, apiDay, fromTime, toTime);
    setIncludeUserRange(!identical);
    if (identical && nextQuestions.length === 0) {
      toast(`برای تاریخ ${formatFullDate(range.from)}، در بازهٔ ${fromTime} تا ${toTime} قبلاً ساعت نوبت‌دهی هفتگی دارید؛ نیازی به ثبت مجدد نیست.`);
      return;
    }
    if (nextQuestions.length === 0) {
      await executePlan(buildDateExceptionPlan(fromTime, toTime, [], [], !identical));
      return;
    }
    setQuestions(nextQuestions);
    setAnswers([]);
    setQuestionIndex(0);
    setAnswerLocked(false);
    setStep('questions');
  };

  const answer = (value: DateExceptionAnswer) => {
    if (answerLocked || pending || !questions[questionIndex] || answers.length < questionIndex) return;
    setAnswerLocked(true);
    const next = [...answers.slice(0, questionIndex), value];
    setAnswers(next);
    if (next.length < questions.length) {
      setQuestionIndex(next.length);
      if (unlockTimer.current != null) window.clearTimeout(unlockTimer.current);
      unlockTimer.current = window.setTimeout(() => {
        setAnswerLocked(false);
        unlockTimer.current = null;
      }, 400);
      return;
    }
    setAnswerLocked(false);
    if (areAnswersComplete(questions, next)) setStep('confirm');
  };

  /** One step back inside the flow; false when already at the first step (the screen should close). */
  const back = (): boolean => {
    if (pending) return true;
    if (step === 'confirm') {
      setStep('questions');
      setQuestionIndex(Math.max(0, questions.length - 1));
      return true;
    }
    if (step === 'questions') {
      if (questionIndex > 0) setQuestionIndex(questionIndex - 1);
      else setStep('form');
      return true;
    }
    return false;
  };

  const confirmSubmit = () => executePlan(plan);

  const resumeAfterConflict = async () => {
    setConflict(null);
    const resume = resumeRef.current;
    resumeRef.current = null;
    if (resume) await resume();
    else setPending(false);
  };

  const moveConflictBooks = async () => {
    if (!conflict || !centerId || moveDate == null) return;
    const [hour, minute] = moveTime.split(':').map(Number);
    const date = moment(moveDate * 1000).locale('en');
    const targetFrom = jalaliToTimestamp(date.jYear(), date.jMonth() + 1, date.jDate(), hour, minute);
    setBusy(true);
    try {
      await moveBooks(centerId, { book_from: conflict.vacation.from, book_to: conflict.vacation.to, target_from: targetFrom, confirmed: true });
      toast.success('نوبت‌ها با موفقیت جابجا شدند');
      await createVacation(centerId, { from: conflict.vacation.from, to: conflict.vacation.to });
      await resumeAfterConflict();
    } catch (error) {
      toast.error(messageOf(error, 'خطا در جابجایی نوبت‌ها'));
      throw error;
    } finally {
      setBusy(false);
    }
  };

  const deleteConflictBooks = async () => {
    if (!conflict || !centerId) return;
    setBusy(true);
    try {
      await deleteBooks(centerId, { from: conflict.vacation.from, to: conflict.vacation.to });
      toast.success('نوبت‌ها با موفقیت حذف شدند');
      await createVacation(centerId, { from: conflict.vacation.from, to: conflict.vacation.to });
      await resumeAfterConflict();
    } catch (error) {
      toast.error(messageOf(error, 'خطا در حذف نوبت‌ها'));
    } finally {
      setBusy(false);
    }
  };

  const cancelConflict = () => {
    setConflict(null);
    resumeRef.current = null;
    setPending(false);
  };

  return {
    step,
    range,
    rangeStart,
    setRangeStart,
    fromTime,
    toTime,
    setToTime,
    serviceIds,
    allServiceIds,
    selectedServiceIds,
    questions,
    answers,
    questionIndex,
    plan,
    pending,
    patience,
    answerLocked,
    summary,
    conflict,
    moveDate,
    setMoveDate,
    moveTime,
    setMoveTime,
    busy,
    canContinue,
    reset,
    selectRange,
    pickFrom,
    toggleService,
    toggleAllServices,
    continueFromForm,
    answer,
    back,
    confirmSubmit,
    moveConflictBooks,
    deleteConflictBooks,
    cancelConflict,
  };
};

export type ExceptionFlow = ReturnType<typeof useExceptionFlow>;
