import Divider from '@/common/components/atom/divider';
import { MenuItem, MenuList } from '@/common/components/atom/menu';
import ChevronIcon from '@/common/components/icons/chevron';
import { Category, useSearch } from '@/modules/search/hooks/useSearch';
import classNames from '@/common/utils/classNames';
import Link from 'next/link';
import { getSpecialtyIcon } from '@/modules/search/functions/specialtyIcon';
import { Fragment, useState } from 'react';

const Chevron = ({ dir }: { dir: 'left' | 'right' }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden className={classNames('shrink-0 text-slate-400', dir === 'right' && 'rotate-180')}>
    <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The specialty's curated picture (same files as the search landing); a quiet placeholder where a group has none, so rows stay aligned. */
const SpecialtyImage = ({ url }: { url?: string }) => {
  const src = getSpecialtyIcon(url);
  return (
    <span aria-hidden className="w-9 h-9 shrink-0 flex items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="w-8 h-8 object-contain" />}
    </span>
  );
};

/** Redesigned look of the same two-step list (specialties → its sub-specialties); links and state are unchanged. */
interface SubLevel {
  /** the specialty whose sub-specialties are shown; undefined = the list of all specialties */
  sub?: Category;
  onSub?: (category?: Category) => void;
}

/**
 * With `onSub` the level (all specialties ↔ one specialty's list) is owned by the parent, which shows ONE back arrow for it in its
 * own header — so the list draws no «بازگشت به تخصص ها» of its own (two backs side by side sent people out of the sheet).
 */
const ModernCategories = ({ className, onClickSubCategory, sub, onSub }: { className?: string; onClickSubCategory?: () => void } & SubLevel) => {
  const { categories, selectedCategory, selectedSubCategory } = useSearch();
  const [ownSub, setOwnSub] = useState<Category | undefined>(selectedCategory);
  const showSubCategory = onSub ? sub : ownSub;
  const setShowSubCategory = onSub ?? setOwnSub;
  const row = 'w-full px-1 h-[56px] flex items-center justify-between gap-3 text-right active:bg-slate-50';

  return (
    <div className={classNames('bg-white', className)}>
      {!showSubCategory && (
        <ul className="divide-y divide-slate-100">
          {categories?.map(item => (
            <li key={item.title}>
              <button type="button" onClick={() => setShowSubCategory(item ?? [])} className={classNames(row, selectedCategory?.value === item.value && 'bg-[#F5F7FF]')}>
                <span className="flex items-center gap-3 min-w-0">
                  <SpecialtyImage url={item.url} />
                  <span className={classNames('text-sm', selectedCategory?.value === item.value ? 'font-bold text-primary' : 'font-medium text-slate-800')}>{item.title}</span>
                </span>
                <Chevron dir="left" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {showSubCategory && (
        <div className="space-y-3">
          {!onSub && (
            <button type="button" onClick={() => setShowSubCategory(undefined)} className="flex items-center gap-1.5 text-sm font-bold text-primary px-1 h-9">
              <Chevron dir="right" />
              بازگشت به تخصص ها
            </button>
          )}
          <ul className="divide-y divide-slate-100">
            {showSubCategory.sub_categories?.map(sub => (
              <li key={sub.title}>
                <Link href={sub.url} prefetch={false} shallow onClick={() => onClickSubCategory && onClickSubCategory()} className={classNames(row, selectedSubCategory?.value === sub.value && 'bg-[#EEF2FF]')}>
                  <span className={classNames('text-sm', selectedSubCategory?.value === sub.value ? 'font-bold text-primary' : 'font-medium text-slate-800')}>{sub.title}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={showSubCategory.url ?? '#'}
            prefetch={false}
            shallow
            onClick={() => onClickSubCategory && onClickSubCategory()}
            className="flex items-center justify-center h-12 rounded-xl bg-[#EEF2FF] text-primary text-sm font-bold active:bg-[#E1E8FF]"
          >
            <span className="inline-flex items-center gap-2">
              <SpecialtyImage url={showSubCategory.url} />
              همه تخصص های {showSubCategory.title}
            </span>
          </Link>
        </div>
      )}
    </div>
  );
};

export const MobileCategories = ({ className, onClickSubCategory, modern, sub, onSub }: { className?: string; onClickSubCategory?: () => void; modern?: boolean } & SubLevel) => {
  if (modern) return <ModernCategories className={className} onClickSubCategory={onClickSubCategory} sub={sub} onSub={onSub} />;
  return <LegacyCategories className={className} onClickSubCategory={onClickSubCategory} />;
};

const LegacyCategories = ({ className, onClickSubCategory }: { className?: string; onClickSubCategory?: () => void }) => {
  const { categories, selectedCategory, selectedSubCategory } = useSearch();
  const [showSubCategory, setShowSubCategory] = useState<Category | undefined>(selectedCategory);

  return (
    <div className={classNames('flex-col p-5 space-y-3 bg-white rounded-lg shadow-card max-h-[24rem]', className)}>
      <MenuList className="overflow-auto scrollBar">
        {showSubCategory && (
          <MenuItem
            name="بازگشت به تخصص ها"
            icon={<ChevronIcon dir="right" />}
            className="mb-3"
            onClick={() => setShowSubCategory(undefined)}
          />
        )}

        {!showSubCategory &&
          categories?.map(item => (
            <Fragment key={item.title}>
              <MenuItem
                name={item.title}
                className={classNames({
                  'text-primary !font-extrabold': selectedCategory?.value === item.value,
                })}
                onClick={() => {
                  setShowSubCategory(item ?? []);
                }}
                shallow
              >
                <ChevronIcon dir="left" />
              </MenuItem>
              <Divider />
            </Fragment>
          ))}

        {showSubCategory && (
          <>
            <div className="pr-3 border-r-2 border-solid border-slate-200">
              {showSubCategory?.sub_categories?.map(sub => (
                <MenuItem
                  key={sub.title}
                  name={sub.title}
                  link={sub.url}
                  className={classNames({
                    'text-primary': selectedSubCategory?.value === sub.value,
                  })}
                  shallow
                  onClick={() => onClickSubCategory && onClickSubCategory()}
                />
              ))}
            </div>
            <MenuItem
              name={`همه تخصص های ${showSubCategory?.title}`}
              link={showSubCategory?.url ?? '#'}
              icon={
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-6 h-6">
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M6.25 3.5C3.5 3.5 3.5 3.708 3.5 6.25V6.275C3.5 7.382 3.5 8.182 3.771 8.52C4.036 8.848 4.823 9 6.25 9C7.677 9 8.464 8.847 8.729 8.519C9 8.182 9 7.382 9 6.274C9 3.708 9 3.5 6.25 3.5ZM6.25 10.5C4.564 10.5 3.299 10.323 2.604 9.46C2 8.711 2 7.689 2 6.275L2.75 6.25H2C2 3.38 2.181 2 6.25 2C10.319 2 10.5 3.38 10.5 6.25C10.5 7.688 10.5 8.711 9.896 9.46C9.201 10.323 7.936 10.5 6.25 10.5Z"
                    fill="currentColor"
                  ></path>{' '}
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M17.25 3.5C14.5 3.5 14.5 3.708 14.5 6.25V6.275C14.5 7.382 14.5 8.182 14.771 8.52C15.036 8.848 15.823 9 17.25 9C18.677 9 19.464 8.847 19.729 8.519C20 8.182 20 7.382 20 6.274C20 3.708 20 3.5 17.25 3.5ZM17.25 10.5C15.564 10.5 14.299 10.323 13.604 9.46C13 8.711 13 7.689 13 6.275L13.75 6.25H13C13 3.38 13.181 2 17.25 2C21.319 2 21.5 3.38 21.5 6.25C21.5 7.688 21.5 8.711 20.896 9.46C20.201 10.323 18.936 10.5 17.25 10.5Z"
                    fill="currentColor"
                  ></path>{' '}
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M6.25 14.5C3.5 14.5 3.5 14.708 3.5 17.25V17.275C3.5 18.382 3.5 19.182 3.771 19.52C4.036 19.848 4.823 20 6.25 20C7.677 20 8.464 19.847 8.729 19.519C9 19.182 9 18.382 9 17.274C9 14.708 9 14.5 6.25 14.5ZM6.25 21.5C4.564 21.5 3.299 21.323 2.604 20.46C2 19.711 2 18.689 2 17.275L2.75 17.25H2C2 14.38 2.181 13 6.25 13C10.319 13 10.5 14.38 10.5 17.25C10.5 18.688 10.5 19.711 9.896 20.46C9.201 21.323 7.936 21.5 6.25 21.5Z"
                    fill="currentColor"
                  ></path>{' '}
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M17.25 14.5C14.5 14.5 14.5 14.708 14.5 17.25V17.275C14.5 18.382 14.5 19.182 14.771 19.52C15.036 19.848 15.823 20 17.25 20C18.677 20 19.464 19.847 19.729 19.519C20 19.182 20 18.382 20 17.274C20 14.708 20 14.5 17.25 14.5ZM17.25 21.5C15.564 21.5 14.299 21.323 13.604 20.46C13 19.711 13 18.689 13 17.275L13.75 17.25H13C13 14.38 13.181 13 17.25 13C21.319 13 21.5 14.38 21.5 17.25C21.5 18.688 21.5 19.711 20.896 20.46C20.201 21.323 18.936 21.5 17.25 21.5Z"
                    fill="currentColor"
                  ></path>
                </svg>
              }
              className="text-primary !bg-white mt-3 !font-extrabold flex md:hidden"
              shallow
              onClick={() => onClickSubCategory && onClickSubCategory()}
            />
          </>
        )}
      </MenuList>
    </div>
  );
};

export default MobileCategories;
