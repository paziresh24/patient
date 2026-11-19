import Button from '@/common/components/atom/button/button';
import Loading from '@/common/components/atom/loading';
import { parseSummaryOutput } from '../utils/summary';

const List = ({ items }: { items: string[] }) =>
  items.length ? (
    <ul className="list-disc space-y-1.5 pr-5 text-sm leading-7 text-slate-700">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-slate-500">موردی ثبت نشده است.</p>
  );

interface SummaryCardsProps {
  output?: string;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

/** The legacy 30-day AI summary; doctors in the insights pilot see InsightsCards instead. */
export const SummaryCards = ({ output, isLoading, isError, onRetry }: SummaryCardsProps) => {
  const parsed = output ? parseSummaryOutput(output) : null;
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4" aria-live="polite">
      <h2 className="text-sm font-bold text-slate-800">نکات مثبت و منفی نظرات ۳۰ روز اخیر:</h2>
      {isLoading && (
        <div className="flex items-center gap-2 py-4 text-sm text-slate-500">
          <Loading />
          <span>در حال خلاصه‌سازی...</span>
        </div>
      )}
      {isError && (
        <div className="space-y-3 py-2">
          <p className="text-sm text-slate-500">خلاصه‌سازی در دسترس نیست. لطفاً دوباره تلاش کنید.</p>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            درخواست مجدد
          </Button>
        </div>
      )}
      {parsed && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2 rounded-xl bg-green-50 p-3">
              <h3 className="text-sm font-bold text-green-800">نکات مثبت</h3>
              <List items={parsed.positive} />
            </div>
            <div className="space-y-2 rounded-xl bg-red-50 p-3">
              <h3 className="text-sm font-bold text-red-800">نکات منفی</h3>
              <List items={parsed.negative} />
            </div>
          </div>
          <p className="text-xs text-slate-500">ساخته شده با AI</p>
        </>
      )}
    </section>
  );
};
