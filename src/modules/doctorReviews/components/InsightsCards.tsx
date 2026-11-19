import Button from '@/common/components/atom/button/button';
import TextField from '@/common/components/atom/textField';
import { FormEvent, useState } from 'react';
import { InsightsReport, sendInsightsAction } from '../api';
import { toFaDigits } from '../utils/format';

const Card = ({ title, tone, children }: { title: string; tone: 'blue' | 'green' | 'amber'; children: React.ReactNode }) => {
  const dot = { blue: 'bg-blue-500', green: 'bg-green-500', amber: 'bg-amber-500' }[tone];
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden />
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
      </div>
      {children}
    </section>
  );
};

const TrendChart = ({ series }: { series: Array<[string, number]> }) => {
  const points = series.filter(item => Array.isArray(item) && typeof item[1] === 'number');
  if (points.length < 2) return null;
  const values = points.map(item => item[1]);
  const [w, h, px, pt, pb] = [380, 150, 26, 28, 26];
  const min = Math.min(Math.floor(Math.min(...values) * 2) / 2, 4.5);
  const max = 5;
  const x = (i: number) => px + (i * (w - 2 * px)) / (values.length - 1);
  const y = (v: number) => h - pb - ((v - min) / (max - min)) * (h - pt - pb);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const best = values.indexOf(Math.max(...values));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="روند میانگین امتیاز ماهانه" className="w-full">
      <path d={line} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {values.map((v, i) => (
        <g key={i}>
          {i === best ? (
            <>
              <circle cx={x(i)} cy={y(v)} r="7" fill="#fff" stroke="#168a45" strokeWidth="3" />
              <text x={x(i)} y={y(v) - 12} fontSize="14" fontWeight="800" textAnchor="middle" fill="#168a45">
                {toFaDigits(String(v).replace('.', '٫'))}
              </text>
            </>
          ) : (
            <circle cx={x(i)} cy={y(v)} r="3.5" fill="#fff" stroke="#2563eb" strokeWidth="2" />
          )}
          <text x={x(i)} y={h - 6} fontSize="12" textAnchor="middle" fill="#6e7481">
            {points[i][0]}
          </text>
        </g>
      ))}
    </svg>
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
    return <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{outcome.text}</p>;
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) void run('reply', 'ممنون از بازخوردتان؛ بررسی می‌کنیم و به شما برمی‌گردیم.');
  };

  return (
    <div className="space-y-3">
      {outcome && !outcome.ok && <p role="status" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{outcome.text}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          loading={busy && !formOpen}
          disabled={busy}
          onClick={() => run('try', 'ممنون که به این موضوع اهمیت می‌دهید؛ مجدداً ۲ تا ۳ هفتهٔ آینده شرایط را بررسی می‌کنیم و به شما گزارش می‌دهیم.')}
        >
          امتحان می‌کنم
        </Button>
        <Button size="sm" variant="secondary" aria-expanded={formOpen} disabled={busy} onClick={() => { setFormOpen(value => !value); setOutcome(null); }}>
          پاسخ / توضیح من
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

/** «پیام راوی»: personalised monthly report, only for doctors inside the pilot. */
export const InsightsCards = ({ report }: { report: InsightsReport }) => {
  const [hello, ...body] = report.message.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  if (!hello) return null;
  const strengths = (report.strengths ?? []).filter(Boolean);
  const hasChart = (report.series ?? []).filter(item => typeof item?.[1] === 'number').length >= 2;
  const topic = report.topics?.[0];
  const points = topic?.points ?? [];

  return (
    <div className="space-y-3">
      <Card title="پیام راوی برای شما" tone="blue">
        <p className="text-sm font-semibold leading-7 text-slate-800">{hello}</p>
        {body.map((paragraph, index) => (
          <p key={index} className="text-sm leading-7 text-slate-700">{paragraph}</p>
        ))}
      </Card>

      {(strengths.length > 0 || hasChart) && (
        <Card title="نقاط قوت شما از نگاه بیماران" tone="green">
          {strengths.length > 0 && (
            <ul className="space-y-2">
              {strengths.map((item, index) => (
                <li key={index} className="flex gap-2 text-sm leading-7 text-slate-700">
                  <span className="text-green-600" aria-hidden>✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
          {hasChart && (
            <div className="space-y-1">
              <p className="text-xs text-slate-500">میانگین امتیاز در ۶ ماه اخیر</p>
              <TrendChart series={report.series!} />
            </div>
          )}
        </Card>
      )}

      {topic && points.length > 0 && (
        <Card title="نکات بازخورد بیماران" tone="amber">
          <ol className="space-y-3">
            {points.map((point, index) => (
              <li key={index} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">{toFaDigits(index + 1)}</span>
                <div className="space-y-1">
                  <p className="text-sm font-semibold leading-7 text-slate-800">{point.t}</p>
                  {point.q && <p className="text-xs leading-6 text-slate-500">«{point.q}»</p>}
                </div>
              </li>
            ))}
          </ol>
          {topic.suggest && (
            <div className="rounded-xl bg-amber-50 p-3">
              <p className="text-xs font-bold text-amber-800">قدم پیشنهادی</p>
              <p className="mt-1 text-sm leading-7 text-slate-700">{topic.suggest}</p>
            </div>
          )}
          <TopicActions />
        </Card>
      )}
    </div>
  );
};
