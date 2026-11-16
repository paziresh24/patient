import Divider from '@/common/components/atom/divider';
import { MenuItem, MenuList } from '@/common/components/atom/menu';
import ChevronIcon from '@/common/components/icons/chevron';
import { Category, useSearch } from '@/modules/search/hooks/useSearch';
import classNames from '@/common/utils/classNames';
import Link from 'next/link';
import { getSpecialtyIcon } from '@/modules/search/functions/specialtyIcon';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';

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

/**
 * Redesigned specialty picker: ONE list. A specialty's sub-specialties open right under its row (the chosen specialty is open when
 * the list appears), so there is no second level and no «back to the specialties» — the only back a sheet shows leaves the picker.
 * (Two designers read the old two-level back in opposite ways: one expected the specialty list, the other the filters.)
 * Links, order and data are the same as before.
 */
const ModernCategories = ({ className, onClickSubCategory }: { className?: string; onClickSubCategory?: () => void }) => {
  const { categories, selectedCategory, selectedSubCategory } = useSearch();
  // one specialty is open at a time: opening another folds the one before, so the list never grows into a long scroll
  // (owner 2026-11-16: «تخصص قبلی با زیرتخصص‌هایش بسته نمی‌شود … صفحه دراز می‌شود»)
  const [open, setOpen] = useState<string | undefined>(selectedCategory?.value);
  // a folded specialty ABOVE the tapped one would pull the tapped row away from under the finger: the row's place on screen is
  // noted at the tap, and the list is scrolled back by exactly what the fold took
  const tapped = useRef<{ row: HTMLElement; top: number } | null>(null);
  const toggle = (value: string, row: HTMLElement) => {
    tapped.current = { row, top: row.getBoundingClientRect().top };
    setOpen(now => (now === value ? undefined : value));
  };
  useLayoutEffect(() => {
    const kept = tapped.current;
    tapped.current = null;
    if (!kept) return;
    const moved = kept.row.getBoundingClientRect().top - kept.top;
    if (!moved) return;
    for (let el = kept.row.parentElement; el; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) {
        el.scrollTop += moved;
        break;
      }
    }
  }, [open]);
  const openRow = useRef<HTMLLIElement>(null);

  // opened on a chosen specialty: bring its row to the top once, so its sub-specialties are what the visitor sees first
  useEffect(() => {
    openRow.current?.scrollIntoView?.({ block: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const subRow = (active: boolean) =>
    classNames('flex min-h-[48px] items-center rounded-xl px-3 text-sm active:bg-slate-100', active ? 'bg-[#EEF2FF] font-bold text-primary' : 'font-medium text-slate-700');

  return (
    <div className={classNames('bg-white', className)} data-testid="specialty-list">
      <ul className="divide-y divide-slate-100">
        {categories?.map(item => {
          const isOpen = open === item.value;
          const isChosen = selectedCategory?.value === item.value;
          return (
            <li key={item.title} ref={selectedCategory?.value === item.value ? openRow : undefined} className="scroll-mt-2">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={e => toggle(item.value, e.currentTarget)}
                className="flex h-[56px] w-full items-center justify-between gap-3 px-1 text-right active:bg-slate-50"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <SpecialtyImage url={item.url} />
                  <span className={classNames('text-sm', isChosen || isOpen ? 'font-bold text-primary' : 'font-medium text-slate-800')}>{item.title}</span>
                </span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className={classNames('shrink-0 text-slate-400 transition-transform duration-200', isOpen && 'rotate-180')}>
                  <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {isOpen && (
                <ul className="mb-3 ms-[46px] space-y-0.5 border-s border-slate-200 ps-2">
                  <li>
                    <Link href={item.url ?? '#'} prefetch={false} shallow onClick={() => onClickSubCategory && onClickSubCategory()} className={subRow(isChosen && !selectedSubCategory)}>
                      همه تخصص های {item.title}
                    </Link>
                  </li>
                  {item.sub_categories?.map(sub => (
                    <li key={sub.title}>
                      <Link href={sub.url} prefetch={false} shallow onClick={() => onClickSubCategory && onClickSubCategory()} className={subRow(isChosen && selectedSubCategory?.value === sub.value)}>
                        {sub.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export const MobileCategories = ({ className, onClickSubCategory, modern }: { className?: string; onClickSubCategory?: () => void; modern?: boolean }) => {
  if (modern) return <ModernCategories className={className} onClickSubCategory={onClickSubCategory} />;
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
