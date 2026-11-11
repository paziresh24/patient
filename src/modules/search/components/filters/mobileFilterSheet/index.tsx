import Button from '@/common/components/atom/button';
import { useSearch } from '@/modules/search/hooks/useSearch';
import {
  CollapsibleListSection,
  DegreeSection,
  FreeturnSection,
  GenderSection,
  HANDLED_FILTERS,
  InsuranceSection,
  OtherFilterSection,
  ResultTypeSection,
  SelectedSummary,
  SortPillsSection,
  SortSection,
  SpecialtyRow,
  TurnTypeSection,
  faNum,
} from './sections';

export { singleFilterTitle } from './singleFilterTitle';

interface MobileFilterSheetProps {
  onClose: () => void;
  onRemoveAll: () => void;
  /** the «تخصص‌ها» row opens the specialty list, as before */
  onOpenSpecialty: () => void;
}

/** The full «فیلترها» sheet: every section in one scrolling list (opened by the «فیلترها» chip only). */
export const MobileFilterSheet = ({ onClose, onRemoveAll, onOpenSpecialty }: MobileFilterSheetProps) => {
  const { filters: backendFilters, total, isLoading } = useSearch();

  const others = (backendFilters ?? []).filter((f: any) => !HANDLED_FILTERS.includes(f.name) && ['radio', 'switch'].includes(f.type));
  const radios = others.filter((f: any) => f.type === 'radio');
  const switches = others.filter((f: any) => f.type !== 'radio');

  return (
    <div className="flex flex-col pb-28" data-testid="mobile-filter-sheet">
      <SelectedSummary />
      <div>
        <SortPillsSection />
        <InsuranceSection />
        <SpecialtyRow onOpen={onOpenSpecialty} />
        <GenderSection />
        <TurnTypeSection />
        <DegreeSection />
        <FreeturnSection />
        {radios.map((item: any) => (
          <CollapsibleListSection key={item.name} filter={item} icon={item.name === 'area' ? 'area' : undefined} />
        ))}
        <ResultTypeSection />
        {switches.length > 0 && (
          <section className="pt-2 border-t border-slate-100 divide-y divide-slate-100">
            {switches.map((item: any) => (
              <OtherFilterSection key={item.name} filter={item} />
            ))}
          </section>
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

  if (name === 'sortBy') return <SortSection {...common} />;
  if (name === 'result_type') return <ResultTypeSection {...common} />;
  if (name === 'gender') return <GenderSection {...common} />;
  if (name === 'turn_type') return <TurnTypeSection {...common} />;
  if (name === 'degree') return <DegreeSection {...common} />;
  if (name === 'freeturn') return <FreeturnSection {...common} />;
  const other = (backendFilters ?? []).find((f: any) => f.name === name);
  return other ? <OtherFilterSection filter={other} onDone={onClose} /> : null;
};

export default MobileFilterSheet;
