import { SearchInsuranceChip } from '@/modules/visitPricePreview/visitPricePreview';
import Button from '@/common/components/atom/button';
import Chips from '@/common/components/atom/chips';
import Divider from '@/common/components/atom/divider';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import useModal from '@/common/hooks/useModal';
import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import { useSearch } from '@/modules/search/hooks/useSearch';
import { useSearchRouting } from '@/modules/search/hooks/useSearchRouting';
import { useSearchStore } from '@/modules/search/store/search';
import { addCommas } from '@persian-tools/persian-tools';
import { FilterIcon } from '../mobileFilterSheet/filterIcon';
import { getSpecialtyLineIcon } from '../mobileFilterSheet/specialtyLineIcon';
import { Fragment, MouseEvent, MouseEventHandler, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import AdvancedSearch from '../advancedSearch';
import dynamic from 'next/dynamic';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { isLongListFilter, singleFilterTitle } from '../mobileFilterSheet/singleFilterTitle';
import type { FilterSheetView } from '../mobileFilterSheet';
import { useFilterSheetPreview } from '@/modules/search/hooks/useFilterSheetPreview';
import { filterSurface, markFilterOpen, reportFilterVisible, trackAppliedFilters, trackFilter } from '@/modules/search/hooks/filterRollout';
import { useSearchRouter } from '@/modules/search/hooks/useSearchRouter';
import { FilterErrorBoundary, FilterReadyMark } from '../filterErrorBoundary';
import { useRememberFilters } from '@/modules/search/hooks/previousFilters';
import RadioFilter from '../advancedSearch/sections/radio';
import MobileCategories from '../mobileCategories';
import { freeturnItems } from '../sort';
import sortBy from 'lodash/sortBy';

// the redesigned sheets are opt-in (?filter_sheet_navid=1): everybody else never downloads their code
const MobileFilterSheet = dynamic(() => import('../mobileFilterSheet'));
const MobileFilterSingle = dynamic(() => import('../mobileFilterSheet').then(m => m.MobileFilterSingle));

export interface FilterProps {
  title?: string;
  type?: string;
  icon?: ReactNode;
  /** an outline picture for this chip (the chosen specialty's) instead of the standard glyph */
  iconMask?: string;
  isActive?: boolean;
  removable?: boolean;
  handleClick?: MouseEventHandler;
  name: string;
  items?: FilterItems[];
  /** redesigned look (only with ?filter_sheet_navid=1) */
  modern?: boolean;
  /** the chip opens a sheet: shows ▾ so it reads as a button */
  opens?: boolean;
  /** redesigned look: just the icon, no text (the first «فیلترها» chip, like Booking.com) */
  iconOnly?: boolean;
  /** redesigned look: a number on the corner (how many filters are on) */
  badge?: number;
  /** redesigned look: no result for this filter right now — greyed, a tap does nothing */
  disabled?: boolean;
}

type FilterItems = {
  title: string;
  value: string;
  count?: number;
};

const changedTitles: { [key: string]: string } = {
  gender: 'جنسیت',
  degree: 'میزان تخصص',
  turn_type: 'نوع خدمت',
};

/** Redesigned chip (only with ?filter_sheet_navid=1): quiet outline icon (no tile), ▾ when it opens a sheet, press feedback. */
const ModernChip = (props: FilterProps) => {
  const { removable, name, title, isActive, opens, iconMask, iconOnly, badge, disabled } = props;
  const handleClick: MouseEventHandler = disabled ? () => {} : props.handleClick ?? (() => {});
  const { removeFilter } = useFilterChange();
  // the green dot means «a doctor is online now»: not for «نسخه نویسی آنلاین», which only shares the word
  const showOnlineDot = typeof title === 'string' && title.includes('آنلاین') && !title.includes('نسخه');
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && handleClick(e as any)}
      aria-label={iconOnly && typeof title === 'string' ? title : undefined}
      aria-disabled={disabled || undefined}
      data-filter-chip={name}
      // a chosen chip is a quiet tint (soft border, light fill, medium weight): it marks the choice without shouting over the results
      className={`relative shrink-0 h-[30px] ${disabled ? 'opacity-45 !cursor-default active:!scale-100' : ''} ${iconOnly ? (badge ? 'ps-2 pe-2 gap-1' : 'w-[30px] justify-center') : 'ps-2 pe-2'} rounded-[9px] border inline-flex items-center gap-1 text-xs whitespace-nowrap cursor-pointer select-none transition-all active:scale-[0.97] ${
        isActive
          ? 'text-primary border-primary/30 bg-[#F4F6FF] font-medium active:bg-[#EAEEFF]'
          : 'text-[#222] border-slate-200 bg-white font-medium active:bg-slate-100'
      }`}
    >
      <FilterIcon name={name} maskSrc={iconMask} size="sm" className={isActive ? '!text-primary' : undefined} />
      {iconOnly ? (
        // the count sits inside the chip (a corner badge was cut off by the scrolling row)
        !!badge && <span className="text-xs font-bold leading-none">{badge.toLocaleString('fa-IR')}</span>
      ) : (
        <span>{title}</span>
      )}
      {showOnlineDot && <span aria-hidden data-testid="online-dot-modern" className="inline-block w-2 h-2 rounded-full bg-green-500" />}
      {removable ? (
        <button
          type="button"
          aria-label={typeof title === 'string' ? `حذف ${title}` : undefined}
          onClick={ev => {
            ev.stopPropagation();
            removeFilter(name);
          }}
          className="relative w-4 h-4 shrink-0 rounded-full bg-primary/10 text-primary/80 flex items-center justify-center active:bg-primary/20 after:content-[''] after:absolute after:-inset-3"
        >
          <svg width="8" height="8" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <path d="m2 2 6 6M8 2 2 8" />
          </svg>
        </button>
      ) : (
        opens && <ChevronDown size={13} strokeWidth={2.2} className="text-slate-400 -ms-0.5 shrink-0" />
      )}
    </div>
  );
};

