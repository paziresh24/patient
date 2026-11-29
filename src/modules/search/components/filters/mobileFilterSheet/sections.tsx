import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import { useSearch } from '@/modules/search/hooks/useSearch';
import { forgetPrevious, usePreviousFilters } from '@/modules/search/hooks/previousFilters';
import classNames from '@/common/utils/classNames';
import dynamic from 'next/dynamic';
import { ReactNode, useMemo, useState } from 'react';
import { History, Search, X } from 'lucide-react';
import { freeturnItems } from '../sort';
import { FilterIcon } from './filterIcon';
import { LONG_LIST_FROM } from './singleFilterTitle';
import { useClientFlag, useIsLoginLazy, useSelfInsurance, useVfRankToken } from '@/modules/visitPricePreview/visitPricePreview';
import { useFilterSheetPersonal } from '@/modules/search/hooks/useFilterSheetPreview';
import { INS_DEMO } from '@/modules/visitPricePreview/insDemo';

const RadioFilter = dynamic(() => import('../advancedSearch/sections/radio'));

/** Filters drawn by dedicated sections below; any other radio/switch filter of the backend uses <OtherFilterSection />. */
export const HANDLED_FILTERS = ['result_type', 'gender', 'turn_type', 'degree', 'freeturn'];

const TURN_TYPE_LABEL: Record<string, string> = { 'non-consult': 'نوبت حضوری', consult: 'ویزیت آنلاین' };

export const faNum = (n: number) => n.toLocaleString('fa-IR');

/*
 * Flat look, no boxes inside boxes: sections are separated by one hairline, choices are soft pills (no border),
 * lists are plain rows with hairlines between them. Tokens are the site's: primary #3861fb, slate greys.
 */
const pillClass = (active: boolean) =>
  classNames(
    'h-10 px-4 rounded-[10px] text-[14px] inline-flex items-center gap-1.5 transition-colors active:scale-[0.98]',
    active ? 'bg-[#EEF2FF] text-primary font-bold ring-1 ring-inset ring-primary' : 'bg-[#F2F2F2] text-[#222] font-medium active:bg-slate-200',
  );

const Radio = ({ active }: { active: boolean }) => (
  <span aria-hidden className={classNames('w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0', active ? 'border-primary' : 'border-slate-300')}>
    {active && <span className="w-2.5 h-2.5 rounded-full bg-primary" />}
  </span>
);

/** Heading row + body. In the single-filter sheet the modal header already names the filter, so `hideTitle` drops it. */
export const Section = ({ id, title, icon, action, hideTitle, children }: { id: string; title: string; icon?: string; action?: ReactNode; hideTitle?: boolean; children: ReactNode }) => (
  <section id={`fs-${id}`} className={classNames(!hideTitle && 'py-5 border-t border-slate-100 first:border-t-0 first:pt-0')}>
    {(!hideTitle || action) && (
      <div className={classNames('flex items-center mb-3', hideTitle ? 'justify-end' : 'justify-between')}>
        {!hideTitle && (
          <h3 className="text-[15px] font-semibold text-[#222] whitespace-nowrap inline-flex items-center gap-2.5">
            {icon && <FilterIcon name={icon} />}
            {title}
          </h3>
        )}
        {action}
      </div>
    )}
    {children}
  </section>
);

interface SectionProps {
  /** called after a choice is made; the single-filter sheet closes itself with it, the full sheet leaves it out */
  onDone?: () => void;
  hideTitle?: boolean;
}

const useGroup = (name: string) => {
  const { filters } = useSearch();
  return filters?.find((f: any) => f.name === name) as any;
};

const useSelection = (onDone?: () => void) => {
  const { handleChange, removeFilter, filters: selected } = useFilterChange();
  const isOn = (name: string, value: string) => selected?.[name] === value;
  const clear = (name: string) => {
    removeFilter(name);
    onDone?.();
  };
  const toggle = (name: string, value: string) => {
    if (isOn(name, value)) removeFilter(name);
    else handleChange(name, value);
    onDone?.();
  };
  const choose = (name: string, value: string) => {
    handleChange(name, value);
    onDone?.();
  };
  return { selected, isOn, clear, toggle, choose };
};

