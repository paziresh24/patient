import Button from '@/common/components/atom/button';
import { useSearch } from '@/modules/search/hooks/useSearch';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { reportFilterReady } from '@/modules/search/hooks/filterRollout';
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

// «نوبت برای چه کسی؟» (personal preview only): its own chunk, loaded when one of its pages is opened
const SearchInsurancePanel = dynamic<{
  onDone: () => void;
  onAdd?: () => void;
  onEdit: () => void;
  onEditPerson?: () => void;
  onEditBirth?: () => void;
}>(() => import('@/modules/visitPricePreview/searchPerson').then(m => m.SearchInsurancePanel));
const PersonInsuranceEditPanel = dynamic<{ onDone: () => void }>(() => import('@/modules/visitPricePreview/searchPerson').then(m => m.PersonInsuranceEditPanel));
const AddPersonPanel = dynamic<{ onDone: () => void }>(() => import('@/modules/visitPricePreview/searchPerson').then(m => m.AddPersonPanel));
const EditPersonPanel = dynamic<{ onDone: () => void }>(() => import('@/modules/visitPricePreview/searchPerson').then(m => m.EditPersonPanel));
const BirthEditPanel = dynamic<{ onDone: () => void }>(() => import('@/modules/visitPricePreview/searchPerson').then(m => m.BirthEditPanel));

/** Pages of the one filter sheet: the list itself, and the subpages that open inside it (never a sheet over a sheet). */
export type FilterSheetView = 'main' | 'category' | 'insurance' | 'person' | 'personEdit' | 'birthEdit' | 'insuranceEdit';

interface MobileFilterSheetProps {
  onClose: () => void;
  onRemoveAll: () => void;
  view: FilterSheetView;
  onView: (view: FilterSheetView) => void;
}

/**
 * The full «فیلترها» sheet: every section in one scrolling list. The specialty list and the insurance picker are PAGES of this same
 * sheet (the header shows a back arrow), never a sheet over a sheet.
 */
export const MobileFilterSheet = ({ onClose, onRemoveAll, view, onView }: MobileFilterSheetProps) => {
  // rollout measurement: this chunk loads on the first tap, so its first paint is the «how long did the sheet take» moment
  useEffect(() => reportFilterReady('sheet'), []);
  const { filters: backendFilters, total, isLoading } = useSearch();
  // while the keyboard is up for a list search, the bottom bar would sit on the few rows left above it
  const [searching, setSearching] = useState(false);
  const isSearchField = (el: EventTarget) => (el as HTMLElement).matches?.('input[type="search"]');

  // every page of the sheet (the list, the specialty picker, the insurance picker) opens at its top: the sheet body keeps the
  // scroll of the page before it otherwise. Done here, for this sheet only — the shared Modal is not touched.
  // (a layout effect: it runs before the specialty picker's own effect brings the chosen specialty into view)
  const top = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    for (let el: HTMLElement | null = top.current; el; el = el.parentElement) {
      if (el.scrollTop) el.scrollTop = 0;
    }
  }, [view]);

  if (view === 'category') {
    return (
      <div className="pb-10" data-testid="filter-sheet-category">
        <span ref={top} />
        <MobileCategories className="!max-h-full shadow-none !p-0" onClickSubCategory={() => onView('main')} modern />
      </div>
    );
  }
  if (view === 'insurance') {
    return (
      <div className="pb-4" data-testid="filter-sheet-insurance">
        <span ref={top} />
        <SearchInsurancePanel
          onDone={() => onView('main')}
          onAdd={() => onView('person')}
          onEdit={() => onView('insuranceEdit')}
          onEditPerson={() => onView('personEdit')}
          onEditBirth={() => onView('birthEdit')}
        />
      </div>
    );
  }
  if (view === 'insuranceEdit') {
    return (
      <div className="pb-4" data-testid="filter-sheet-insurance-edit">
        <span ref={top} />
        <PersonInsuranceEditPanel onDone={() => onView('insurance')} />
      </div>
    );
  }
  if (view === 'person') {
    return (
      <div className="pb-4" data-testid="filter-sheet-person">
        <span ref={top} />
        <AddPersonPanel onDone={() => onView('insurance')} />
      </div>
    );
  }
  if (view === 'personEdit') {
    return (
      <div className="pb-4" data-testid="filter-sheet-person-edit">
        <span ref={top} />
        <EditPersonPanel onDone={() => onView('insurance')} />
      </div>
    );
  }
  if (view === 'birthEdit') {
    return (
      <div className="pb-4" data-testid="filter-sheet-birth-edit">
        <span ref={top} />
        <BirthEditPanel onDone={() => onView('insurance')} />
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
      <span ref={top} />
      <PreviousFilters />
      <SelectedSummary />
      <div>
        {/* who the visit is for and their insurance, first (owner 2026-11-22) */}
        <InsuranceSection onOpen={() => onView('insurance')} />
        {/* same order as the chips row: «تخصص‌ها» first, then «مرتب‌سازی» (owner 2026-11-16) */}
        <SpecialtyRow onOpen={() => onView('category')} />
        <SortRowSection />
        {/* where: the neighbourhood, right after what (specialty) and how the list is ordered */}
        {radios.map((item: any) => (
          <CollapsibleListSection key={item.name} filter={item} icon={item.name === 'area' ? 'area' : undefined} />
        ))}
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
  useEffect(() => reportFilterReady('single'), []);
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