const LegacyChip = (props: FilterProps) => {
  const { handleClick = () => {}, removable, name, title, icon, isActive } = props;
  // نقطهٔ سبز کنار «فقط پزشکان آنلاین»: همان نشانهٔ حضور آنلاین روی کارت‌ها.
  const showOnlineDot = typeof title === 'string' && title.includes('آنلاین');
  const { removeFilter } = useFilterChange();

  const handleRemove = (ev: MouseEvent) => {
    ev.stopPropagation();
    removeFilter(name);
  };

  return (
    <Chips
      className={`py-[6px] px-3 border !rounded-lg flex flex-nowrap gap-1 justify-center items-center ${
        isActive ? '!text-primary border-primary bg-[#DBE5FF]' : 'text-slate-600 border-slate-200 bg-white'
      }`}
      icon={icon}
      onClick={handleClick}
    >
      <div className="flex flex-nowrap justify-center items-center gap-1">
        {title}
        {showOnlineDot && <span aria-hidden data-testid="online-dot" className="inline-block w-2 h-2 rounded-full bg-green-500" />}
        {removable && (
          <button onClick={handleRemove} aria-label={typeof title === 'string' ? `حذف ${title}` : undefined}>
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M7.99967 15.1663C4.04634 15.1663 0.833008 11.953 0.833008 7.99967C0.833008 4.04634 4.04634 0.833008 7.99967 0.833008C11.953 0.833008 15.1663 4.04634 15.1663 7.99967C15.1663 11.953 11.953 15.1663 7.99967 15.1663Z"
                fill="white"
              />
              <path
                d="M7.99967 15.1663C4.04634 15.1663 0.833008 11.953 0.833008 7.99967C0.833008 4.04634 4.04634 0.833008 7.99967 0.833008C11.953 0.833008 15.1663 4.04634 15.1663 7.99967C15.1663 11.953 11.953 15.1663 7.99967 15.1663ZM7.99967 1.83301C4.59967 1.83301 1.83301 4.59967 1.83301 7.99967C1.83301 11.3997 4.59967 14.1663 7.99967 14.1663C11.3997 14.1663 14.1663 11.3997 14.1663 7.99967C14.1663 4.59967 11.3997 1.83301 7.99967 1.83301Z"
                fill="#3861FB"
              />
              <path
                d="M6.11357 10.3869C5.9869 10.3869 5.86023 10.3402 5.76023 10.2402C5.5669 10.0469 5.5669 9.7269 5.76023 9.53357L9.53357 5.76023C9.7269 5.5669 10.0469 5.5669 10.2402 5.76023C10.4336 5.95357 10.4336 6.27357 10.2402 6.4669L6.4669 10.2402C6.37357 10.3402 6.24023 10.3869 6.11357 10.3869Z"
                fill="#3861FB"
              />
              <path
                d="M9.8869 10.3869C9.76023 10.3869 9.63357 10.3402 9.53357 10.2402L5.76023 6.4669C5.5669 6.27357 5.5669 5.95357 5.76023 5.76023C5.95357 5.5669 6.27357 5.5669 6.4669 5.76023L10.2402 9.53357C10.4336 9.7269 10.4336 10.0469 10.2402 10.2402C10.1402 10.3402 10.0136 10.3869 9.8869 10.3869Z"
                fill="#3861FB"
              />
            </svg>
          </button>
        )}
      </div>
    </Chips>
  );
};