/** «تخصص‌ها» row of the full sheet: same as before — shows the chosen specialty and opens the specialty list (another view). */
export const SpecialtyRow = ({ onOpen }: { onOpen: () => void }) => {
  const { categories, selectedCategory, selectedSubCategory } = useSearch();
  if (!categories?.length) return null;
  const label = selectedSubCategory?.title ?? selectedCategory?.title;
  return (
    <Section id="category" icon="category" title="تخصص‌ها">
      <button type="button" onClick={onOpen} className="w-full h-12 px-4 rounded-xl bg-slate-50 flex items-center justify-between gap-2 transition-colors active:bg-slate-100">
        <span className={classNames('text-sm line-clamp-1 text-right', label ? 'font-bold text-primary' : 'font-medium text-slate-500')}>{label ?? 'انتخاب کنید'}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden className="shrink-0 text-slate-400">
          <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </Section>
  );
};

export const ResultTypeSection = ({ onDone, hideTitle }: SectionProps) => {
  const group = useGroup('result_type');
  const { isOn, toggle } = useSelection(onDone);
  if (!group?.items?.length) return null;
  return (
    <Section id="result_type" icon="result_type" title={group.title || 'نوع نتایج'} hideTitle={hideTitle}>
      <div className="flex flex-wrap gap-2">
        {group.items.map((item: any) => {
          const active = isOn('result_type', item.value);
          return (
            <button key={item.value} type="button" aria-pressed={active} onClick={() => toggle('result_type', item.value)} className={pillClass(active)}>
              {item.title}
              {item.count ? <span className={classNames('text-[11px] font-medium', active ? 'text-primary/70' : 'text-slate-400')}>{faNum(item.count)}</span> : null}
            </button>
          );
        })}
      </div>
    </Section>
  );
};

/** «همه» + one pill per option of a single-choice group. */
const PillChoices = ({ name, group, allLabel, labels, onDone }: { name: string; group: any; allLabel: string; labels?: (item: any) => string; onDone?: () => void }) => {
  const { selected, isOn, clear, toggle } = useSelection(onDone);
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={!selected?.[name]} onClick={() => clear(name)} className={pillClass(!selected?.[name])}>
        {allLabel}
      </button>
      {group.items.map((item: any) => (
        <button key={item.value} type="button" aria-pressed={isOn(name, item.value)} onClick={() => toggle(name, item.value)} className={pillClass(isOn(name, item.value))}>
          {labels ? labels(item) : item.title}
        </button>
      ))}
    </div>
  );
};

export const GenderSection = ({ onDone, hideTitle }: SectionProps) => {
  const group = useGroup('gender');
  if (!group?.items?.length) return null;
  return (
    <Section id="gender" icon="gender" title="جنسیت" hideTitle={hideTitle}>
      <PillChoices name="gender" group={group} allLabel="همه" onDone={onDone} />
    </Section>
  );
};

export const TurnTypeSection = ({ onDone, hideTitle }: SectionProps) => {
  const group = useGroup('turn_type');
  if (!group?.items?.length) return null;
  return (
    <Section id="turn_type" icon="turn_type" title={group.title || 'خدمت'} hideTitle={hideTitle}>
      <PillChoices name="turn_type" group={group} allLabel="همه خدمات" labels={item => TURN_TYPE_LABEL[item.value] ?? item.title} onDone={onDone} />
    </Section>
  );
};

export const DegreeSection = ({ onDone, hideTitle }: SectionProps) => {
  const group = useGroup('degree');
  const { selected, isOn, clear, toggle } = useSelection(onDone);
  if (!group?.items?.length) return null;
  return (
    <Section
      id="degree"
      icon="degree"
      title={group.title || 'درجه علمی'}
      hideTitle={hideTitle}
      action={
        selected?.degree ? (
          <button type="button" onClick={() => clear('degree')} className="text-xs font-bold text-primary whitespace-nowrap">
            پاک کردن
          </button>
        ) : null
      }
    >
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!selected?.degree} onClick={() => clear('degree')} className={pillClass(!selected?.degree)}>
          همه درجات
        </button>
        {group.items.map((item: any) => (
          <button key={item.value} type="button" aria-pressed={isOn('degree', item.value)} onClick={() => toggle('degree', item.value)} className={pillClass(isOn('degree', item.value))}>
            {item.title}
          </button>
        ))}
      </div>
    </Section>
  );
};

