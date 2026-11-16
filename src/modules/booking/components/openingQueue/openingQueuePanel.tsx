import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading';
import Text from '@/common/components/atom/text';
import useApplication from '@/common/hooks/useApplication';
import useWebView from '@/common/hooks/useWebView';
import { UserInfo } from '@/modules/login/store/userInfo';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useRouter } from 'next/router';
import { useEffect, useState, type CSSProperties } from 'react';
import { toast } from 'react-hot-toast';
import {
  QUEUE_EARLY_CHOICE_MS,
  formatEntryLength,
  formatLeft,
  formatUntil,
  openingProgress,
  queueNeedsNationalCode,
  tehranClock,
  tehranClockShort,
  tehranDayAndClockShort,
  tehranDaysAway,
} from '../../functions/openingQueue';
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
 * Wording: the texts speak about the turns (limited, finished) and never tell how they are shared out, never about the patient
 * being slower than someone else. An entry without a turn is told plainly that it got none this time, then shown
 * where to go next: the next opening and other doctors. A time in a sentence is said the short way («ساعت ۸»);
 * the two ends of the entry window keep their minutes («بین ۸:۰۰ و ۸:۰۱»).
 */
export const OpeningQueuePanel = ({ queue, slug, recommend }: OpeningQueuePanelProps) => {
  const router = useRouter();
  const isWebView = useWebView();
  const isApplication = useApplication();
  const { phase, window, ticket, now } = queue;
  // «تغییر بیمار» with the list already on screen scrolled nowhere and a tester read the button as dead: the list's
  // title lights up for a moment as well
  const [pointAtPatients, setPointAtPatients] = useState(false);
  useEffect(() => {
    if (!pointAtPatients) return;
    const timer = setTimeout(() => setPointAtPatients(false), 1600);
    return () => clearTimeout(timer);
  }, [pointAtPatients]);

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
  const opensShort = tehranClockShort(times.opens_at);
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
        await queue.enter(user, { isWebView: !!(isWebView || isApplication) });
      } catch (error: any) {
        toast.error(error?.response?.data?.message ?? 'وارد صف نشدید. دوباره دکمه را بزنید.');
      }
    };
    return (
      // the fixed bar at the bottom is taller here (who the turn is for, the terms sentence): room under the list so
      // its last button («دریافت نوبت برای فرد دیگر») scrolls out from under the bar (a tester could not reach it)
      <div className="flex flex-col pb-40 space-y-5 md:pb-0" data-testid={`opening-queue-${phase}`}>
        <div className="flex flex-col gap-5 p-4 border rounded-2xl border-slate-200 bg-slate-50">
          {timeline}
          {phase === 'before' ? (
            <div key="before" className={`flex flex-col items-center gap-3 text-center ${enterClass}`}>
              {/* the day as well as the hour: an older tester could not tell this queue was today's and not another day's */}
              <Text fontWeight="bold">
                {['تا باز شدن صف،', tehranDaysAway(opensAt, now), `ساعت ${opensShort}`].filter(Boolean).join(' ')}
              </Text>
              <CountdownDigits
                value={formatUntil(untilOpening)}
                label={`${formatLeft(untilOpening)} تا باز شدن صف`}
                urgent={untilOpening <= LAST_SECONDS_MS}
              />
              {/* how short entry is comes first: it is the one thing on this page a patient must not miss */}
              <Text fontSize="sm" className="leading-6 text-slate-700">
                <b>{`فقط ${formatEntryLength(closesAt - opensAt)} وقت دارید:`}</b>
                {/* how the turns are shared out is not told (Erfan 2026-11-16: «نگیم بهشون چطوری کار میکنیم») */}
                {` بین ${opens} و ${closes} دکمهٔ «ورود به صف» را بزنید.`}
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
              {/* the deadline is the news of this minute, so it is the title; the chip and the button already say «enter» */}
              <Text fontSize="xl" fontWeight="bold" aria-live="polite">
                {`تا ساعت ${closes} فرصت دارید`}
              </Text>
              <Text fontSize="sm" className="text-slate-700 tabular-nums" aria-hidden>
                {`${formatLeft(closesAt - now)} مانده`}
              </Text>
            </div>
          )}
        </div>
        <div
          className={`flex flex-col gap-1 scroll-mt-20 -mx-2 px-2 py-1 rounded-lg transition-colors duration-500 ${
            pointAtPatients ? 'bg-primary/10' : 'bg-transparent'
          }`}
          id="opening-queue-patients"
        >
          <Text fontWeight="bold">نوبت برای چه کسی است؟</Text>
          <Text fontSize="sm" className="leading-6 text-slate-500">
            {phase === 'before' ? `از همین حالا انتخاب کنید تا ساعت ${opensShort} معطل نشوید.` : 'یک بار زدن دکمه کافی است.'}
          </Text>
        </div>
        <SelectUserWrapper
          shouldShowMessengers={false}
          loading={queue.entering}
          submitDisabled={phase === 'before'}
          submitButtonText={phase === 'before' ? `ورود به صف، ساعت ${opensShort}` : 'ورود به صف'}
          submitButtonClassName={phase === 'open' && !queue.entering ? 'animate-opening-queue-nudge motion-reduce:animate-none' : undefined}
          onSubmit={handleSubmit}
          // On a phone the countdown fills the first screen and only the first patient card shows: a tester picked
          // «ویرایش» to change the patient and lost the opening seconds. The fixed bar says whom the turn is for and
          // why the button is grey; the terms are a sentence, not a line that looks like a box to tick.
          showTermsAndConditions={false}
          footerNote={selected => (
            <div className="flex flex-col gap-1 text-sm">
              {/* the service turns this person away at the button (422 national_code): said here, while there is time */}
              {queueNeedsNationalCode(selected) && (
                <span className="px-3 py-2 text-xs font-medium leading-5 rounded-lg text-amber-800 bg-amber-50" role="alert">
                  {`کد ملی ${[selected.name, selected.family].filter(Boolean).join(' ') || 'این بیمار'} ثبت نشده است. ${
                    phase === 'before' ? `پیش از ساعت ${opensShort} ` : ''
                  }با «ویرایش» در کارت بیمار اضافه کنید؛ بدون آن نمی‌توانید وارد صف شوید.`}
                </span>
              )}
              {selected?.id && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {'نوبت برای '}
                    <b>{[selected.name, selected.family].filter(Boolean).join(' ')}</b>
                  </span>
                  <button
                    type="button"
                    className="text-primary font-medium shrink-0"
                    onClick={() => {
                      document.getElementById('opening-queue-patients')?.scrollIntoView({ behavior: 'smooth' });
                      setPointAtPatients(true);
                    }}
                  >
                    تغییر بیمار
                  </button>
                </div>
              )}
              {/* a slow line kept the button spinning 12 s with no word: the patient did not know the press had gone */}
              {queue.entering && (
                <span className="text-xs font-medium leading-5 text-primary" aria-live="polite">
                  در حال فرستادن… صفحه را نبندید و دوباره نزنید.
                </span>
              )}
              {/* a grey button read as broken to an older tester; this line was small and faint next to the terms */}
              {phase === 'before' && !queue.entering && (
                <span className="text-sm leading-6 text-slate-700">{`دکمه ساعت ${opensShort} خودش فعال می‌شود.`}</span>
              )}
              <span className="text-xs leading-5 text-slate-500">
                {'با زدن «ورود به صف» '}
                <a className="underline" href="/home/rules/" target="_blank" rel="noreferrer">
                  شرایط استفاده از پذیرش۲۴
                </a>
                {' را می‌پذیرید.'}
              </span>
            </div>
          )}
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
            screen says a turn or a place «ثبت شد», the words of the booked screen (a patient who reads this as
            done leaves and comes to the clinic without a turn) */}
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="inline-flex items-center px-3 py-1 text-xs font-bold rounded-full bg-amber-50 text-amber-800">
            نوبت هنوز ثبت نشده
          </span>
          <Text fontSize="xl" fontWeight="bold">
            در صف هستید
          </Text>
          <Text fontSize="sm" className="text-slate-700">{`برای ${ticket.patient.name}`}</Text>
        </div>
        <div className="flex flex-col items-center gap-3 p-4 text-center bg-white border rounded-xl border-slate-100">
          <Text key={step} fontSize="sm" fontWeight="semiBold" className={`leading-6 ${enterClass}`} aria-live="polite">
            {step === 'entry' && `درخواست‌تان رسید. نتیجه ساعت ${result} همین‌جا اعلام می‌شود.`}
            {step === 'giving' && `صف بسته شد. نتیجه ساعت ${result} همین‌جا اعلام می‌شود.`}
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
          {/* «جای‌تان در صف محفوظ است» read as a turn kept: a tester closed the page and went to class */}
          <Note>نوبت‌ها محدود است و ممکن است به همه نرسد.</Note>
          <Note>این صفحه را باز نگه دارید. اگر بسته شد، دوباره بازش کنید تا نتیجه را همین‌جا ببینید.</Note>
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
          نوبت ثبت شد
        </Text>
        <div className="flex flex-col w-full px-4 bg-white rounded-xl">
          <Row label="برای" value={ticket.patient.name} delay={400} />
          {/* with how far it is: «سه‌شنبه ۲۶ آبان» alone sent testers counting the days */}
          <Row
            label="زمان نوبت"
            value={[tehranDayAndClockShort(book.from * 1000), tehranDaysAway(book.from * 1000, now)].filter(Boolean).join(' • ')}
            delay={450}
          />
          {book.ref_id && <Row label="کد پیگیری" value={digitsEnToFa(book.ref_id)} delay={500} />}
        </div>
        <div className={`w-full ${enterClass}`} style={after(600)}>
          {/* a center that asks for payment first: its factor, as the page does after «ثبت نوبت» (views/index.tsx) */}
          <Button block onClick={() => router.push(`/${book.requires_payment ? 'factor' : 'receipt'}/${book.center_id}/${book.book_id}`)}>
            {book.requires_payment ? 'پرداخت' : 'مشاهدهٔ رسید'}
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
    // said once and plainly: no turn this time; then the two ways on: the next opening and other doctors
    const nextOpening = ticket?.next_opening ?? window.next_opening;
    const nextAt = nextOpening ? Date.parse(nextOpening) : NaN;
    return (
      <div className="flex flex-col gap-5" data-testid="opening-queue-not_booked">
        <div
          className="flex flex-col items-center gap-4 p-5 text-center border rounded-2xl border-slate-200 bg-slate-50"
          aria-live="polite"
        >
          <ResultMark tone="ended" />
          <Text fontSize="xl" fontWeight="bold" className={enterClass} style={after(250)}>
            نوبت‌های این بار تمام شد
          </Text>
          <Text fontSize="sm" className={`leading-7 text-slate-700 ${enterClass}`} style={after(400)}>
            {`متأسفانه نوبتی برای ${ticket?.patient.name ?? 'شما'} ثبت نشد. لازم نیست منتظر بمانید.`}
          </Text>
          {Number.isFinite(nextAt) && (
            <div className={`flex flex-col w-full gap-1 p-4 bg-white border rounded-xl border-slate-100 ${enterClass}`} style={after(500)}>
              <Text fontSize="xs" className="text-slate-500">
                نوبت‌دهی بعدی
              </Text>
              <Text fontWeight="bold">{tehranDayAndClockShort(nextAt)}</Text>
              <Text fontSize="xs" className="leading-6 text-slate-600">
                {`صفحهٔ صف از ساعت ${tehranClockShort(nextAt - QUEUE_EARLY_CHOICE_MS)} باز می‌شود و می‌توانید بیمار را از قبل انتخاب کنید.`}
              </Text>
            </div>
          )}
        </div>
        {/* the way to a turn left over comes right under the answer: under the online doctors a tester did not find it */}
        <div className={enterClass} style={after(600)}>
          <Button variant="secondary" block onClick={() => queue.release()}>
            دیدن نوبت‌های خالی مانده
          </Button>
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

  // closed: entry is over and this account is not in the queue. Whatever is left after the queue opens the usual
  // way at result_at (the hook then hands the step back to the normal path): the page says only that, and when.
  const untilLeftover = resultAt - now;
  return (
    <div
      className={`flex flex-col gap-5 p-4 border rounded-2xl border-slate-200 bg-slate-50 ${enterClass}`}
      data-testid="opening-queue-closed"
    >
      {timeline}
      <div className="flex flex-col items-center gap-1 text-center">
        <Text fontSize="xl" fontWeight="bold">
          صف بسته شده است
        </Text>
        <Text fontSize="sm" className="leading-6 text-slate-700">
          {`اگر نوبتی خالی بماند، ساعت ${result} همین‌جا می‌توانید نوبت بگیرید.`}
        </Text>
      </div>
      <div className="flex flex-col items-center gap-3 p-4 text-center bg-white border rounded-xl border-slate-100" aria-live="polite">
        {untilLeftover > 0 ? (
          <>
            <Text fontSize="sm" fontWeight="semiBold" className="leading-6">
              {`تا ساعت ${result}`}
            </Text>
            <CountdownDigits size="md" value={formatUntil(untilLeftover)} label={`${formatLeft(untilLeftover)} تا ساعت ${result}`} />
          </>
        ) : (
          <>
            <Text fontSize="sm" fontWeight="semiBold" className="leading-6">
              نتیجه همین حالا می‌رسد…
            </Text>
            <Loading className="w-8 h-5 fill-primary" />
          </>
        )}
      </div>
      <ul className="flex flex-col gap-1">
        <Note>لازم نیست صفحه را تازه کنید.</Note>
      </ul>
      {toDoctor}
    </div>
  );
};

export default OpeningQueuePanel;
