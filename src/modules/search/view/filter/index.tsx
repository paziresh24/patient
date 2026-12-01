import Skeleton from '@/common/components/atom/skeleton';
import useResponsive from '@/common/hooks/useResponsive';
import isEmpty from 'lodash/isEmpty';
import dynamic from 'next/dynamic';
import { useSearch } from '../../hooks/useSearch';
import { Fragment } from '@/common/fragment';
import { SearchInsuranceChip, useClientFlag, useVfRankToken } from '@/modules/visitPricePreview/visitPricePreview';
import { useVfRolloutActive } from '@/modules/visitPricePreview/vfRollout';
import { useFilterChange } from '../../hooks/useFilterChange';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useSearchRouting } from '../../hooks/useSearchRouting';
import { useSearchRouter } from '../../hooks/useSearchRouter';
import { useFilterSheetPreview } from '../../hooks/useFilterSheetPreview';
import { FilterErrorBoundary } from '../../components/filters/filterErrorBoundary';
const AdvancedSearch = dynamic(() => import('../../components/filters/advancedSearch'));
const Categories = dynamic(() => import('../../components/filters/categories'));
const SelectedFilters = dynamic(() => import('../../components/filters/selectedFilters'));
// redesigned desktop column: opt-in (?filter_sheet_navid=1) only, so nobody else downloads it
const DesktopFilterPanel = dynamic(() => import('../../components/filters/desktopFilterPanel'));

interface FilterProps {
  isLoading: boolean;
}

export const Filter = (props: FilterProps) => {
  const { isLoading } = props;
  const { isMobile } = useResponsive();
  const { filters, categories, selectedCategory, selectedSubCategory, searchCity } = useSearch();
  const { handleChange, removeFilter, filters: selectedFilters } = useFilterChange();
  const { changeRoute } = useSearchRouting();
  const {
    query: { params },
  } = useSearchRouter();
  const modernDesktop = useFilterSheetPreview();
  const showDesktopFilters = useFeatureIsOn('search::desktop-filters');
  const showDesktopCategories = useFeatureIsOn('search::desktop-categories');
  const showDesktopSelectedFilters = useFeatureIsOn('search::desktop-selected-filters');
  // The fee-liberation insurance/age picker is opt-in only: the owner's own token or a query in the vf rollout arm.
  const vfRankToken = useVfRankToken();
  const vfRolloutActive = useVfRolloutActive();
  const desktopInsOn = Boolean(vfRankToken) || vfRolloutActive;

  const handleRemoveFilter = (name: string, value: string) => {
    if (
      (name === 'sub_category' && value?.startsWith('exp-')) ||
      name === 'category' ||
      (name === 'text' && (params as string[])?.[1]?.startsWith('q-')) ||
      (name === 'result_type' && ['center', 'doctor'].includes((params as string[])?.[1]))
    ) {
      return handleRemoveAllFilters();
    }
    if (name === 'sub_category') {
      return removeFilter('expertise');
    }

    removeFilter(name);
  };

  const handleRemoveAllFilters = () => {
    changeRoute({ params: { city: searchCity?.en_slug }, overWrite: true });
  };

  return (
    // Clicks here are filters, not results — see isResultClick (Yara symptom offer).
    <div data-yara-ignore className="md:w-[23rem] md:min-w-[23rem] flex flex-col space-y-3">
      {modernDesktop ? null : (!isEmpty(selectedFilters) || isLoading) && !isMobile && showDesktopSelectedFilters ? (
        <Fragment
          name="FilterSelectedView"
          props={{
            selected: selectedFilters,
            categories,
            filters,
            onRemoveItem: (name: string, value: any) => handleRemoveFilter(name, value),
            onDelete: handleRemoveAllFilters,
          }}
        />
      ) : (
        (!isEmpty(selectedFilters) || isLoading) && !isMobile && !showDesktopSelectedFilters && <SelectedFilters isLoading={isLoading} />
      )}

      {!isMobile && isEmpty(selectedFilters) && isEmpty(filters) && (
        <Skeleton w="100%" h="42.2rem" rounded="lg" className="hidden md:block" />
      )}

      {!isMobile && (!isEmpty(selectedFilters) || !isEmpty(filters)) && (
        <>
          {showDesktopCategories ? (
            <div className="hidden md:flex">
              <Fragment
                name="FilterExpertiseView"
                props={{
                  items: categories,
                  selectedCategory: selectedCategory?.value,
                  selectedSubCategory: selectedSubCategory?.value,
                }}
              />
            </div>
          ) : (
            <>
              {!isMobile && !modernDesktop && desktopInsOn && (
                <div className="bg-white rounded-lg p-3 shadow-card flex flex-col gap-2" data-testid="desktop-vf-insurance-card">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">بیمه و سن مراجعه‌کننده</span>
                    <SearchInsuranceChip />
                  </div>
                </div>
              )}
              <Categories className="hidden md:flex" />
            </>
          )}
          {modernDesktop ? (
            // `hidden md:flex` like the old column: `isMobile` is false on the server and until hydration, so without it a phone
            // in the new arm got this whole desktop panel above the results for ~4 s, then lost it — the page jumped (CLS ~0.7)
            // and its LCP moved to the consult banner's picture (filter rollout runs 3 and 4, 2026-11-14)
            <div className="hidden md:flex w-full">
              <FilterErrorBoundary where="desktop_panel">
                <DesktopFilterPanel onRemoveAll={handleRemoveAllFilters} />
              </FilterErrorBoundary>
            </div>
          ) : showDesktopFilters ? (
            <div className="hidden md:flex">
              <Fragment
                name="FilterListView"
                props={{
                  items: filters,
                  onClick: (name: string, value: string) => handleChange(name, value),
                  selected: selectedFilters,
                }}
              />
            </div>
          ) : (
            <AdvancedSearch className="hidden md:flex" />
          )}
        </>
      )}
    </div>
  );
};

export default Filter;