/** Same options and same behaviour as the old «زمان نوبت» list (every option, «هر زمان» included, sets `freeturn`). */
export const FreeturnSection = ({ onDone, hideTitle }: SectionProps) => {
  const { selected, choose } = useSelection(onDone);
  return (
    <Section id="freeturn" icon="freeturn" title="اولین نوبت خالی" hideTitle={hideTitle}>
      <div className="flex flex-wrap gap-2">
        {Object.entries(freeturnItems).map(([value, label]) => {
          const active = selected?.freeturn === value;
          return (
            <button key={value} type="button" aria-pressed={active} onClick={() => choose('freeturn', value)} className={pillClass(active)}>
              {label}
            </button>
          );
        })}
      </div>
    </Section>
  );
};

/** Plain rows with a hairline between them (no outer frame). */
const rowClass = (active: boolean) => classNames('w-full min-h-[52px] py-2 flex items-center gap-3 text-right active:bg-slate-50', active && 'text-primary');

/**
 * «مرتب‌سازی» inside the full sheet (so «همه فیلترها» really holds everything the chips row has) as ONE folded row — title + the
 * current order; a tap opens the list, a pick folds it again. (Six pills took a third of the first screen away from the filters.)
 */
export const SortRowSection = () => {
  const { orderItems } = useSearch();
  const { selected } = useSelection();
  const [open, setOpen] = useState(false);
  const entries = Object.entries(orderItems ?? {}) as [string, string][];
  if (!entries.length) return null;
  const chosen = entries.find(([value]) => value === selected?.sortBy);
  return (
    <section id="fs-sortBy" className="border-t border-slate-100 py-1 first:border-t-0 first:pt-0" data-testid="sort-row">
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className="flex min-h-[56px] w-full items-center justify-between gap-3 text-right active:opacity-70">
        <span className="inline-flex items-center gap-2.5 text-[15px] font-semibold text-[#222]">
          <FilterIcon name="sortBy" />
          مرتب‌سازی
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={classNames('line-clamp-1 text-sm', chosen ? 'font-bold text-primary' : 'text-slate-400')}>{(chosen ?? entries[0])[1]}</span>
          {chevron(open)}
        </span>
      </button>
      <div className={classNames('grid transition-[grid-template-rows] duration-300 ease-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
        <div className="overflow-hidden">
          <div className="pb-2">{open && <SortSection onDone={() => setOpen(false)} />}</div>
        </div>
      </div>
    </section>
  );
};

const openRowClass = 'w-full h-12 px-4 rounded-xl bg-slate-50 flex items-center justify-between gap-2 transition-colors active:bg-slate-100';
const openRowChevron = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden className="shrink-0 text-slate-400">
    <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** «بیمهٔ شما» inside the full sheet (visit-price preview only): a row that opens the insurance page of the SAME sheet (no sheet on top of a sheet). */
export const InsuranceSection = ({ onOpen }: { onOpen: () => void }) => {
  const { has, text, forName } = useSelfInsurance();
  // still being designed: only the owner's personal preview (?filter_sheet_navid=1) and the visit-price preview — never the
  // rollout's `new` arm
  const personal = useFilterSheetPersonal();
  const pricePreview = useClientFlag() || Boolean(useVfRankToken());
  // not logged in: no people, no inquiry — the section is not shown (owner 2026-11-24)
  const isLogin = useIsLoginLazy(personal) || INS_DEMO;
  if (!pricePreview && !(personal && isLogin)) return null;
  // first in the sheet (owner 2026-11-22): who the visit is for, and that person's insurance
  return (
    <Section id="insurance" icon="insurance" title="بیمه و فرد مراجعه‌کننده">
      <button type="button" data-testid="search-insurance-row" onClick={onOpen} className={openRowClass}>
        <span className="flex flex-col items-start min-w-0">
          <span className="text-xs text-slate-500">{forName ? `برای ${forName}` : 'برای خودم'}</span>
          <span className={classNames('text-sm line-clamp-1 text-right', has ? 'font-bold text-primary' : 'font-medium text-slate-500')}>
            {has ? text : 'بیمه را انتخاب کنید'}
          </span>
        </span>
        {openRowChevron}
      </button>
    </Section>
  );
};

/** The sort list of the old «مرتب سازی» pop-up: same items, same behaviour, only the look changed. */
export const SortSection = ({ onDone }: SectionProps) => {
  const { orderItems } = useSearch();
  const { selected, choose } = useSelection(onDone);
  const entries = Object.entries(orderItems ?? {}) as [string, string][];
  if (!entries.length) return null;
  return (
    <ul className="divide-y divide-slate-100" data-testid="sort-list">
      {entries.map(([value, label]) => {
        const active = selected?.sortBy === value;
        return (
          <li key={value}>
            <button type="button" aria-pressed={active} onClick={() => choose('sortBy', value)} className={classNames(rowClass(active), 'justify-between')}>
              <span className={classNames('text-sm', active ? 'font-bold' : 'font-medium text-slate-800')}>{label}</span>
              <Radio active={active} />
            </button>
          </li>
        );
      })}
    </ul>
  );
};

/** Radio filter as rows (neighbourhood, …): the same items and the same link/click behaviour as the old RadioFilter. */
const normalize = (v: string) =>
  v
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[\u200c\s]+/g, ' ')
    .trim()
    .toLowerCase();

/** A list this long (neighbourhoods: dozens) gets a search box. */
const SEARCH_FROM = LONG_LIST_FROM;

/** `fill`: the list is the whole sheet (a chip opened it) — the sheet scrolls, the search box stays on top. */
export const OptionListSection = ({ filter, onDone, fill }: { filter: any; onDone?: () => void; fill?: boolean }) => {
  const { filters: selected, handleChange, goTo } = useFilterChange();
  const [q, setQ] = useState('');
  const all: any[] = filter.items ?? [];
  const searchable = all.length >= SEARCH_FROM;
  const items = useMemo(() => (q.trim() ? all.filter(i => normalize(String(i.title ?? '')).includes(normalize(q))) : all), [all, q]);
  const pick = (item: any) => {
    if (item.href) goTo(item.href);
    else handleChange(filter.name, item.value);
    onDone?.();
  };
  return (
    <div id={`fs-${filter.name}`}>
      {searchable && (
        <div className={classNames('relative', fill ? 'sticky top-0 z-10 -mt-1 bg-white pb-2 pt-1' : 'mb-2')}>
          <Search size={17} strokeWidth={1.7} aria-hidden className={classNames('pointer-events-none absolute start-3 text-slate-400', fill ? 'top-[18px]' : 'top-1/2 -translate-y-1/2')} />
          <input
            type="search"
            inputMode="search"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder={`جستجو در ${filter.title}`}
            aria-label={`جستجو در ${filter.title}`}
            data-testid="option-search"
            // inside the long sheet the keyboard hides everything under the field: bring this list to the top of the sheet first
            onFocus={e => {
              if (fill) return;
              const box = e.currentTarget.closest('section');
              setTimeout(() => box?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250);
            }}
            // the site-wide :focus-visible halo (3px, light blue) is cut by the folding box around this list, so the field shows focus
            // with its own border only
            style={{ outline: 'none', boxShadow: 'none' }}
            className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white ps-10 pe-9 text-sm text-[#222] placeholder:text-slate-400 transition-colors focus:border-primary"
          />
          {q && (
            <button type="button" aria-label="پاک کردن جستجو" onClick={() => setQ('')} className={classNames('absolute end-2 flex h-6 w-6 items-center justify-center rounded-full text-slate-400 active:bg-slate-200', fill ? 'top-[14px]' : 'top-1/2 -translate-y-1/2')}>
              <X size={14} strokeWidth={2.2} aria-hidden />
            </button>
          )}
        </div>
      )}
      {items.length === 0 && <p className="py-6 text-center text-sm text-slate-400">موردی پیدا نشد</p>}
      {/* fill: room under the last rows so they can be scrolled above the keyboard */}
      <ul className={classNames('divide-y divide-slate-100', fill ? 'pb-[45vh]' : 'max-h-[60vh] md:max-h-80 overflow-y-auto')} data-testid="option-list">
      {items.map(item => {
        const active = selected?.[filter.name] === item.value;
        return (
          <li key={item.value}>
            <button type="button" aria-pressed={active} onClick={() => pick(item)} className={rowClass(active)}>
              <Radio active={active} />
              <span className={classNames('flex-1 text-sm', active ? 'font-bold' : 'font-medium text-slate-800')}>{item.title}</span>
              {item.count ? <span className="text-[11px] text-slate-400">{faNum(item.count)}</span> : null}
            </button>
          </li>
        );
      })}
    </ul>
    </div>
  );
};


const chevron = (open: boolean) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className={classNames('shrink-0 text-slate-400 transition-transform duration-200', open && 'rotate-180')}>
    <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * What the user has chosen, as removable chips at the top of the full sheet (replaces the old «N فیلتر فعال» counter):
 * you see the actual choices («خانم»، «ویزیت آنلاین»، «ونک») and drop one with its ×. The specialty is not repeated here,
 * its row right below already shows it.
 */
export const SelectedSummary = () => {
  const { filters: groups } = useSearch();
  const { filters: selected, removeFilter } = useFilterChange();
  const entries = useMemo(() => {
    const out: { name: string; label: string }[] = [];
    for (const g of (groups ?? []) as any[]) {
      if (!['radio', 'switch'].includes(g.type)) continue;
      const value = selected?.[g.name];
      if (!value) continue;
      if (g.type === 'switch') {
        if (value === 'true') out.push({ name: g.name, label: g.title });
        continue;
      }
      const item = g.items?.find((i: any) => i.value === value);
      if (!item || value === 'all') continue;
      out.push({ name: g.name, label: g.name === 'turn_type' ? TURN_TYPE_LABEL[item.value] ?? item.title : item.title });
    }
    const fv = selected?.freeturn as string | undefined;
    if (fv && fv !== 'all' && freeturnItems[fv as keyof typeof freeturnItems]) out.push({ name: 'freeturn', label: freeturnItems[fv as keyof typeof freeturnItems] });
    return out;
  }, [groups, selected]);
  if (!entries.length) return null;
  return (
    <div className="mb-5" data-testid="selected-summary">
      <p className="mb-2 text-xs font-medium text-slate-500">انتخاب‌های شما</p>
      <ul className="flex flex-wrap gap-2">
        {entries.map(e => (
          <li key={e.name}>
            <span className="inline-flex h-8 items-center gap-1 rounded-full bg-[#EEF2FF] ps-3 pe-1 text-[13px] font-bold text-primary">
              {e.label}
              <button
                type="button"
                aria-label={`حذف ${e.label}`}
                onClick={() => removeFilter(e.name)}
                className="flex h-6 w-6 items-center justify-center rounded-full text-primary/70 transition-colors active:bg-primary/15"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                  <path d="m2.5 2.5 7 7M9.5 2.5l-7 7" />
                </svg>
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/**
 * «انتخاب‌های قبلی شما» on top of the sheet (like Booking.com's «your previous filters»): what this browser chose on an earlier visit,
 * offered — one tap adds one, «اعمال همه» adds them all — and never applied by itself. Shows nothing when there is nothing to offer.
 */
export const PreviousFilters = () => {
  const entries = usePreviousFilters();
  const { handleChange, applyMany } = useFilterChange();
  if (!entries.length) return null;
  return (
    <div className="mb-5 rounded-2xl bg-slate-50 p-3" data-testid="previous-filters">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <History size={15} strokeWidth={1.7} aria-hidden />
          انتخاب‌های قبلی شما
        </p>
        <span className="flex items-center gap-1">
          {entries.length > 1 && (
            <button type="button" data-testid="previous-apply-all" onClick={() => applyMany(entries)} className="rounded-lg px-1.5 py-1 text-[11px] font-medium text-slate-500 active:bg-slate-200">
              اعمال همه
            </button>
          )}
          <button type="button" aria-label="پاک کردن انتخاب‌های قبلی" data-testid="previous-forget" onClick={forgetPrevious} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 active:bg-slate-200">
            <X size={15} strokeWidth={2} aria-hidden />
          </button>
        </span>
      </div>
      <ul className="flex flex-wrap gap-2">
        {entries.map(e => (
          <li key={e.name}>
            <button
              type="button"
              aria-label={`افزودن ${e.label}`}
              // the specialty and the neighbourhood are pages (a path), so they go through the same door as «اعمال همه»
              onClick={() => (e.name === 'category' || e.name === 'area' ? applyMany([e]) : handleChange(e.name, e.value))}
              className="inline-flex h-8 items-center rounded-full border border-slate-200 bg-white px-3 text-[13px] text-slate-600 transition-colors active:bg-slate-100"
            >
              {e.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** A long list (neighbourhood, …) folded into one row: title + the current choice; a tap opens the list, a pick closes it again. */
export const CollapsibleListSection = ({ filter, icon }: { filter: any; icon?: string }) => {
  const [open, setOpen] = useState(false);
  const { filters: selected } = useFilterChange();
  const current = filter.items?.find((i: any) => i.value === selected?.[filter.name]);
  return (
    <section id={`fs-${filter.name}`} className="border-t border-slate-100 py-1">
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className="flex min-h-[56px] w-full items-center justify-between gap-3 text-right active:opacity-70">
        <span className="inline-flex items-center gap-2.5 text-[15px] font-semibold text-[#222]">
          {icon && <FilterIcon name={icon} />}
          {filter.title}
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={classNames('line-clamp-1 text-sm', current ? 'font-bold text-primary' : 'text-slate-400')}>{current ? current.title : 'همه'}</span>
          {chevron(open)}
        </span>
      </button>
      <div className={classNames('grid transition-[grid-template-rows] duration-300 ease-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
        <div className="overflow-hidden">
          <div className="pb-2">{open && <OptionListSection filter={filter} onDone={() => setOpen(false)} />}</div>
        </div>
      </div>
    </section>
  );
};

/**
 * The same switch filter as before (checked state and handleChange are identical), drawn as a checkbox row — a SQUARE box with a tick,
 * the way Booking.com draws filters you can combine («خوش برخورد» + «محبوب» + …). A round mark would read as «pick one of these».
 */
const SwitchRow = ({ title, name, disabled }: { title: string; name: string; disabled?: boolean }) => {
  const { handleChange, filters } = useFilterChange();
  const on = !!filters[name];
  return (
    <label
      data-testid={`switch-row-${name}`}
      aria-disabled={disabled || undefined}
      className={classNames('group min-h-[52px] py-2 flex items-center justify-between gap-3 select-none', disabled ? 'cursor-default opacity-45' : 'cursor-pointer')}
    >
      <input type="checkbox" className="peer sr-only" checked={on} disabled={disabled} onChange={e => handleChange(name, e.target.checked)} />
      {/* icon + title first (like every other section's heading), the box at the far end where the eye looks for the choice */}
      <span className="flex min-w-0 items-center gap-2.5">
        <FilterIcon name={name} className={on ? '!text-primary' : undefined} />
        <span className={classNames('text-[15px] transition-colors', on ? 'font-bold text-[#222]' : 'text-[#222]')}>{title}</span>
        {/* the search has no such doctor with the current choices: the row keeps its place instead of vanishing */}
        {disabled && <span className="text-xs text-slate-500">بدون نتیجه</span>}
      </span>
      <span
        aria-hidden
        className={classNames(
          'flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md border-[1.5px] transition-all duration-150 group-active:scale-90',
          'peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40',
          on ? 'border-primary bg-primary' : 'border-slate-400 bg-white',
        )}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={classNames('transition-transform duration-150', on ? 'scale-100' : 'scale-0')}>
          <path d="m3 7.4 2.6 2.6L11 4.4" />
        </svg>
      </span>
    </label>
  );
};

/** Any other radio/switch filter of the backend (neighbourhood, «خوش برخورد», …): rows in the small sheet, the old components in the full list. */
export const OtherFilterSection = ({ filter, onDone }: { filter: any; onDone?: () => void }) => (
  <div id={`fs-${filter.name}`}>
    {filter.type === 'radio' && (onDone ? <OptionListSection filter={filter} onDone={onDone} fill /> : <RadioFilter title={filter.title} items={filter.items} name={filter.name} />)}
    {filter.type === 'switch' && (
      <SwitchRow title={filter.title} name={filter.name} disabled={filter.disabled} />
    )}
  </div>
);
