import Button from '@/common/components/atom/button/button';
import TextField from '@/common/components/atom/textField';
import { FormEvent, useState } from 'react';
import { InsightsReport, sendInsightsAction } from '../api';

const TrendLine = ({ series }: { series: Array<[string, number]> }) => {
  const points = series.filter(item => Array.isArray(item) && typeof item[1] === 'number');
  if (points.length < 2) return null;
  const values = points.map(item => item[1]);
  const [w, h, pad] = [320, 50, 6];
  const min = Math.min(...values);
  const span = Math.max(Math.max(...values) - min, 0.5);
  // oldest month on the left, newest on the right (as a time axis reads, even in RTL)
  const x = (i: number) => pad + (i * (w - 2 * pad)) / (values.length - 1);
  const y = (v: number) => h - pad - ((v - min) / span) * (h - 2 * pad);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const last = values.length - 1;
  return (
    <div className="mt-5" dir="ltr">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-[50px] w-full" role="img" aria-label="روند میانگین امتیاز ماهانه">
        <path d={line} fill="none" stroke="#3861fb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <circle cx={x(last)} cy={y(values[last])} r="4" fill="#3861fb" />
      </svg>
      <div className="mt-2 flex justify-between text-[11px] text-slate-400">
        {points.map(([label], index) => (
          <span key={index}>{label}</span>
        ))}
      </div>
    </div>
  );
};

type Outcome = { ok: boolean; text: string } | null;

const TopicActions = () => {
  const [formOpen, setFormOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const ERROR = 'ارسال نشد؛ لطفاً چند لحظهٔ دیگر دوباره تلاش کنید.';

  const run = async (action: 'try' | 'reply', successText: string) => {
    setBusy(true);
    try {
      await sendInsightsAction(action, action === 'reply' ? text.trim() : undefined);
      setOutcome({ ok: true, text: successText });
      setFormOpen(false);
    } catch {
      setOutcome({ ok: false, text: ERROR });
    } finally {
      setBusy(false);
    }
  };

  if (outcome?.ok) {
    return <p role="status" className="mt-5 rounded-2xl bg-slate-50 p-4 text-[15px] leading-7 text-slate-700">{outcome.text}</p>;
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) void run('reply', 'ممنون از بازخوردتان؛ بررسی می‌کنیم و به شما برمی‌گردیم.');
  };

  return (
    <div className="space-y-3">
      {outcome && !outcome.ok && <p role="status" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{outcome.text}</p>}
      <div className="mt-5 flex items-center gap-2">
        <Button
          className="h-11 rounded-xl px-5 text-sm font-bold"
          loading={busy && !formOpen}
          disabled={busy}
          onClick={() => run('try', 'ممنون که به این موضوع اهمیت می‌دهید؛ مجدداً ۲ تا ۳ هفتهٔ آینده شرایط را بررسی می‌کنیم و به شما گزارش می‌دهیم.')}
        >
          امتحان می‌کنم
        </Button>
        <Button variant="text" className="h-11 px-4 text-sm font-medium text-primary" aria-expanded={formOpen} disabled={busy} onClick={() => { setFormOpen(value => !value); setOutcome(null); }}>
          توضیح دارم
        </Button>
      </div>
      {formOpen && (
        <form onSubmit={submit} className="space-y-2">
          <TextField multiLine className="min-h-[110px]" label="نظر یا توضیح شما" placeholder="هر چه دوست دارید برای ما بنویسید…" value={text} onChange={e => setText(e.target.value)} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" loading={busy} disabled={!text.trim() || busy}>
              ارسال
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => setFormOpen(false)}>
              انصراف
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};

/** «پیام راوی»: one card from the doctor's monthly report (pilot doctors only). Strengths are shown in the overview. */
export const InsightsCards = ({ report }: { report: InsightsReport }) => {
  const [hello] = (report.message ?? '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const topic = report.topics?.[0];
  const point = topic?.points?.find(item => item?.t);
  const headline = point?.t ?? hello;
  if (!headline) return null;
  const hasChart = (report.series ?? []).filter(item => typeof item?.[1] === 'number').length >= 2;

  return (
    <article className="rounded-3xl bg-white p-5 shadow-[0_12px_40px_rgba(23,23,23,0.08)]">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/5 text-primary" aria-hidden>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l1.8 5.4L19 9l-5.2 1.6L12 16l-1.8-5.4L5 9l5.2-1.6z" />
          </svg>
        </span>
        <p className="text-[13px] font-bold text-primary">پیام راوی</p>
        <p className="text-[13px] text-slate-400">· نظرهای ۳۰ روز اخیر</p>
      </div>
      <p className="mt-3 text-[19px] font-bold leading-8 text-slate-900">{headline}</p>
      {point?.q && <p className="mt-1 text-[15px] leading-7 text-slate-500">«{point.q}»</p>}
      {topic?.suggest && (
        <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-[15px] leading-8 text-slate-700">
          <b className="font-bold text-slate-900">قدم پیشنهادی:</b> {topic.suggest}
        </div>
      )}
      {hasChart && <TrendLine series={report.series!} />}
      {point && <TopicActions />}
    </article>
  );
};
