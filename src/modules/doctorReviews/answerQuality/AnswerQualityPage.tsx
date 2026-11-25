import Button from '@/common/components/atom/button/button';
import Loading from '@/common/components/atom/loading';
import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery } from '@tanstack/react-query';
import Router from 'next/router';
import { useState } from 'react';
import { AnswerQualityError, fetchAnswerQuality, fetchAnswerQualityAvailable, sendAnswerQualityFeedback } from './api';
import {
  FILE_ONLY_CONCERN,
  displayName,
  doctorRepliedAfter,
  faDayTime,
  filesLabel,
  groupFileMessages,
  markReviewed,
  statusLabel,
  summarize,
} from './logic';

const REVIEWS_PATH = '/dashboard/reviews';

const FileIcon = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="M21 16l-5-5-8 8" />
  </svg>
);

const ThumbIcon = ({ down = false }: { down?: boolean }) => (
  <svg className={classNames('h-4 w-4', down && '-scale-y-100')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M7 10v12" />
    <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
  </svg>
);

const Progress = ({ rate, labels = true }: { rate: number; labels?: boolean }) => (
  <>
    <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-emerald-100" role="progressbar" aria-valuenow={rate} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gradient-to-l from-emerald-400 to-emerald-600" style={{ width: `${rate}%` }} />
    </div>
    {labels && (
      <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
        <span>در مسیر بهبود</span>
        <span>پوشش کامل سوالات</span>
      </div>
    )}
  </>
);

const Feedback = ({ insightId, question, yes, no }: { insightId: number | null; question: string; yes: string; no: string }) => {
  const [done, setDone] = useState(false);
  const [sending, setSending] = useState(false);
  const send = async (agreed: boolean) => {
    setSending(true);
    // The answer is only a signal for ravi; a failed send still thanks the doctor, as ravi-front did.
    await sendAnswerQualityFeedback(insightId, agreed).catch(() => undefined);
    markReviewed(insightId, agreed);
    setDone(true);
    setSending(false);
  };
  if (done) return <p className="py-2 text-center text-sm font-medium text-emerald-700">ممنون از بازخورد شما</p>;
  return (
    <div className="space-y-3 text-center">
      <p className="text-sm font-medium text-slate-700">{question}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" disabled={sending} onClick={() => send(true)} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-4 text-sm font-medium text-emerald-700 disabled:opacity-50">
          <ThumbIcon />
          {yes}
        </button>
        <button type="button" disabled={sending} onClick={() => send(false)} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 disabled:opacity-50">
          <ThumbIcon down />
          {no}
        </button>
      </div>
    </div>
  );
};

const Card = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <section className={classNames('rounded-2xl border border-slate-200/80 bg-white p-5', className)}>{children}</section>
);

/**
 * «گزارش کیفیت پاسخگویی به بیمار» — ravi-front's /ravi/v2/doctor/answer-quality, native in the doctor panel.
 * `embedded`: the same report inside a sheet (the reviews page) — no page header, the sheet frames it.
 */
