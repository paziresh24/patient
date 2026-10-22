import classNames from '@/common/utils/classNames';
import { useGetReview } from '@/common/apis/services/reviews/getReviews';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { notificationsApiConfigured, recordSurfaceActivity } from '@/common/apis/services/notifications/inbox';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import moment from 'jalali-moment';
import { X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import { submitVacation, useDoctorVacations, type SubmitVacationResult } from '../apis/vacations';
import { useDoctorWorkhourSchedules } from '../apis/workhours';
import { DsButton, DsCard, DsSectionHeader, ds } from '../designSystem';
import { useSheetDrawerProps } from '../hooks/doctorHomeSheetLayout';
import { useDoctorHomeContext } from '../hooks/useDoctorHomeContext';
import { useSheetRoute } from '../hooks/useSheetRoute';
import { useSelectedCenterStore } from '../store/selectedCenter';
import { useSelectedDateStore } from '../store/selectedDate';
import { sendDoctorHomeEvent } from '../utils/analytics';
import { getDoctorCenterOptions, getVacationCenterTargets } from '../utils/centers';
import { doctorHomeListQueryDefaults } from '../utils/doctorHomeQuery';
import { dsFocusRing } from '../utils/a11y';
import {
  LONG_ABSENCE_DAYS,
  PERSIAN_DIGITS,
  complaintCategoryLabel,
  daysSince,
  detectAbroadTimezone,
  formatScheduleRanges,
  isDayOutsideWorkhours,
  isMinuteInSchedules,
  schedulesOnDate,
  summarizeComplaintReviews,
  timezoneCity,
} from '../utils/quickSuggestions';
import { extractFeedbackList } from '../utils/reviewWeekDelta';
import { DsDrawer } from './DsDrawer';
import { ClockIcon, ReviewsIcon, VacationIcon } from './icons';

const ACTIVITY_SURFACE = 'doctor-home';
const DISMISS_KEY = 'p24-doctor-home-quick-dismissed';
/** پیشنهادهای مربوط به یک روز فقط همان روز پنهان می‌مانند؛ بقیه یک هفته. */
const DISMISS_WEEK_MS = 7 * 86_400_000;

type SuggestionId = 'day-off' | 'now-outside' | 'abroad' | 'long-absence' | 'complaints';

interface Suggestion {
  id: SuggestionId;
  /** کلید پنهان‌سازی: برای پیشنهادهای روزانه تاریخ هم در آن است */
  dismissKey: string;
  tone: 'info' | 'warn';
  icon: ReactNode;
  title: string;
  body: string;
  reason: string;
  actions: { label: string; onClick: () => void; variant?: 'primary' | 'secondary' }[];
}

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const useDismissed = () => {
  const [dismissed, setDismissed] = useState<Record<string, number>>({});
  useEffect(() => setDismissed(readJson(DISMISS_KEY, {})), []);
  const dismiss = (key: string) => {
    const next = { ...dismissed, [key]: Date.now() };
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      // private mode
    }
  };
  const isDismissed = (key: string) => {
    const at = dismissed[key];
    return at != null && Date.now() - at < DISMISS_WEEK_MS;
  };
  return { dismiss, isDismissed };
};

/**
 * فاصله از بازدید قبلی هوم پزشک — سمت سرور (سرویس اعلان‌ها)، از هر دستگاهی.
 * بازدیدهای کمتر از ۶ ساعت فاصله یک جلسه‌اند، پس رفرش پیشنهاد را پنهان نمی‌کند.
 * خطا یا نبودِ سابقه = نمی‌دانیم = پیشنهادی نمی‌دهیم (حدس روی یک دستگاه ممنوع).
 */
