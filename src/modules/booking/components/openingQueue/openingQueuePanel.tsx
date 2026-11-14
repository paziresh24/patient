import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading';
import Text from '@/common/components/atom/text';
import { UserInfo } from '@/modules/login/store/userInfo';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useRouter } from 'next/router';
import type { CSSProperties } from 'react';
import { toast } from 'react-hot-toast';
import { formatLeft, formatUntil, openingProgress, tehranClock, tehranDayAndClock } from '../../functions/openingQueue';
import type { OpeningQueue } from '../../hooks/useOpeningQueue';
import SelectUserWrapper from '../../views/selectUser/wrapper';
import CountdownDigits from './countdownDigits';
import QueueMarch from './queueMarch';
import QueueTimeline, { type QueueTimelineMark } from './queueTimeline';
import ResultMark from './resultMark';

interface OpeningQueuePanelProps {
  queue: OpeningQueue;
  slug: string;
  /** other doctors to go to, under the result of an entry that ended without a turn (the booking view builds it) */
  recommend?: React.ReactNode;
}

/** a block that comes in when its phase starts; `after(ms)` lines several up one after another */
const enterClass = 'animate-opening-queue-in motion-reduce:animate-none';
const after = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

/** the last seconds before entry opens: the countdown takes the primary colour */
const LAST_SECONDS_MS = 10_000;

const Row = ({ label, value, delay }: { label: string; value: string; delay: number }) => (
  <div
    className={`flex items-center justify-between gap-4 py-3 border-b border-slate-100 last:border-none ${enterClass}`}
    style={after(delay)}
  >
    <Text fontSize="sm" className="text-slate-500 shrink-0">
      {label}
    </Text>
    <Text fontSize="sm" fontWeight="semiBold" align="end">
      {value}
    </Text>
  </div>
);

const Note = ({ children }: { children: React.ReactNode }) => (
  <li className="flex gap-2 text-xs leading-6 text-slate-600">
    <span className="w-1 h-1 mt-2.5 rounded-full shrink-0 bg-slate-400" aria-hidden />
    <span>{children}</span>
  </li>
);

/**
 * /booking, time step of an in-person center while its opening queue is on (flag `booking-opening-queue`).
 * The patient sees the opening's three times and what to do now, never a place or a count: the row of people on
 * the waiting screen is a picture (queueMarch.tsx), it follows no number.
 *
 * Wording: the texts speak about the turns (limited, booked in order of entry, taken), never about the patient
 * being slower than someone else. An entry without a turn is told plainly that it is over, then shown where to
 * go next: the next opening and other doctors.
 */