export const AnswerQualityPage = ({ embedded = false }: { embedded?: boolean }) => {
  const me = useUserInfoStore(state => state.info);
  // Only doctors inside the ravi-docside-pasokhgoei flag see the report (owner decision 2026-11-25);
  // the report endpoint itself does not check the flag, so gate it client-side like the box does.
  const available = useQuery(['doctorReviews', 'answerQualityAvailable'], fetchAnswerQualityAvailable, {
    retry: 0,
    refetchOnWindowFocus: false,
  });
  const query = useQuery(['doctorReviews', 'answerQuality'], fetchAnswerQuality, {
    retry: 0,
    refetchOnWindowFocus: false,
    enabled: available.isSuccess,
  });

  const close = () => {
    // the singleton, not useRouter: the embedded report also renders where no router is mounted (tests)
    if (typeof window !== 'undefined' && window.history.length > 1) Router.back();
    else void Router.push(REVIEWS_PATH);
  };

  const header = (
    <header className="flex items-center justify-between gap-3">
      <h1 className="text-lg font-bold text-slate-900">گزارش کیفیت پاسخگویی به بیمار</h1>
      <button type="button" aria-label="بستن" onClick={close} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
        ✕
      </button>
    </header>
  );

  const shell = (body: React.ReactNode) =>
    embedded ? (
      <div className="w-full space-y-4 px-4 pb-6 pt-1" dir="rtl">
        {body}
      </div>
    ) : (
      <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-10 pt-4 md:pt-6" dir="rtl">
        {header}
        {body}
      </div>
    );

  if (available.isLoading || (available.isFetching && !available.data)) return shell(<div className="flex justify-center py-16" role="status"><Loading /></div>);

  if (available.data === false) {
    return shell(
      <Card className="space-y-3 text-center">
        <p className="text-sm leading-7 text-slate-600">این گزارش هنوز برای شما فعال نشده است.</p>
      </Card>,
    );
  }

  if (query.isLoading) return shell(<div className="flex justify-center py-16" role="status"><Loading /></div>);

  if (query.isError || !query.data) {
    const error = query.error as AnswerQualityError | undefined;
    const disabled = error?.code === 'FEATURE_DISABLED' || error?.code === 'DOCTOR_SLUG_NOT_FOUND';
    return shell(
      <Card className="space-y-3 text-center">
        <p className="text-sm leading-7 text-slate-600">{disabled ? 'این گزارش هنوز برای شما فعال نشده است.' : 'گزارش در دسترس نیست؛ کمی بعد دوباره تلاش کنید.'}</p>
        {!disabled && (
          <Button variant="secondary" size="sm" onClick={() => query.refetch()}>
            تلاش دوباره
          </Button>
        )}
      </Card>,
    );
  }

  const data = query.data;
  const doctorName = displayName(data.doctor_slug ?? '', { name: me?.name, family: me?.family });
  const { month, rate, perfect } = summarize(data);
  const insight = data.insight;

  if (perfect && month) {
    return shell(
      <>
        <Card className="space-y-2">
          <h2 className="text-base font-bold text-slate-900">{doctorName} عزیز،</h2>
          <p className="text-sm leading-7 text-slate-600">این ماه به همهٔ دغدغه‌های بیمارانتان پاسخ دادید. از دقت و حوصله‌تان ممنونیم.</p>
        </Card>
        <Card>
          <h3 className="text-sm font-bold text-slate-900">وضعیت این ماه: پوشش کامل سؤالات</h3>
          <Progress rate={100} labels={false} />
        </Card>
        <Card className="space-y-2 bg-slate-50">
          <p className="text-sm leading-7 text-slate-600">در {month.n_books.toLocaleString('fa-IR')} گفتگوی آنلاین این ماه، هیچ سؤالی از بیماران بی‌پاسخ نماند.</p>
          <p className="text-sm leading-7 text-slate-600">همین که بیمار احساس کند همهٔ حرفش شنیده شده، مهم‌ترین بخش یک ویزیت آنلاین خوب است.</p>
        </Card>
        <Card>
          <Feedback insightId={null} question="این گزارش برای شما مفید بود؟" yes="مفید بود" no="مفید نبود" />
        </Card>
      </>,
    );
  }

  const visitAt = faDayTime(insight?.visit?.visit_at);
  const lastAt = faDayTime(insight?.last_message_at);
  const rows = insight?.excerpt?.length ? groupFileMessages(insight.excerpt) : null;
  const unansweredFiles = rows?.find(row => row.highlight && row.files)?.files ?? null;

  return shell(
    <>
      <Card className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">👋 {doctorName} عزیز،</h2>
        <p className="text-sm leading-7 text-slate-600">می‌دانیم روزهای پرمشغله‌ای دارید و گاهی در لابه‌لای پیام‌ها، برخی دغدغه‌های بیماران ناخواسته جا می‌ماند.</p>
      </Card>

      <Card>
        {rate != null ? (
          <>
            <h3 className="text-sm font-bold text-slate-900">وضعیت این ماه: {statusLabel(rate)}</h3>
            <Progress rate={rate} />
          </>
        ) : (
          <p className="text-sm leading-7 text-slate-600">هنوز گفتگوی کافی از این ماه بررسی نشده است.</p>
        )}
      </Card>

      {insight ? (
        <Card className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900">نگاهی به یک مکالمه اخیر:</h3>
          <div className="space-y-2.5 rounded-xl bg-slate-50 p-3">
            {(visitAt || insight.visit?.patient) && (
              <div className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-2 text-[11px] text-slate-500">
                <span>{visitAt ? `ویزیت آنلاین · ${visitAt.day}، ساعت ${visitAt.time}` : 'ویزیت آنلاین'}</span>
                {insight.visit?.patient && <span>بیمار: {insight.visit.patient}</span>}
              </div>
            )}
            {rows && insight.excerpt ? (
              <>
                {rows.map((row, index) => {
                  const content = row.files ? (
                    <span className="inline-flex items-center gap-1.5">
                      <FileIcon />
                      بیمار {filesLabel(row.files)} فرستاد
                    </span>
                  ) : (
                    row.text
                  );
                  const sentAt = row.files ? faDayTime(row.at) : null;
                  const patient = row.role === 'patient';
                  return (
                    <div key={index} className={classNames('flex', patient ? 'justify-start' : 'justify-end')}>
                      <div
                        className={classNames(
                          'max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm leading-7',
                          patient ? 'rounded-tr-sm bg-white text-slate-800 shadow-sm' : 'rounded-tl-sm bg-primary/10 text-slate-800',
                        )}
                      >
                        {row.highlight ? <mark className="rounded bg-amber-200/70 px-0.5 text-slate-900">{content}</mark> : content}
                        {sentAt && <span className="mt-1 block text-[10px] text-slate-400">{sentAt.day}، {sentAt.time}</span>}
                      </div>
                    </div>
                  );
                })}
                {!doctorRepliedAfter(insight.excerpt) && (
                  <p className="text-xs leading-6 text-slate-500">
                    {lastAt ? `تا آخرین پیام این گفتگو (${lastAt.day}، ساعت ${lastAt.time}) پاسخی از پزشک ثبت نشد.` : 'پزشک بعد از این پیام‌ها پاسخی ننوشت.'}
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-white px-3 py-2 text-sm leading-7 text-slate-800 shadow-sm">
                    {insight.patient_message === FILE_ONLY_CONCERN ? (
                      <span className="inline-flex items-center gap-1.5">
                        <FileIcon />
                        بیمار تصویر یا فایل فرستاد
                      </span>
                    ) : (
                      insight.patient_message
                    )}
                  </div>
                </div>
                {insight.doctor_response && (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-primary/10 px-3 py-2 text-sm leading-7 text-slate-800">{insight.doctor_response}</div>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-7 text-amber-900">
            <span aria-hidden>💡</span>
            <p>
              {insight.missed_topic ? (
                <>
                  در این مکالمه، دغدغه مهم بیمار درباره <strong>«{insight.missed_topic}»</strong> بی‌پاسخ ماند.
                </>
              ) : unansweredFiles ? (
                `بیمار ${filesLabel(unansweredFiles)} فرستاد و منتظر نظر شما ماند، اما در این گفتگو پاسخی ثبت نشد.`
              ) : insight.patient_message === FILE_ONLY_CONCERN ? (
                'بیمار تصویر یا فایلی فرستاد و منتظر نظر شما ماند، اما در این گفتگو پاسخی ثبت نشد.'
              ) : (
                'در این مکالمه، این دغدغهٔ بیمار بی‌پاسخ ماند.'
              )}
            </p>
          </div>
        </Card>
      ) : (
        <Card>
          <p className="text-sm leading-7 text-slate-600">در گفتگوهای بررسی‌شده، همهٔ دغدغه‌های بیماران پاسخ گرفته‌اند.</p>
        </Card>
      )}

      <Card className="space-y-2 border-emerald-200 bg-gradient-to-bl from-emerald-50 to-white">
        <h4 className="text-sm font-bold text-emerald-800">🌟 خلق یک تجربه متمایز</h4>
        <p className="text-sm leading-7 text-slate-700">
          بیماران در ویزیت آنلاین به شدت نیازمند <strong className="underline decoration-emerald-400 decoration-2 underline-offset-4">احساس شنیده شدن</strong> هستند. یک مرور
          کوتاه پیام بیمار قبل از ارسال پاسخ نهایی و پاسخ به همه سوالاتش، به او نشان می‌دهد که تمامی دغدغه‌هایش برای شما مهم است و با دقت شنیده شده‌اند.
        </p>
      </Card>

      {insight && (
        <Card>
          <Feedback insightId={insight.id} question="آیا این بازخورد برای شما کاربردی بود؟" yes="بله، کاربردی بود" no="با این ارزیابی موافق نیستم" />
        </Card>
      )}
    </>,
  );
};

export default AnswerQualityPage;