const useDaysSinceLastVisit = (userId: string | undefined) => {
  const activity = useQuery(['doctorHomeActivity', userId], () => recordSurfaceActivity(ACTIVITY_SURFACE), {
    enabled: !!userId && notificationsApiConfigured(),
    staleTime: Infinity,
    cacheTime: Infinity,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  return daysSince(activity.data?.previous_seen_at);
};

const formatDayLabel = (isoDate: string) => {
  const day = moment(isoDate, 'YYYY-MM-DD');
  if (day.isSame(moment(), 'day')) return 'امروز';
  if (day.isSame(moment().add(1, 'day'), 'day')) return 'فردا';
  return day.clone().locale('fa').format('dddd jD jMMMM');
};

const QuickChip = ({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className={classNames(
      'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2',
      ds.type.label,
      'text-slate-700',
      ds.motion.surface,
      ds.motion.press,
      dsFocusRing,
    )}
  >
    {icon}
    {label}
  </button>
);

const SuggestionCard = ({ suggestion, onDismiss }: { suggestion: Suggestion; onDismiss: () => void }) => (
  <div
    className={classNames(
      'relative rounded-xl border px-3 py-3',
      suggestion.tone === 'warn' ? 'border-amber-200 bg-amber-50/70' : 'border-slate-200 bg-slate-50/70',
    )}
    data-suggestion={suggestion.id}
  >
    <button
      type="button"
      aria-label="بستن پیشنهاد"
      onClick={onDismiss}
      className={classNames('absolute left-2 top-2 rounded-full p-1 text-slate-400 hover:bg-slate-200/60', dsFocusRing)}
    >
      <X size={14} />
    </button>
    <div className="flex items-start gap-2.5 pl-6">
      <span className={classNames('mt-0.5 shrink-0', suggestion.tone === 'warn' ? 'text-amber-600' : 'text-primary')}>
        {suggestion.icon}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className={ds.type.cardTitleSemibold}>{suggestion.title}</p>
        <p className="text-xs leading-5 text-slate-600">{suggestion.body}</p>
        <p className={classNames(ds.type.captionMuted, 'leading-5')}>چرا این را می‌بینید؟ {suggestion.reason}</p>
      </div>
    </div>
    <div className="mt-2.5 flex flex-wrap gap-2 pr-7">
      {suggestion.actions.map(action => (
        <DsButton
          key={action.label}
          variant={action.variant ?? 'primary'}
          className="!h-8 !min-h-0 !px-3 !text-xs"
          onClick={action.onClick}
        >
          {action.label}
        </DsButton>
      ))}
    </div>
  </div>
);

export const FeedQuickActionsSection = () => {
  const user = useUserInfoStore(state => state.info);
  const userId = user?.id ? String(user.id) : undefined;
  const { isDoctor, slug } = useDoctorHomeContext(user);
  const queryClient = useQueryClient();
  const selectedDate = useSelectedDateStore(s => s.selectedDate);
  const selectedCenterId = useSelectedCenterStore(s => s.selectedCenterId);

  const workhoursSheet = useSheetRoute('workhours');
  const vacationSheet = useSheetRoute('vacation');
  const quickVacationSheet = useSheetRoute('quick-vacation');
  const quickVacationDrawerProps = useSheetDrawerProps(quickVacationSheet);

  const centers = useMemo(
    () =>
      getDoctorCenterOptions(user).filter((option): option is { id: string; name: string } => !!option.id),
    [user],
  );
  const scopedCenterIds = useMemo(
    () => (selectedCenterId ? [selectedCenterId] : centers.map(center => center.id)),
    [centers, selectedCenterId],
  );

  const vacationTargets = useMemo(() => getVacationCenterTargets(user ?? undefined), [user]);
  const { fullDaySet } = useDoctorVacations(vacationTargets, selectedDate, selectedCenterId);
  const schedules = useDoctorWorkhourSchedules(isDoctor ? slug : undefined, scopedCenterIds);

  // همان کلید کوئری فید نظرات — درخواست تازه نمی‌زند
  const reviews = useGetReview(
    {
      slug,
      sort: 'created_at',
      offset: 0,
      limit: 100,
      ...(selectedCenterId ? { center_id: selectedCenterId } : {}),
    },
    { enabled: isDoctor && !!slug, ...doctorHomeListQueryDefaults },
  );

  const daysAway = useDaysSinceLastVisit(isDoctor ? userId : undefined);
  const [abroadZone, setAbroadZone] = useState<string | null>(null);
  useEffect(() => {
    let zone: string | undefined;
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      zone = undefined;
    }
    setAbroadZone(detectAbroadTimezone(zone, new Date().getTimezoneOffset()));
  }, []);

  const { dismiss, isDismissed } = useDismissed();

  const today = moment().format('YYYY-MM-DD');
  const isToday = selectedDate === today;
  const isPast = selectedDate < today;
  const dayLabel = formatDayLabel(selectedDate);
  const hasVacationOnSelected = fullDaySet.has(selectedDate);
  const hasVacationToday = useDoctorVacations(vacationTargets, today, selectedCenterId).fullDaySet.has(today);

  const openWorkhours = (source: SuggestionId | 'chip') => {
    sendDoctorHomeEvent(userId, 'quick_action', { action: 'workhours', source, selected_date: selectedDate });
    workhoursSheet.openSheet();
  };
  const openVacationPanel = (source: SuggestionId | 'chip') => {
    sendDoctorHomeEvent(userId, 'quick_action', { action: 'vacation_panel', source, selected_date: selectedDate });
    vacationSheet.openSheet();
  };
  const openQuickVacation = (source: SuggestionId | 'chip') => {
    sendDoctorHomeEvent(userId, 'quick_action', { action: 'quick_vacation', source, selected_date: selectedDate });
    quickVacationSheet.openSheet();
  };

  const suggestions = useMemo<Suggestion[]>(() => {
    if (!isDoctor) return [];
    const list: Suggestion[] = [];
    const byCenter = schedules.data;
    const centerName = selectedCenterId ? centers.find(c => c.id === selectedCenterId)?.name : undefined;
    const where = centerName ? `در «${centerName}»` : 'در هیچ‌کدام از مراکزتان';

    // ۱) روز انتخابی در ساعت کاری نیست
    if (byCenter && !isPast && !hasVacationOnSelected && isDayOutsideWorkhours(byCenter, selectedDate)) {
      const weekday = moment(selectedDate, 'YYYY-MM-DD').locale('fa').format('dddd');
      list.push({
        id: 'day-off',
        dismissKey: `day-off:${selectedDate}:${selectedCenterId ?? 'all'}`,
        tone: 'info',
        icon: <ClockIcon size="sm" />,
        title: `${dayLabel} جزو ساعت کاری شما نیست`,
        body: `طبق ساعت کاری ثبت‌شده، ${where} روزهای ${weekday} نوبت‌دهی ندارید؛ پس بیماران برای ${dayLabel} نمی‌توانند نوبت بگیرند. اگر این روز بیمار می‌پذیرید، آن را به ساعت کاری اضافه کنید.`,
        reason: `ساعت کاری ${weekday}‌های شما خالی است.`,
        actions: [{ label: 'افزودن به ساعت کاری', onClick: () => openWorkhours('day-off') }],
      });
    }

    // ۲) همین الان بیرون از ساعت کاری امروز است (فقط روز جاری و ساعت معقول)
    if (byCenter && isToday && !hasVacationToday) {
      const todaySchedules = Object.values(byCenter).flatMap(items => schedulesOnDate(items, today));
      const now = moment();
      const minute = now.hours() * 60 + now.minutes();
      if (todaySchedules.length > 0 && now.hours() >= 7 && now.hours() < 22 && !isMinuteInSchedules(todaySchedules, minute)) {
        const nowLabel = PERSIAN_DIGITS(now.format('HH:mm'));
        list.push({
          id: 'now-outside',
          dismissKey: `now-outside:${today}`,
          tone: 'info',
          icon: <ClockIcon size="sm" />,
          title: 'الان بیرون از ساعت کاری‌تان هستید',
          body: `ساعت ${nowLabel} است و ساعت کاری امروز شما ${PERSIAN_DIGITS(formatScheduleRanges(todaySchedules))} است. اگر الان هم بیمار می‌پذیرید، این ساعت را به ساعت کاری اضافه کنید تا بیماران بتوانند نوبت بگیرند.`,
          reason: `زمان ورود شما (${nowLabel}) در هیچ بازه‌ای از ساعت کاری امروز نیست.`,
          actions: [{ label: 'افزودن این ساعت', onClick: () => openWorkhours('now-outside') }],
        });
      }
    }

    // ۳) دستگاه با منطقه‌ی زمانی غیر ایران
    if (abroadZone && !hasVacationToday) {
      list.push({
        id: 'abroad',
        dismissKey: `abroad:${abroadZone}`,
        tone: 'warn',
        icon: <VacationIcon size="sm" />,
        title: 'به نظر می‌رسد خارج از ایران هستید',
        body: 'اگر در این مدت در مطب نیستید، برای روزهایی که نیستید مرخصی ثبت کنید تا بیماران برای آن روزها نوبت نگیرند و پشت در مطب نمانند.',
        reason: `منطقه‌ی زمانی دستگاه شما «${timezoneCity(abroadZone)}» است، نه تهران.`,
        actions: [
          { label: 'ثبت مرخصی', onClick: () => openVacationPanel('abroad') },
          { label: 'تعطیلی امروز', onClick: () => openQuickVacation('abroad'), variant: 'secondary' },
        ],
      });
    }

    // ۴) مدت‌ها وارد پنل نشده
    if (daysAway != null && daysAway >= LONG_ABSENCE_DAYS) {
      list.push({
        id: 'long-absence',
        dismissKey: 'long-absence',
        tone: 'info',
        icon: <ClockIcon size="sm" />,
        title: 'خوش برگشتید؛ برنامه‌تان هنوز درست است؟',
        body: 'در این مدت ممکن است ساعت حضورتان عوض شده یا روزهایی در پیش داشته باشید که نیستید. یک نگاه به ساعت کاری و مرخصی‌ها کافی است تا نوبت‌ها با برنامه‌ی واقعی شما بخواند.',
        reason: `آخرین بار ${PERSIAN_DIGITS(daysAway)} روز پیش این صفحه را باز کرده بودید (با هر دستگاهی).`,
        actions: [
          { label: 'بررسی ساعت کاری', onClick: () => openWorkhours('long-absence') },
          { label: 'مرخصی‌ها', onClick: () => openVacationPanel('long-absence'), variant: 'secondary' },
        ],
      });
    }

    // ۵) گلایه‌ی بیماران از نبودن پزشک یا معطلی
    const complaints = summarizeComplaintReviews(extractFeedbackList(reviews.data), { days: 60 });
    if (complaints.total > 0 && complaints.topCategory) {
      const parts = Object.entries(complaints.byCategory).map(
        ([key, count]) => `${PERSIAN_DIGITS(count ?? 0)} نفر «${complaintCategoryLabel(key as never)}»`,
      );
      list.push({
        id: 'complaints',
        dismissKey: `complaints:${complaints.total}`,
        tone: 'warn',
        icon: <ReviewsIcon size="sm" />,
        title: 'چند بیمار از نبودن یا معطلی گلایه کرده‌اند',
        body: `در ${PERSIAN_DIGITS(complaints.days)} روز گذشته ${parts.join(' و ')} گزارش داده‌اند. بیشتر این گلایه‌ها وقتی پیش می‌آید که ساعت کاری ثبت‌شده با حضور واقعی شما فرق دارد یا روزی که نیستید مرخصی ثبت نشده.`,
        reason: complaints.sample ? `از نظر یک بیمار: «${complaints.sample}»` : 'بر اساس فرم نظر بیماران (زمان انتظار و دلیل ویزیت‌نشدن).',
        actions: [
          { label: 'تنظیم ساعت کاری', onClick: () => openWorkhours('complaints') },
          { label: 'ثبت مرخصی', onClick: () => openVacationPanel('complaints'), variant: 'secondary' },
        ],
      });
    }

    return list.filter(item => !isDismissed(item.dismissKey));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isDoctor,
    schedules.data,
    selectedCenterId,
    centers,
    isPast,
    isToday,
    hasVacationOnSelected,
    hasVacationToday,
    selectedDate,
    dayLabel,
    abroadZone,
    daysAway,
    reviews.data,
    isDismissed,
  ]);

  const shownIds = suggestions.map(item => item.id).join(',');
  useEffect(() => {
    if (shownIds) sendDoctorHomeEvent(userId, 'quick_suggestion_view', { ids: shownIds, selected_date: selectedDate });
  }, [shownIds, selectedDate, userId]);

  if (!isDoctor || centers.length === 0) return null;

  const closeDayLabel = isPast ? null : hasVacationOnSelected ? null : `اعلام تعطیلی ${dayLabel}`;

  return (
    <section dir="rtl" aria-label="اقدام‌های سریع" data-preview="doctor-home-quick-actions">
      <DsSectionHeader title="اقدام‌های سریع" />
      <DsCard padding="sm" className="space-y-3">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 no-scroll">
          {closeDayLabel && (
            <QuickChip icon={<VacationIcon size="xs" />} label={closeDayLabel} onClick={() => openQuickVacation('chip')} />
          )}
          <QuickChip icon={<ClockIcon size="xs" />} label="ساعت کاری" onClick={() => openWorkhours('chip')} />
          <QuickChip icon={<VacationIcon size="xs" />} label="مرخصی‌ها" onClick={() => openVacationPanel('chip')} />
        </div>
        {hasVacationOnSelected && !isPast && (
          <p className={ds.type.caption}>برای {dayLabel} مرخصی ثبت شده و بیماران نوبت نمی‌گیرند.</p>
        )}
        {suggestions.map(suggestion => (
          <SuggestionCard
            key={suggestion.dismissKey}
            suggestion={suggestion}
            onDismiss={() => {
              sendDoctorHomeEvent(userId, 'quick_suggestion_dismiss', { id: suggestion.id });
              dismiss(suggestion.dismissKey);
            }}
          />
        ))}
      </DsCard>

      <DsDrawer {...quickVacationDrawerProps} title={`اعلام تعطیلی ${dayLabel}`} description="مرخصی سریع">
        <QuickVacationForm
          key={`${selectedDate}-${quickVacationSheet.open}`}
          date={selectedDate}
          dayLabel={dayLabel}
          centers={centers}
          defaultCenterIds={scopedCenterIds}
          onDone={result => {
            sendDoctorHomeEvent(userId, 'quick_vacation_submit', { result, selected_date: selectedDate });
            void queryClient.invalidateQueries(['vacations']);
          }}
          onClose={() => quickVacationSheet.closeSheet()}
          onOpenVacationPanel={() => {
            sendDoctorHomeEvent(userId, 'quick_action', { action: 'vacation_panel', source: 'conflict' });
            vacationSheet.openSheetOver(['quick-vacation']);
          }}
        />
      </DsDrawer>
    </section>
  );
};

const QuickVacationForm = ({
  date,
  dayLabel,
  centers,
  defaultCenterIds,
  onDone,
  onClose,
  onOpenVacationPanel,
}: {
  date: string;
  dayLabel: string;
  centers: { id: string; name: string }[];
  defaultCenterIds: string[];
  onDone: (result: string) => void;
  onClose: () => void;
  onOpenVacationPanel: () => void;
}) => {
  const isToday = date === moment().format('YYYY-MM-DD');
  const [scope, setScope] = useState<'rest' | 'full'>(isToday ? 'rest' : 'full');
  const [selected, setSelected] = useState<string[]>(defaultCenterIds);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Record<string, SubmitVacationResult> | null>(null);

  const day = moment(date, 'YYYY-MM-DD');
  const from = scope === 'rest' ? moment().unix() : day.clone().startOf('day').unix();
  const to = day.clone().hours(23).minutes(59).seconds(0).unix();
  const nameOf = (id: string) => centers.find(center => center.id === id)?.name ?? 'مرکز';

  const submit = async () => {
    if (!selected.length || busy) return;
    setBusy(true);
    const entries = await Promise.all(selected.map(async id => [id, await submitVacation(id, from, to)] as const));
    const next = Object.fromEntries(entries);
    setResults(next);
    setBusy(false);
    const okCount = entries.filter(([, r]) => r.status === 'ok').length;
    const conflicts = entries.filter(([, r]) => r.status === 'conflict').length;
    onDone(okCount === entries.length ? 'ok' : conflicts ? 'conflict' : 'error');
    if (okCount === entries.length) {
      toast.success(`تعطیلی ${dayLabel} ثبت شد؛ بیماران برای این بازه نوبت نمی‌گیرند.`);
      onClose();
    }
  };

  return (
    <div dir="rtl" className="space-y-4 px-4 pb-6">
      <p className="text-sm leading-6 text-slate-600">
        با ثبت تعطیلی، نوبت‌دهی {dayLabel} {scope === 'rest' ? `از الان (${PERSIAN_DIGITS(moment().format('HH:mm'))}) تا آخر روز` : 'برای تمام روز'} بسته
        می‌شود. نوبت‌هایی که قبلاً گرفته شده خودکار لغو نمی‌شوند؛ اگر نوبتی باشد به شما می‌گوییم.
      </p>

      {isToday && (
        <div role="radiogroup" aria-label="بازه‌ی تعطیلی" className="flex gap-2">
          {(
            [
              ['rest', 'از الان تا آخر روز'],
              ['full', 'تمام روز'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={scope === value}
              onClick={() => setScope(value)}
              className={classNames(
                'flex-1 rounded-xl border px-3 py-2.5',
                ds.type.label,
                dsFocusRing,
                scope === value ? 'border-primary bg-primary/5 text-primary' : 'border-slate-200 text-slate-600',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {centers.length > 1 && (
        <fieldset className="space-y-1.5">
          <legend className={classNames(ds.type.label, 'mb-1')}>برای کدام مرکز؟</legend>
          {centers.map(center => (
            <label key={center.id} className="flex items-center gap-2 rounded-lg px-1 py-1.5 text-sm text-slate-700">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--color-primary,#0070f3)]"
                checked={selected.includes(center.id)}
                onChange={e =>
                  setSelected(prev => (e.target.checked ? [...prev, center.id] : prev.filter(id => id !== center.id)))
                }
              />
              {center.name}
            </label>
          ))}
        </fieldset>
      )}

      {results && (
        <ul className="space-y-1.5">
          {Object.entries(results).map(([id, result]) => (
            <li
              key={id}
              className={classNames(
                'rounded-lg px-3 py-2 text-xs leading-5',
                result.status === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800',
              )}
            >
              <b>{nameOf(id)}:</b>{' '}
              {result.status === 'ok'
                ? 'تعطیلی ثبت شد.'
                : result.status === 'conflict'
                  ? `در این بازه ${PERSIAN_DIGITS(result.booksCount)} نوبت ثبت شده؛ تعطیلی ثبت نشد. برای لغو یا جابه‌جایی این نوبت‌ها از صفحه‌ی مرخصی ادامه دهید.`
                  : result.message || 'ثبت انجام نشد؛ دوباره تلاش کنید.'}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-2">
        <DsButton variant="primary" onClick={submit} className={classNames(!selected.length || busy ? 'pointer-events-none opacity-60' : '')}>
          {busy ? 'در حال ثبت…' : `ثبت تعطیلی ${dayLabel}`}
        </DsButton>
        {results && Object.values(results).some(r => r.status === 'conflict') && (
          <DsButton variant="ghost" onClick={onOpenVacationPanel}>
            مدیریت نوبت‌ها در صفحه‌ی مرخصی
          </DsButton>
        )}
      </div>
    </div>
  );
};
