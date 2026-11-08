import { SearchInsuranceChip } from '@/modules/visitPricePreview/visitPricePreview';
import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import { useSearch } from '@/modules/search/hooks/useSearch';
import { Fragment } from '@/common/fragment';
import { addCommas } from '@persian-tools/persian-tools';
import { useSearchRouting } from '@/modules/search/hooks/useSearchRouting';

export const MobileToolbar = () => {
  const { orderItems, categories, filters, total, searchCity, isLoading, isLanding } = useSearch();
  const { handleChange, removeFilter, filters: selectedFilters } = useFilterChange();
  const { changeRoute } = useSearchRouting();

  const handleRemoveAllFilters = () => {
    changeRoute({ params: { city: searchCity?.en_slug }, overWrite: true });
  };
  return (
    <div className="md:hidden w-full flex items-center">
      {/* opt-in visit-price preview only (renders nothing otherwise): the viewer's insurance, in this same row */}
      <span className="contents [&>button]:ms-3">
        <SearchInsuranceChip />
      </span>
      <div className="flex-1 min-w-0">
      <Fragment
        name="FilterRow"
        props={{
          items: {
            categories: categories,
            filters,
            order_items: orderItems,
            selected_filters: selectedFilters,
          },
          onClick: (name: string, value: string) => handleChange(name, value),
          onDelete: (name: string) => removeFilter(name),
          selectedSort: selectedFilters?.['sortBy'],
          countOfFilters: addCommas(total),
          onRemoveAllFilters: () => handleRemoveAllFilters(),
          isLoadingFilters: isLoading,
          searchCity: searchCity,
          isLanding: isLanding,
        }}
      />
      </div>
    </div>
  );
};

export default MobileToolbar;

