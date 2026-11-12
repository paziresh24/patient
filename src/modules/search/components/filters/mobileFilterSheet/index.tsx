import Button from '@/common/components/atom/button';
import { Category, useSearch } from '@/modules/search/hooks/useSearch';
import { SearchInsurancePanel } from '@/modules/visitPricePreview/visitPricePreview';
import { useState } from 'react';
import MobileCategories from '../mobileCategories';
import {
  CollapsibleListSection,
  DegreeSection,
  FreeturnSection,
  GenderSection,
  HANDLED_FILTERS,
  InsuranceSection,
  OtherFilterSection,
  PreviousFilters,
  ResultTypeSection,
  SelectedSummary,
  SortRowSection,
  SortSection,
  SpecialtyRow,
  TurnTypeSection,
  faNum,
} from './sections';

export { singleFilterTitle } from './singleFilterTitle';

/** Pages of the one filter sheet: the list itself, and the two pickers that used to open as a second sheet on top of it. */
export type FilterSheetView = 'main' | 'category' | 'insurance';

interface MobileFilterSheetProps {
  onClose: () => void;
  onRemoveAll: () => void;
  view: FilterSheetView;
  onView: (view: FilterSheetView) => void;
  /** specialty page: the specialty whose sub-specialties are listed (undefined = all specialties); the sheet's header owns the back */
  subCategory?: Category;
  onSubCategory?: (category?: Category) => void;
}

/**
 * The full «فیلترها» sheet: every section in one scrolling list. The specialty list and the insurance picker are PAGES of this same
 * sheet (the header shows a back arrow), never a sheet over a sheet.
 */
export const MobileFilterSheet = ({ onClose, onRemoveAll, view, onView, subCategory, onSubCategory }: MobileFilterSheetProps) => {
  const { filters: backendFilters, total, isLoading } = useSearch();
  // while the keyboard is up for a list search, the bottom bar would sit on the few rows left above it
  const [searching, setSearching] = useState(false);
  const isSearchField = (el: EventTarget) => (el as HTMLElement).matches?.('input[type="search"]');

  if (view === 'category') {
    return (
      <div className="pb-10" data-testid="filter-sheet-category">
        <MobileCategories className="!max-h-full shadow-none !p-0" onClickSubCategory={() => onView('main')} modern sub={subCategory} onSub={onSubCategory} />
      </div>
    );
  }
  if (view === 'insurance') {
    return (
      <div className="pb-4" data-testid="filter-sheet-insurance">
        <SearchInsurancePanel onDone={() => onView('main')} />
      </div>
    );
  }

  const others = (backendFilters ?? []).filter((f: any) => !HANDLED_FILTERS.includes(f.name) && ['radio', 'switch'].includes(f.type));
  const radios = others.filter((f: any) => f.type === 'radio');
  const switches = others.filter((f: any) => f.type !== 'radio');

  return (
    <div
      className="flex flex-col pb-28"
      data-testid="mobile-filter-sheet"
      onFocusCapture={e => isSearchField(e.target) && setSearching(true)}
      onBlurCapture={e => isSearchField(e.target) && setSearching(false)}
    >
      <PreviousFilters />
      <SelectedSummary />
      <div>
        <SortRowSection />
        <SpecialtyRow onOpen={() => onView('category')} />
        {/* where: right after what (specialty) — the neighbourhood is the next thing a patient narrows by */}
        {radios.map((item: any) => (
          <CollapsibleListSection key={item.name} filter={item} icon={item.name === 'area' ? 'area' : undefined} />
        ))}
        <InsuranceSection onOpen={() => onView('insurance')} />
        <GenderSection />
        <TurnTypeSection />
        <DegreeSection />
        <FreeturnSection />
        <ResultTypeSection />
        {switches.length > 0 && (
          <section className="pt-2 border-t border-slate-100 divide-y divide-slate-100">
            {switches.map((item: any) => (
              <OtherFilterSection key={item.name} filter={item} />
            ))}
          </section>
        )}
      </div>

      {!searching && (
        <div className="fixed bottom-0 right-0 z-10 w-full flex gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200">
          <Button block loading={isLoading} onClick={onClose}>
            مشاهده {faNum(total ?? 0)} نتیجه
          </Button>
          <Button block variant="secondary" onClick={onRemoveAll}>
            حذف تمام فیلترها
          </Button>
        </div>
      )}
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
