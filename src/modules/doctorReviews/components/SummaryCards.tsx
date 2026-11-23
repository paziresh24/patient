import { parseSummaryOutput } from '../utils/summary';

const List = ({ items }: { items: string[] }) => (
  <ul className="list-disc space-y-1.5 pr-5 text-sm leading-7 text-slate-700">
    {items.map((item, index) => (
      <li key={index}>{item}</li>
    ))}
  </ul>
);

/** The legacy 30-day AI summary; doctors in the insights pilot see InsightsCards instead. Hidden until the AI returns something. */
export const SummaryCards = ({ output }: { output?: string }) => {
  const parsed = output ? parseSummaryOutput(output) : null;
  if (!parsed || (!parsed.positive.length && !parsed.negative.length)) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-bold text-slate-800">نکات مثبت و منفی نظرات ۳۰ روز اخیر:</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {parsed.positive.length > 0 && (
          <div className="space-y-2 rounded-xl bg-green-50 p-3">
            <h3 className="text-sm font-bold text-green-800">نکات مثبت</h3>
            <List items={parsed.positive} />
          </div>
        )}
        {parsed.negative.length > 0 && (
          <div className="space-y-2 rounded-xl bg-red-50 p-3">
            <h3 className="text-sm font-bold text-red-800">نکات منفی</h3>
            <List items={parsed.negative} />
          </div>
        )}
      </div>
      <p className="text-xs text-slate-500">ساخته شده با AI</p>
    </section>
  );
};
