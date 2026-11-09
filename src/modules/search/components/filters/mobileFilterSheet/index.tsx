import Button from '@/common/components/atom/button';
import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import { useSearch } from '@/modules/search/hooks/useSearch';
import {
  DegreeSection,
  FreeturnSection,
  GenderSection,
  HANDLED_FILTERS,
  OtherFilterSection,
  ResultTypeSection,
  Section,
  SpecialtySection,
  TurnTypeSection,
  faNum,
} from './sections';

/** Title of the small sheet a top chip opens (the full filter list keeps the backend titles). */
export const singleFilterTitle = (name: string, backendFilters: any[] = []) => {
  if (name === 'category') return 'تخصص‌ها';
  if (name === 'freeturn') return 'اولین نوبت خالی';
  return backendFilters.find(f => f.name === name)?.title ?? 'فیلتر';
};

interface MobileFilterSheetProps {
  onClose: () => void;
  onRemoveAll: () => void;
}

/** The full «فیلترها» sheet: every section in one scrolling list (opened by the «فیلترها» chip only). */
export const MobileFilterSheet = ({ onClose, onRemoveAll }: MobileFilterSheetProps) => {
  const { filters: backendFilters, selectedCategory, total, isLoading } = useSearch();
  const { filters: selected } = useFilterChange();

  const others = (backendFilters ?? []).filter((f: any) => !HANDLED_FILTERS.includes(f.name) && ['radio', 'switch'].includes(f.type));
  const activeCount =
    [...HANDLED_FILTERS, ...others.map((f: any) => f.name)].filter(name => !!selected?.[name] && selected[name] !== 'all' && selected[name] !== 'false').length + (selectedCategory ? 1 : 0);

  return (
    <div className="flex flex-col pb-28" data-testid="mobile-filter-sheet">
      <div className="space-y-6">
        {activeCount > 0 && (
          <span className="inline-flex items-center gap-1.5 px-3 h-7 rounded-lg text-xs font-bold bg-[#EEF2FF] text-primary">{faNum(activeCount)} فیلتر فعال</span>
        )}
        <SpecialtySection />
        <ResultTypeSection />
        <GenderSection />
        <TurnTypeSection />
        <DegreeSection />
        <FreeturnSection />
        {others.length > 0 && (
          <Section id="others" title="سایر فیلترها">
            <div className="space-y-3">
              {others.map((item: any) => (
                <OtherFilterSection key={item.name} filter={item} />
              ))}
            </div>
          </Section>
        )}
      </div>

      <div className="fixed bottom-0 right-0 z-10 w-full flex gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200">
        <Button block loading={isLoading} onClick={onClose}>
          مشاهده {faNum(total ?? 0)} نتیجه
        </Button>
        <Button block variant="secondary" onClick={onRemoveAll}>
          حذف تمام فیلترها
        </Button>
      </div>
    </div>
  );
};

/** What a top chip (جنسیت، نوع نتایج، تخصص، …) opens: only that filter, in a small bottom sheet; a choice applies and closes it. */
export const MobileFilterSingle = ({ name, onClose }: { name: string; onClose: () => void }) => {
  const { filters: backendFilters } = useSearch();
  const common = { onDone: onClose, hideTitle: true };

  if (name === 'category') return <SpecialtySection {...common} />;
  if (name === 'result_type') return <ResultTypeSection {...common} />;
  if (name === 'gender') return <GenderSection {...common} />;
  if (name === 'turn_type') return <TurnTypeSection {...common} />;
  if (name === 'degree') return <DegreeSection {...common} />;
  if (name === 'freeturn') return <FreeturnSection {...common} />;
  const other = (backendFilters ?? []).find((f: any) => f.name === name);
  return other ? <OtherFilterSection filter={other} onDone={onClose} /> : null;
};

export default MobileFilterSheet;
