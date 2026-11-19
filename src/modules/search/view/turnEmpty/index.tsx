import Text from '@/common/components/atom/text';
import { ReactNode, useEffect } from 'react';
import { trackFilter } from '../../hooks/filterRollout';
import { NEAREST_SORT, nearestTurnsQuery, turnEmptyTitle, turnFilterOf } from '../../hooks/useNearestTurns';
import { useSearchRouter } from '../../hooks/useSearchRouter';
import { useSearchRouting } from '../../hooks/useSearchRouting';

const faNum = (n: number) => n.toLocaleString('fa-IR');

/**
 * «امروز» / «تا فردا» emptied the list although the specialty has doctors here: say so, and show the nearest free turns
 * (the list itself is passed in as children — the same result cards as everywhere).
 */
export const TurnEmptyState = ({ shown, total, children }: { shown: number; total: number; children: ReactNode }) => {
  const {
    query: { params: _params, ...query },
  } = useSearchRouter();
  const { changeRoute } = useSearchRouting();
  const freeturn = turnFilterOf(query);

  // rollout measurement only (nothing is sent for a visitor outside it)
  useEffect(() => trackFilter('turn_empty_fallback', { freeturn, shown, total }), [freeturn, shown, total]);

  if (!freeturn) return null;

  // one route change: «زمان نوبت» off and the nearest-turn order on — exactly the list shown here, now with its paging and filters
  const seeAll = () => {
    trackFilter('turn_empty_see_all', { freeturn, total });
    changeRoute({ query: nearestTurnsQuery(query), previousQueries: false });
  };

  return (
    <div data-testid="turn-empty" className="flex flex-col w-full space-y-3">
      <section className="flex flex-col w-full p-4 space-y-1 bg-white rounded-lg">
        <Text as="p" fontWeight="bold">
          {turnEmptyTitle(freeturn)}
        </Text>
        <Text as="p" fontSize="sm" className="text-slate-500">
          {total > shown ? `نزدیک‌ترین نوبت‌های خالی را ببینید (${faNum(shown)} از ${faNum(total)}):` : 'نزدیک‌ترین نوبت‌های خالی این‌هاست:'}
        </Text>
      </section>
      {children}
      {total > shown && (
        <button
          type="button"
          onClick={seeAll}
          data-sort={NEAREST_SORT}
          className="inline-flex items-center justify-center w-full min-h-[44px] px-5 text-sm font-medium bg-white border rounded-lg border-primary text-primary"
        >
          دیدن همهٔ {faNum(total)} نتیجه با نزدیک‌ترین نوبت
        </button>
      )}
    </div>
  );
};

export default TurnEmptyState;