export const OpeningQueuePanel = ({ queue, slug, recommend }: OpeningQueuePanelProps) => {
  const router = useRouter();
  const { phase, window, ticket, now } = queue;

  if (phase === 'loading' || !window) {
    return (
      <div className="flex justify-center py-10">
        <Loading className="w-8 h-5 fill-slate-400" />
      </div>
    );
  }

  const times = { ...window, result_at: ticket?.result_at ?? window.result_at };
  const opensAt = Date.parse(times.opens_at);
  const closesAt = Date.parse(times.closes_at);
  const resultAt = Date.parse(times.result_at);
  const opens = tehranClock(times.opens_at);
  const closes = tehranClock(times.closes_at);
  const result = tehranClock(times.result_at);
  const marks: [QueueTimelineMark, QueueTimelineMark, QueueTimelineMark] = [
    { time: opens, label: 'باز شدن صف' },
    { time: closes, label: 'بسته شدن صف' },
    { time: result, label: 'اعلام نتیجه' },
  ];
  const timeline = (
    <QueueTimeline
      progress={openingProgress(times, now)}
      reached={[opensAt, closesAt, resultAt].filter(at => now >= at).length}
      marks={marks}
    />
  );

  if (phase === 'before' || phase === 'open') {
    const untilOpening = opensAt - now;
    const handleSubmit = async (user: UserInfo) => {
      try {
        await queue.enter(String(user.id));
      } catch (error: any) {
        toast.error(error?.response?.data?.message ?? 'ورود به صف انجام نشد. دوباره دکمه را بزنید.');
      }
    };
    return (
      <div className="flex flex-col space-y-5" data-testid={`opening-queue-${phase}`}>
        <div className="flex flex-col gap-5 p-4 border rounded-2xl border-slate-200 bg-slate-50">
          {timeline}
          {phase === 'before' ? (
            <div key="before" className={`flex flex-col items-center gap-3 text-center ${enterClass}`}>
              <Text fontWeight="bold">تا باز شدن صف</Text>
              <CountdownDigits
                value={formatUntil(untilOpening)}
                label={`${formatLeft(untilOpening)} تا باز شدن صف`}
                urgent={untilOpening <= LAST_SECONDS_MS}
              />
              <Text fontSize="sm" className="leading-6 text-slate-700">
                {`صف از ساعت ${opens} تا ${closes} باز است و نوبت‌ها به ترتیب ورود ثبت می‌شود.`}
              </Text>
              <Text fontSize="xs" className="leading-6 text-slate-500">
                {`اگر نوبتی بماند، از ساعت ${result} مثل همیشه می‌توانید نوبت بگیرید.`}
              </Text>
            </div>
          ) : (
            <div key="open" className={`flex flex-col items-center gap-2 text-center ${enterClass}`}>
              <span className="inline-flex items-center gap-2 px-3 py-1 text-xs font-bold rounded-full bg-primary/10 text-primary">
                <span className="relative flex w-2 h-2" aria-hidden>
                  <span className="absolute inline-flex w-full h-full rounded-full opacity-75 bg-primary animate-ping motion-reduce:animate-none" />
                  <span className="relative inline-flex w-2 h-2 rounded-full bg-primary" />
                </span>
                صف باز است
              </span>
              <Text fontSize="xl" fontWeight="bold" aria-live="polite">
                همین حالا وارد صف شوید
              </Text>
              <Text fontSize="sm" className="text-slate-700 tabular-nums">
                {`تا ساعت ${closes} فرصت دارید`}
                <span aria-hidden>{` · ${formatLeft(closesAt - now)} مانده`}</span>
              </Text>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <Text fontWeight="bold">نوبت برای چه کسی است؟</Text>
          <Text fontSize="sm" className="leading-6 text-slate-500">
            {phase === 'before'
              ? 'از همین حالا انتخاب کنید تا سر ساعت فقط دکمهٔ ورود بماند.'
              : 'دکمه را یک بار بزنید. چند بار زدن، جای شما را جلو نمی‌اندازد.'}
          </Text>
        </div>
        <SelectUserWrapper
          shouldShowMessengers={false}
          loading={queue.entering}
          submitDisabled={phase === 'before'}
          submitButtonText={phase === 'before' ? `ورود به صف از ساعت ${opens}` : 'ورود به صف'}
          submitButtonClassName={phase === 'open' && !queue.entering ? 'animate-opening-queue-nudge motion-reduce:animate-none' : undefined}
          onSubmit={handleSubmit}
        />
      </div>
    );
  }

  if (phase === 'waiting' && ticket) {
    const untilResult = resultAt - now;
    const step = now < closesAt ? 'entry' : untilResult > 0 ? 'giving' : 'result';
    return (
      <div
        className={`flex flex-col gap-5 p-4 border rounded-2xl border-slate-200 bg-slate-50 ${enterClass}`}
        data-testid="opening-queue-waiting"
      >
        {timeline}
        <QueueMarch moving={step !== 'entry'} />
        {/* being in the queue is not having a turn: the first thing read here says so, and no line of this
            screen uses «ثبت شد», the words of the booked screen (a patient who reads this as done leaves and
            comes to the clinic without a turn) */}
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="inline-flex items-center px-3 py-1 text-xs font-bold rounded-full bg-amber-50 text-amber-800">
            هنوز نوبتی ثبت نشده است
          </span>
          <Text fontSize="xl" fontWeight="bold">
            درخواست نوبت در صف است
          </Text>
          <Text fontSize="sm" className="text-slate-700">{`برای ${ticket.patient.name}`}</Text>
        </div>
        <div className="flex flex-col items-center gap-3 p-4 text-center bg-white border rounded-xl border-slate-100">
          <Text key={step} fontSize="sm" fontWeight="semiBold" className={`leading-6 ${enterClass}`} aria-live="polite">
            {step === 'entry' && `درخواست شما رسید؛ نتیجه ساعت ${result} می‌آید`}
            {step === 'giving' && 'درخواست‌ها به ترتیب ورود بررسی می‌شود'}
            {step === 'result' && 'نتیجه همین حالا می‌رسد…'}
          </Text>
          {untilResult > 0 ? (
            <>
              <CountdownDigits size="md" value={formatUntil(untilResult)} label={`${formatLeft(untilResult)} تا اعلام نتیجه`} />
              <Text fontSize="xs" className="text-slate-500">
                تا اعلام نتیجه
              </Text>
            </>
          ) : (
            <Loading className="w-8 h-5 fill-primary" />
          )}
        </div>
        <ul className="flex flex-col gap-1">
          <Note>{`نتیجه ساعت ${result} همین‌جا می‌آید: یا نوبت ثبت می‌شود، یا می‌بینید نوبت‌های این بار پر شده است.`}</Note>
          <Note>نوبت‌ها محدود است و به ترتیب ورود ثبت می‌شود؛ ممکن است پیش از رسیدن به درخواست شما پر شود.</Note>
          <Note>
            تا آن ساعت همین صفحه را باز نگه دارید؛ لازم نیست تازه‌اش کنید. اگر بسته شد، دوباره بازش کنید؛ درخواست شما در صف می‌ماند.
          </Note>
        </ul>
      </div>
    );
  }

  if (phase === 'booked' && ticket?.book) {
    const { book } = ticket;
    return (
      <div
        className="flex flex-col items-center gap-4 p-5 border border-green-200 rounded-2xl bg-green-50"
        data-testid="opening-queue-booked"
        aria-live="polite"
      >
        <ResultMark tone="booked" />
        <Text fontSize="xl" fontWeight="bold" className={enterClass} style={after(250)}>
          نوبت شما ثبت شد
        </Text>
        <div className="flex flex-col w-full px-4 bg-white rounded-xl">
          <Row label="برای" value={ticket.patient.name} delay={400} />
          <Row label="زمان نوبت" value={tehranDayAndClock(book.from * 1000)} delay={450} />
          <Row label="کد پیگیری" value={digitsEnToFa(book.ref_id)} delay={500} />
        </div>
        <div className={`w-full ${enterClass}`} style={after(600)}>
          <Button block onClick={() => router.push(`/receipt/${book.center_id}/${book.book_id}`)}>
            دیدن رسید نوبت
          </Button>
        </div>
      </div>
    );
  }

  const toDoctor = (
    <Button variant="secondary" block onClick={() => router.push(`/dr/${slug}/`)}>
      بازگشت به صفحهٔ پزشک
    </Button>
  );

  if (phase === 'not_booked') {
    // final for this entry, said once and plainly; then the two ways on: the next opening and other doctors
    const nextOpening = ticket?.next_opening ?? window.next_opening;
    return (
      <div className="flex flex-col gap-5" data-testid="opening-queue-not_booked">
        <div
          className="flex flex-col items-center gap-4 p-5 text-center border rounded-2xl border-slate-200 bg-slate-50"
          aria-live="polite"
        >
          <ResultMark tone="ended" />
          <Text fontSize="xl" fontWeight="bold" className={enterClass} style={after(250)}>
            نوبت‌های این بار پر شد
          </Text>
          <Text fontSize="sm" className={`leading-7 text-slate-700 ${enterClass}`} style={after(400)}>
            نوبت‌های این نوبت‌دهی محدود بود و پیش از رسیدن به درخواست شما پر شد. این درخواست بسته شد و دیگر نوبتی از آن ثبت نمی‌شود؛ لازم
            نیست منتظر بمانید یا صفحه را تازه کنید.
          </Text>
          {nextOpening && (
            <div className={`flex flex-col w-full gap-1 p-4 bg-white border rounded-xl border-slate-100 ${enterClass}`} style={after(500)}>
              <Text fontSize="xs" className="text-slate-500">
                نوبت‌دهی بعدی
              </Text>
              <Text fontWeight="bold">{tehranDayAndClock(nextOpening)}</Text>
              <Text fontSize="xs" className="leading-6 text-slate-600">
                صفحهٔ صف از یک ساعت قبل باز است؛ می‌توانید زودتر بیایید و بیمار را از قبل انتخاب کنید.
              </Text>
            </div>
          )}
        </div>
        {recommend && (
          <div className={enterClass} style={after(650)}>
            {recommend}
          </div>
        )}
        <div className={enterClass} style={after(750)}>
          {toDoctor}
        </div>
      </div>
    );
  }

  // closed: entry is over and this account is not in the queue. The turns are being booked for those who are;
  // whatever is left opens the usual way at result_at (the hook then hands the step back to the normal path).
  const untilLeftover = resultAt - now;
  return (
    <div
      className={`flex flex-col gap-5 p-4 border rounded-2xl border-slate-200 bg-slate-50 ${enterClass}`}
      data-testid="opening-queue-closed"
    >
      {timeline}
      <div className="flex flex-col items-center gap-1 text-center">
        <Text fontSize="xl" fontWeight="bold">
          نوبت‌ها در حال ثبت است
        </Text>
        <Text fontSize="sm" className="leading-6 text-slate-700">
          {`ورود به صف تا ساعت ${closes} بود. الان نوبت‌ها برای کسانی که در صف‌اند ثبت می‌شود.`}
        </Text>
      </div>
      <div className="flex flex-col items-center gap-3 p-4 text-center bg-white border rounded-xl border-slate-100" aria-live="polite">
        {untilLeftover > 0 ? (
          <>
            <Text fontSize="sm" fontWeight="semiBold" className="leading-6">
              تا مشخص شدن نوبت‌های مانده
            </Text>
            <CountdownDigits
              size="md"
              value={formatUntil(untilLeftover)}
              label={`${formatLeft(untilLeftover)} تا مشخص شدن نوبت‌های مانده`}
            />
          </>
        ) : (
          <>
            <Text fontSize="sm" fontWeight="semiBold" className="leading-6">
              در حال بررسی نوبت‌های مانده…
            </Text>
            <Loading className="w-8 h-5 fill-primary" />
          </>
        )}
      </div>
      <ul className="flex flex-col gap-1">
        <Note>{`اگر نوبتی بماند، ساعت ${result} همین صفحه مثل همیشه باز می‌شود و می‌توانید نوبت بگیرید.`}</Note>
        <Note>لازم نیست صفحه را تازه کنید؛ همین صفحه خودش ادامه می‌دهد.</Note>
      </ul>
      {toDoctor}
    </div>
  );
};

export default OpeningQueuePanel;
