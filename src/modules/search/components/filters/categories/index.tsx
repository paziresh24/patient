import { MenuItem, MenuList } from '@/common/components/atom/menu';
import { useSearch } from '@/modules/search/hooks/useSearch';
import classNames from '@/common/utils/classNames';
import isEmpty from 'lodash/isEmpty';
import { Fragment, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchRouting } from '@/modules/search/hooks/useSearchRouting';
import { useFilterSheetPreview } from '@/modules/search/hooks/useFilterSheetPreview';

/**
 * Redesigned desktop specialty card (only with ?filter_sheet_navid=1). Before, only the chosen specialty and its sub-specialties
 * were listed and there was no way to pick another one here: now the chosen specialty is a chip you can take off (×), and
 * «تغییر تخصص» opens the list of all specialties.
 */
const ModernCategories = ({ className }: { className?: string }) => {
  const { categories, selectedCategory, selectedSubCategory, searchCity } = useSearch();
  const { changeRoute } = useSearchRouting();
  const [all, setAll] = useState(false);
  const showAll = all || !selectedCategory?.value;
  const chosen = categories?.find(c => c.value === selectedCategory?.value);

  const removeSpecialty = () => changeRoute({ params: { city: searchCity?.en_slug }, overWrite: true });

  return (
    <div className={classNames('w-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]', className)} data-testid="modern-categories">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold text-[#222]">تخصص</h2>
        {selectedCategory?.value && (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll(a => !a)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-primary transition-colors hover:bg-[#EEF2FF]"
          >
            {all ? 'بستن' : 'تغییر تخصص'}
            <ChevronDown size={14} strokeWidth={2.2} className={classNames('transition-transform', all && 'rotate-180')} aria-hidden />
          </button>
        )}
      </div>

      {selectedCategory?.value && (
        <span className="mb-3 inline-flex h-[34px] items-center gap-2 rounded-xl border border-primary bg-[#EEF2FF] ps-3 pe-2 text-sm font-bold text-primary">
          {selectedSubCategory?.title ?? chosen?.title ?? selectedCategory.title}
          <button
            type="button"
            aria-label="حذف تخصص"
            onClick={removeSpecialty}
            className="relative flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 active:bg-primary/25 after:absolute after:-inset-2 after:content-['']"
          >
            <X size={11} strokeWidth={2.4} aria-hidden />
          </button>
        </span>
      )}

      {showAll ? (
        <ul className="scrollBar max-h-[19rem] overflow-y-auto" data-testid="all-specialties">
          {categories?.map(item => {
            const active = selectedCategory?.value === item.value;
            return (
              <li key={item.value}>
                <Link
                  href={item.url}
                  prefetch={false}
                  shallow
                  scroll
                  className={classNames('flex items-center justify-between rounded-lg px-2 py-2 text-sm transition-colors hover:bg-slate-50', active ? 'font-bold text-primary' : 'font-medium text-slate-800')}
                >
                  {item.title}
                  {active && <Check size={15} strokeWidth={2.4} aria-hidden />}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        !!chosen?.sub_categories?.length && (
          <ul className="scrollBar max-h-[19rem] overflow-y-auto border-r-2 border-solid border-slate-200 pr-3" data-testid="sub-specialties">
            {chosen.sub_categories.map(sub => (
              <li key={sub.value}>
                <Link
                  href={sub.url}
                  prefetch={false}
                  shallow
                  scroll
                  className={classNames('flex items-center rounded-lg px-2 py-2 text-sm transition-colors hover:bg-slate-50', selectedSubCategory?.value === sub.value ? 'font-bold text-primary' : 'font-medium text-slate-800')}
                >
                  {sub.title}
                </Link>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
};


export const Categories = ({ className }: { className?: string }) => {
  const { categories, selectedCategory, selectedSubCategory } = useSearch();
  const modern = useFilterSheetPreview();

  if (isEmpty(categories)) return null;
  if (modern) return <ModernCategories className={className} />;
  return (
    <div className={classNames('flex-col p-5 space-y-3 bg-white rounded-lg shadow-card max-h-[24rem]', className)}>
      <MenuList className="overflow-auto scrollBar">
        {categories?.map(
          item =>
            (selectedCategory?.value === item.value || !selectedCategory?.value) && (
              <Fragment key={item.title}>
                <MenuItem
                  name={item.title}
                  link={item.url}
                  className={classNames({
                    'text-primary hidden md:flex sticky top-0 !bg-white z-10 !font-extrabold': selectedCategory?.value === item.value,
                  })}
                  shallow
                  scroll
                />
                {item.sub_categories && selectedCategory?.value === item.value && (
                  <div className="pr-3 border-r-2 border-solid border-slate-200">
                    {item.sub_categories.map(sub => (
                      <MenuItem
                        key={sub.title}
                        name={sub.title}
                        link={sub.url}
                        className={classNames({
                          'text-primary': selectedSubCategory?.value === sub.value,
                        })}
                        shallow
                        scroll
                      />
                    ))}
                  </div>
                )}
              </Fragment>
            ),
        )}
      </MenuList>
    </div>
  );
};

export default Categories;
