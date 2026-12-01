import { SlidersHorizontal } from 'lucide-react';
import { useSearch } from '@/modules/search/hooks/useSearch';
import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import { useRememberFilters } from '@/modules/search/hooks/previousFilters';
import { SearchInsuranceChip, useVfRankToken } from '@/modules/visitPricePreview/visitPricePreview';
import { useVfRolloutActive } from '@/modules/visitPricePreview/vfRollout';
import {
  CollapsibleListSection,
  DegreeSection,
  GenderSection,
  HANDLED_FILTERS,
  OtherFilterSection,
  PreviousFilters,
  ResultTypeSection,
  SelectedSummary,
  TurnTypeSection,
  faNum,
} from '../mobileFilterSheet/sections';

/** Filters that can be taken off with «حذف همه» without touching the specialty / city (those are path parts, not filters). */
const COUNTED = ['result_type', 'gender', 'turn_type', 'degree', 'freeturn'];

/**
 * Insurance + age of the person the visit is for. Visible only inside the VF rollout arm (owner token or `?vf_arm=1`),
 * so this panel's own visitors are never shown a picker that their ranking does not use.
 */
const VfInsuranceCard = () => {
  const token = useVfRankToken();
  const rollout = useVfRolloutActive();
  if (!token && !rollout) return null;
  return (
    <div className="mb-4 rounded-xl border border-slate-200/80 bg-white p-3" data-testid="desktop-vf-insurance-card">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">بیمه و سن مراجعه‌کننده</span>
        <SearchInsuranceChip modern />
      </div>
    </div>
  );
};

/**
 * Redesigned desktop filter column (only with ?filter_sheet_navid=1): ONE quiet card instead of a stack of plain radio lists.
 * It reuses the mobile sheet's sections, so the two look and behave the same: choices are pills, a chosen pill is tapped again
 * to take it off, switches are rows, the long neighbourhood list is folded. Same filters, same URLs, same API.
 */export const DesktopFilterPanel = ({ onRemoveAll }: { onRemoveAll: () => void }) => {
  const { filters: backendFilters, total } = useSearch();
  const { filters: selected } = useFilterChange();
  useRememberFilters(true);

  const others = (backendFilters ?? []).filter((f: any) => !HANDLED_FILTERS.includes(f.name) && ['radio', 'switch'].includes(f.type));
  const radios = others.filter((f: any) => f.type === 'radio');
  const switches = others.filter((f: any) => f.type !== 'radio');

  const chosen = [
    ...COUNTED.filter(n => !!selected?.[n] && selected[n] !== 'all'),
    ...others.filter((f: any) => (f.type === 'switch' ? selected?.[f.name] === 'true' : !!selected?.[f.name])).map((f: any) => f.name),
  ].length;

  return (
    <aside
      data-testid="desktop-filter-panel"
      className="w-full rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    >
      <header className="mb-5 flex items-center justify-between">
        <h2 className="inline-flex items-center gap-2 text-base font-bold text-[#222]">
          <SlidersHorizontal size={19} strokeWidth={1.5} className="text-[#3d4651]" aria-hidden />
          فیلترها
          {chosen > 0 && (
            <span className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-bold inline-flex items-center justify-center">{faNum(chosen)}</span>
          )}
        </h2>
        {chosen > 0 && (
          <button type="button" onClick={onRemoveAll} className="rounded-lg px-2 py-1 text-xs font-bold text-red-600 transition-colors hover:bg-red-50 active:bg-red-100">
            حذف همه
          </button>
        )}
      </header>
      <PreviousFilters />
      <SelectedSummary />
      {/* VF rollout (fee liberation): insurance/age of the visitor. Rendered only inside the rollout arm (`?vf_arm=1` / vf_rank
          token) — the panel itself is Navid's redesign and stays untouched for its own visitors. */}
      <VfInsuranceCard />
      <div>
        {radios.map((item: any) => (
          <CollapsibleListSection key={item.name} filter={item} icon={item.name === 'area' ? 'area' : undefined} />
        ))}
        <GenderSection />
        <TurnTypeSection />
        <DegreeSection />
        <ResultTypeSection />
        {switches.length > 0 && (
          <section className="pt-2 border-t border-slate-100 divide-y divide-slate-100">
            {switches.map((item: any) => (
              <OtherFilterSection key={item.name} filter={item} />
            ))}
          </section>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-slate-400">{faNum(total ?? 0)} نتیجه</p>
    </aside>
  );
};

export default DesktopFilterPanel;