/**
 * The two chips that open the row after the filters button. Redesigned look only: «تخصص» leads. In the 16 Nov 2026 round it was touched
 * by twice as many visitors as «مرتب سازی» (29 vs 14 across both looks) while sitting second, so the most wanted chip takes the first
 * place; today's row keeps its order.
 */
export const rowLead = <T,>(newLook: boolean, sort: T, category: T): T[] => (newLook ? [category, sort] : [sort, category]);

export const FilterChip = (props: FilterProps) => (props.modern ? <ModernChip {...props} /> : <LegacyChip {...props} />);

/**
 * Which chip did the visitor just choose? Both arguments list the chosen chips as «name:title» joined by «|» (empty for the others).
 * A chip counts when it was not chosen before, or its value changed (sort «محبوب‌ترین» → «نزدیک‌ترین نوبت»); removing one gives none.
 */
export const freshlyChosenChip = (before: string, now: string): string | undefined => {
  const was = new Set(before.split('|').filter(Boolean));
  const fresh = now.split('|').filter(entry => entry && !was.has(entry));
  return fresh[fresh.length - 1]?.split(':')[0];
};

export const MobileRowFilter = () => {
  const { total, isLoading, isLanding, orderItems, searchCity, selectedCategory, selectedSubCategory, filters: filterItems } = useSearch();
  const city = useSearchStore(state => state.city);
  const { handleOpen: handleOpenFiltersModal, handleClose: handleCloseFiltersModal, modalProps: filtersModalProps } = useModal();
  const { handleOpen: handleOpenSortsModal, handleClose: handleCloseSortsModal, modalProps: sortsModalProps } = useModal();
  const { handleOpen: handleOpenCategoryModal, handleClose: handleCloseCategoryModal, modalProps: categoryModalProps } = useModal();
  const { handleOpen, handleClose, modalProps } = useModal();
  const { changeRoute } = useSearchRouting();
  // personal preview: only a browser that opened ?filter_sheet_navid=1 gets the redesigned sheet; everyone else keeps the old one
  const newFilterSheet = useFilterSheetPreview();
  // the visitor's choices are kept in this browser and offered on top of the sheet on a later visit
  useRememberFilters(newFilterSheet);
  // the new sheet's code is fetched on the first tap only (owner 2026-11-14: run 2 showed the page's main paint later on weak
  // phones in the new arm; the idle prefetch of this chunk competed with the page's own images)
  useEffect(() => reportFilterVisible(newFilterSheet ? 'new' : 'old'), []);
  // rollout measurement only, both looks: a filter that really came on / went off in the page's address (not the tap)
  const { asPath } = useSearchRouter();
  const lastPath = useRef<string | null>(null);
  useEffect(() => {
    if (lastPath.current !== null && lastPath.current !== asPath) trackAppliedFilters(lastPath.current, asPath);
    lastPath.current = asPath;
  }, [asPath]);
  // new sheet: a top chip opens ONLY its own filter in a small sheet (like the old pop-ups, new look); the «فیلترها» chip opens the whole list
  const { handleOpen: handleOpenSingle, handleClose: handleCloseSingle, modalProps: singleModalProps } = useModal();
  const [singleName, setSingleName] = useState<string>('');
  // the full sheet's page: the list, or one of its pickers (specialty / insurance) shown inside the same sheet
  const [sheetView, setSheetView] = useState<FilterSheetView>('main');
  const openFullSheet = () => {
    setSheetView('main');
    handleOpenFiltersModal();
  };
  const openSingle = (name: string) => {
    setSingleName(name);
    handleOpenSingle();
  };

  const { filters, handleChange: changeFilter, removeFilter: dropFilter } = useFilterChange();

  const orderItemsFormatted = useMemo(() => {
    return Object.entries(orderItems).map(([value, label]: any) => ({ title: label, value }));
  }, [orderItems]);

  const freeturnItemsFormatted: FilterProps = useMemo(() => {
    const items = Object.entries(freeturnItems).map(([value, label]: any) => ({ title: label, value }));
    return {
      title: 'زمان نوبت',
      name: 'freeturn',
      type: 'radio',
      items,
    };
  }, []);

  const handleRemoveAllFilters = () => {
    trackFilter('filter_clear_all', { from: filterSurface() });
    changeRoute({ params: { city: searchCity?.en_slug }, overWrite: true });
    handleCloseFiltersModal();
  };

  const suggestionTags = () => {
    if (!city) return [];

    const cityName = city.en_slug === 'ir' ? 'ایران' : city.name;
    return [
      {
        text: `پزشکان متخصص ${cityName}`,
        onClick: () =>
          changeRoute({
            params: {
              ...(city.en_slug === 'ir' && { city: 'ir' }),
              category: 'doctor',
            },
            previousQueries: false,
          }),
      },
      {
        text: `بیمارستان های ${cityName}`,
        onClick: () =>
          changeRoute({
            params: {
              ...(city.en_slug === 'ir' && { city: 'ir' }),
              category: 'center',
            },
            previousQueries: false,
          }),
      },
    ];
  };

  const [selectedFilter, setSelectedFilter] = useState<FilterProps>(freeturnItemsFormatted);

  const navFilters: FilterProps[] = useMemo(() => {
    const selectedSort = orderItemsFormatted.find(item => item.value === filters['sortBy']);
    const sortChip = {
      title: selectedSort?.title ?? 'مرتب سازی',
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M4.79967 2.66699C5.16786 2.66699 5.46634 2.96547 5.46634 3.33366V10.5242L7.12827 8.86225C7.38862 8.6019 7.81073 8.6019 8.07108 8.86225C8.33143 9.1226 8.33143 9.54471 8.07108 9.80506L5.27108 12.6051C5.01073 12.8654 4.58862 12.8654 4.32827 12.6051L1.52827 9.80506C1.26792 9.54471 1.26792 9.1226 1.52827 8.86225C1.78862 8.6019 2.21073 8.6019 2.47108 8.86225L4.13301 10.5242V3.33366C4.13301 2.96547 4.43148 2.66699 4.79967 2.66699ZM7.06634 3.33366C7.06634 2.96547 7.36482 2.66699 7.73301 2.66699H13.333C13.7012 2.66699 13.9997 2.96547 13.9997 3.33366C13.9997 3.70185 13.7012 4.00033 13.333 4.00033H7.73301C7.36482 4.00033 7.06634 3.70185 7.06634 3.33366ZM8.66634 6.53366C8.66634 6.16547 8.96482 5.86699 9.33301 5.86699H13.333C13.7012 5.86699 13.9997 6.16547 13.9997 6.53366C13.9997 6.90185 13.7012 7.20033 13.333 7.20033H9.33301C8.96482 7.20033 8.66634 6.90185 8.66634 6.53366ZM10.6663 9.33366C10.6663 8.96547 10.9648 8.66699 11.333 8.66699H13.333C13.7012 8.66699 13.9997 8.96547 13.9997 9.33366C13.9997 9.70185 13.7012 10.0003 13.333 10.0003H11.333C10.9648 10.0003 10.6663 9.70185 10.6663 9.33366Z"
            className={selectedSort ? 'fill-primary' : 'fill-slate-400'}
          />
        </svg>
      ),
      isActive: !!selectedSort,
      handleClick: newFilterSheet ? () => openSingle('sortBy') : handleOpenSortsModal,
      name: 'sortBy',
    };
    const showFilters = filterItems.filter(item => ['switch', 'radio'].includes(item.type));
    const hasFilter = showFilters.some(item => {
      const query = filters[item.name];
      if (!query) return false;
      return (
        (item.type === 'switch' && filters[item.name] === 'true') ||
        (item.type === 'radio' && item.items.some(filterOption => filterOption.value === query))
      );
    });

    const filterChip = {
      title: 'فیلترها',
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M6.168 7.90708C6.17908 7.91692 6.18954 7.92615 6.2 7.93723C6.864 8.61785 7.23015 9.51938 7.23015 10.4763V12.928L8.60615 12.1785C8.71446 12.1194 8.78154 12.0037 8.78154 11.8763V10.4689C8.78154 9.51569 9.144 8.61723 9.80185 7.94031L12.7785 4.77415C12.9711 4.56923 13.0769 4.30031 13.0769 4.01662V3.44062C13.0769 3.15508 12.8517 2.92308 12.576 2.92308H3.42462C3.14831 2.92308 2.92308 3.15508 2.92308 3.44062V4.01662C2.92308 4.30031 3.02892 4.56923 3.22154 4.77354L6.168 7.90708ZM7.01292 14.0006C6.88862 14.0006 6.76554 13.9674 6.65354 13.9009C6.43692 13.7717 6.30708 13.5434 6.30708 13.2898V10.4763C6.30708 9.77785 6.04677 9.12 5.57231 8.616C5.55815 8.60431 5.544 8.59138 5.53169 8.57785L2.54954 5.40677C2.19508 5.03015 2 4.536 2 4.01662V3.44062C2 2.64615 2.63938 2 3.42462 2H12.576C13.3606 2 14 2.64615 14 3.44062V4.01662C14 4.53538 13.8049 5.02892 13.4517 5.40615L10.4689 8.57785C9.97477 9.08738 9.70462 9.75754 9.70462 10.4689V11.8763C9.70462 12.3415 9.45292 12.7674 9.048 12.9889L7.34892 13.9145C7.24308 13.9717 7.128 14.0006 7.01292 14.0006Z"
            className={hasFilter ? 'fill-primary' : 'fill-slate-400'}
          />
        </svg>
      ),
      isActive: hasFilter,
      handleClick: newFilterSheet ? openFullSheet : handleOpenFiltersModal,
      name: 'filters',
    };

    const categoryChip = {
      title: selectedSubCategory?.title ?? selectedCategory?.title ?? 'تخصص',
      isActive: !!selectedCategory,
      handleClick: handleOpenCategoryModal,
      iconMask: getSpecialtyLineIcon(selectedCategory?.url),
      name: 'category',
    };

    const dynamicFilters = sortBy(
      [
        ...rowLead<FilterProps>(newFilterSheet, sortChip, categoryChip),
        ...[freeturnItemsFormatted, ...showFilters].map(filterOptions => {
          const { type, name, title, items } = filterOptions;
          const disabled = !!(filterOptions as any).disabled;
          const isActive = type === 'switch' ? filters[name] === 'true' : items?.some(option => option.value === filters[name]);

          const handleClick = () => {
            if (type === 'switch') {
              // redesigned look: a second tap on a chosen switch chip takes it off right away (like its ×)
              if (!isActive) changeFilter(name, 'true');
              else if (newFilterSheet) dropFilter(name);
            }
            else if (type === 'radio') {
              if (newFilterSheet) return openSingle(name);
              setSelectedFilter(filterOptions);
              handleOpen();
            }
          };

          return {
            name,
            type,
            title: type === 'switch' || !isActive ? changedTitles[name] ?? title : items?.find(item => item.value === filters[name])?.title,
            isActive,
            removable: isActive,
            handleClick,
            disabled,
          };
        }),
      ],
      item => !item.isActive,
    );
    const all: FilterProps[] = [filterChip, ...dynamicFilters];
    if (!newFilterSheet) return all;
    // redesigned look only: same chips and behaviour, but (like Booking.com) the first chip is just the icon with a count, «نوع نتایج»
    // goes last, and a «همه فیلترها» chip ends the row
    const activeCount = dynamicFilters.filter(item => item.isActive && !['sortBy', 'category'].includes(item.name)).length;
    const modern = all.map(item => ({ ...item, modern: true, opens: item.name !== 'filters' && item.type !== 'switch' }));
    const [first, ...rest] = modern;
    return [
      { ...first, iconOnly: true, badge: activeCount },
      ...rest.filter(item => item.name !== 'result_type'),
      ...rest.filter(item => item.name === 'result_type'),
      { name: 'all_filters', title: 'همه فیلترها', modern: true, handleClick: openFullSheet },
    ];
  }, [filters, newFilterSheet]);

  // redesigned look only: a chosen chip moves to the start of the row, which may be out of sight where the visitor tapped (owner
  // 2026-11-15: «انتخاب می‌کنم، می‌رود اول لیست و جلوی چشم نیست؛ فکر می‌کنم انتخاب نشده»). The row glides sideways to the chip
  // that was just chosen. Only the row scrolls (never the page), and nothing happens on the first paint.
  const rowRef = useRef<HTMLDivElement>(null);
  const activeNames = navFilters.filter(item => item.isActive).map(item => item.name).join(',');
  const titles = navFilters.map(item => (item.isActive ? `${item.name}:${String(item.title)}` : '')).join('|');
  const seenActive = useRef<string | null>(null);
  // the pending «look again» of the last choice: stopped only by a newer choice or when the row goes away — NOT by the row's own
  // re-renders (measured on the live site: the results' arrival re-rendered the row 0.6s after the choice, the effect's cleanup
  // dropped the re-checks, and the chosen last chip stayed half outside the row)
  const stopGlide = useRef<(() => void) | null>(null);
  useEffect(() => () => stopGlide.current?.(), []);
  useEffect(() => {
    const before = seenActive.current;
    seenActive.current = titles;
    if (!newFilterSheet || before === null || before === titles) return;
    const name = freshlyChosenChip(before, titles);
    if (!name || !rowRef.current) return;
    stopGlide.current?.();
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const glide = (onlyIfCut: boolean) => {
      // read the row each time: it is the one on screen now
      const row = rowRef.current;
      const chip = row?.querySelector<HTMLElement>(`[data-filter-chip="${name}"]`);
      if (!row || !chip) return;
      const rowBox = row.getBoundingClientRect();
      const chipBox = chip.getBoundingClientRect();
      // a later look only moves the row when the chip is cut off again (never fights a row that already shows it)
      if (onlyIfCut && chipBox.left >= rowBox.left + 8 && chipBox.right <= rowBox.right - 8) return;
      // put the chip in the middle of the row (works in RTL and LTR: it is a distance on screen, not a scroll offset)
      const delta = chipBox.left + chipBox.width / 2 - (rowBox.left + rowBox.width / 2);
      if (Math.abs(delta) < 4) return;
      row.scrollBy({ left: delta, behavior: calm ? 'auto' : 'smooth' });
    };
    const frame = requestAnimationFrame(() => glide(false));
    // the new results arrive a moment later and can widen, hide or reorder the chips before this one. Look again once the page
    // has settled — unless the visitor has started scrolling the row themselves.
    let touched = false;
    const onTouch = () => (touched = true);
    const listened = rowRef.current;
    listened.addEventListener('pointerdown', onTouch, { passive: true });
    const timers = [700, 1600, 3000, 4500].map(ms => window.setTimeout(() => !touched && glide(true), ms));
    stopGlide.current = () => {
      cancelAnimationFrame(frame);
      timers.forEach(t => window.clearTimeout(t));
      listened.removeEventListener('pointerdown', onTouch);
      stopGlide.current = null;
    };
  }, [titles, activeNames, newFilterSheet]);

  if (isLanding) {
    return (
      // data-dr56-hide: the DR-56 landing replaces these two buttons with its own blocks (landingSlot hides them pre-paint).
      <div className="p-4 border-y border-slate-200 flex w-full overflow-auto md:hidden space-s-2 no-scroll" data-dr56-hide="">
        {suggestionTags().map((chip, index) => (
          <Chips key={index} className="py-2 !rounded-md !text-black flex justify-center items-center" {...chip}>
            {chip.text}
          </Chips>
        ))}
      </div>
    );
  }

  return (
    <>
      <div
        ref={rowRef}
        className={
          // both looks are exactly 48px tall (h-12 here, py-2 + 32px chips + border-y in today's row): when a page swaps one row
          // for the other after hydration (card-rollout guard, rollout stop), the results below must not move (rollout runs 1–6
          // measured CLS ~0.03 in the new arm only: the old row is 48px, the new one was 39px, a 9px jump of the results)
          newFilterSheet
            ? 'px-3 h-12 items-center bg-white border-b border-slate-200 flex w-full gap-1.5 overflow-x-auto md:hidden no-scroll'
            : 'px-3 py-2 border-y border-slate-200 flex w-full overflow-auto md:hidden space-s-2 no-scroll'
        }
      >
        {navFilters.map((item, index) => (
          <Fragment key={index}>
            <FilterChip
              {...item}
              handleClick={e => {
                // rollout measurement only (nothing is sent for a visitor outside it)
                trackFilter('filter_chip_click', { chip: item.name, active: !!item.isActive });
                markFilterOpen(String(item.name ?? ''));
                item.handleClick?.(e);
              }}
            />
            {/* visit-price preview only, in both looks (renders nothing otherwise): the viewer's insurance, right after «فیلترها» */}
            {index === 0 && <SearchInsuranceChip modern={newFilterSheet} />}
          </Fragment>
        ))}
      </div>
      <Modal
        name="filter-1"
        fullScreen
        title={
          newFilterSheet && sheetView !== 'main' ? (
            <span className="flex items-center gap-1">
              <button
                type="button"
                aria-label="بازگشت به فیلترها"
                data-testid="filter-sheet-back"
                onClick={() => setSheetView('main')}
                className="-ms-2 flex h-8 w-8 items-center justify-center rounded-full text-slate-700 active:bg-slate-100"
              >
                <ChevronRight size={22} strokeWidth={2} aria-hidden />
              </button>
              {sheetView === 'category' ? 'انتخاب تخصص' : 'بیمهٔ شما'}
            </span>
          ) : (
            'فیلترها'
          )
        }
        {...filtersModalProps}
      >
        {newFilterSheet ? (
          <FilterErrorBoundary where="mobile_sheet">
            <MobileFilterSheet onClose={handleCloseFiltersModal} onRemoveAll={handleRemoveAllFilters} view={sheetView} onView={setSheetView} />
          </FilterErrorBoundary>
        ) : (
            <div className="space-y-3 pb-36">
              <FilterReadyMark shown="legacy_sheet" />
              <div className="flex justify-between" onClick={handleOpenCategoryModal}>
                <Text fontSize="sm" fontWeight="bold">
                  تخصص ها
                </Text>
                <Text fontSize="sm" className="w-40 text-left line-clamp-1">
                  {selectedSubCategory?.title ?? selectedCategory?.title ?? 'انتخاب کنید'}
                </Text>
              </div>
              <Divider />
              <AdvancedSearch className="!p-0 !shadow-none" />
              <div className="fixed bottom-0 right-0 flex w-full p-4 bg-white border-t md:static border-slate-200 space-s-3">
                <Button block loading={isLoading} onClick={handleCloseFiltersModal}>
                  مشاهده {addCommas(total)} نتیجه
                </Button>
                <Button block variant="secondary" onClick={handleRemoveAllFilters}>
                  حذف تمام فیلترها
                </Button>
              </div>
            </div>
        )}
      </Modal>
      {newFilterSheet && (
        <Modal name="filter-5" title={singleFilterTitle(singleName, filterItems)} fullScreen={isLongListFilter(singleName, filterItems)} {...singleModalProps}>
          <div className="pb-4">
            <FilterErrorBoundary where="mobile_single">
              <MobileFilterSingle name={singleName} onClose={handleCloseSingle} />
            </FilterErrorBoundary>
          </div>
        </Modal>
      )}
      <Modal
        name="filter-2"
        title={newFilterSheet ? 'انتخاب تخصص' : selectedSubCategory?.title ?? selectedCategory?.title ?? 'انتخاب تخصص'}
        {...categoryModalProps}
        fullScreen
      >
        <div className="pb-36">
          <FilterReadyMark shown="category" />
          <MobileCategories className="!max-h-full shadow-none !p-0" onClickSubCategory={handleCloseCategoryModal} modern={newFilterSheet} />
        </div>
      </Modal>
      <Modal name="filter-3" title="مرتب سازی" {...sortsModalProps}>
        <FilterReadyMark shown="legacy_sort" />
        <RadioFilter items={orderItemsFormatted} name="sortBy" onChange={handleCloseSortsModal} />
      </Modal>
      <Modal name="filter-4" title={selectedFilter?.title} {...modalProps}>
        <FilterReadyMark shown="legacy_single" />
        <RadioFilter items={selectedFilter?.items ?? []} name={selectedFilter?.name} onChange={handleClose} />
      </Modal>
    </>
  );
};

export default MobileRowFilter;
