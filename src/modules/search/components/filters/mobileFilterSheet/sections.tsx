import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import { Category, useSearch } from '@/modules/search/hooks/useSearch';
import classNames from '@/common/utils/classNames';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ComponentType, ReactNode, useEffect, useState } from 'react';
import { freeturnItems } from '../sort';
import {
  RefIconAllGenders,
  RefIconAllServices,
  RefIconClinic,
  RefIconFemaleDoctor,
  RefIconHospital,
  RefIconInPersonConsult,
  RefIconMaleDoctor,
  RefIconMedicalCenter,
  RefIconOnlineConsult,
  RefIconProps,
  RefIconStethoscope,
} from './icons';

const RadioFilter = dynamic(() => import('../advancedSearch/sections/radio'));
const SwitchFilter = dynamic(() => import('../advancedSearch/sections/switch'));

type Icon = ComponentType<RefIconProps>;

/** Filters drawn by dedicated sections below; any other radio/switch filter of the backend uses <OtherFilterSection />. */
export const HANDLED_FILTERS = ['result_type', 'gender', 'turn_type', 'degree', 'freeturn'];

const RESULT_TYPE_ICON = (value: string): Icon => {
  if (value.includes('کلینیک') || value.includes('مراکز')) return RefIconMedicalCenter;
  if (value.includes('بیمارستانی')) return RefIconHospital;
  if (value.includes('مطبی')) return RefIconClinic;
  return RefIconStethoscope;
};
const GENDER_ICON: Record<string, Icon> = { male: RefIconMaleDoctor, female: RefIconFemaleDoctor };
const TURN_TYPE_ICON: Record<string, Icon> = { 'non-consult': RefIconInPersonConsult, consult: RefIconOnlineConsult };
const TURN_TYPE_LABEL: Record<string, string> = { 'non-consult': 'نوبت حضوری', consult: 'ویزیت آنلاین' };

export const faNum = (n: number) => n.toLocaleString('fa-IR');

// Paziresh24 look: primary #3861fb, 8px radius, neutral greys (same tokens as FilterChip / Button).
const ACTIVE = 'border-primary bg-[#EEF2FF] text-primary';
const IDLE = 'border-slate-200 bg-white text-slate-700';

const cardClass = (active: boolean) => classNames('relative rounded-xl border transition-colors active:bg-slate-50', active ? ACTIVE : IDLE);
const pillClass = (active: boolean) =>
  classNames('px-3 h-9 rounded-lg border text-xs transition-colors active:bg-slate-50 inline-flex items-center', active ? `${ACTIVE} font-bold` : `${IDLE} font-medium`);

const Check = () => (
  <span aria-hidden className="absolute top-1.5 left-1.5 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m2.5 6.2 2.3 2.3L9.5 3.6" />
    </svg>
  </span>
);

const Chevron = ({ open }: { open: boolean }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    aria-hidden
    className={classNames('shrink-0 transition-transform duration-200', open ? '-rotate-90 text-primary' : 'text-slate-400')}
  >
    <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ClearLink = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="text-xs font-bold text-primary whitespace-nowrap">
    پاک کردن
  </button>
);

/** Heading row + body. In the single-filter sheet the modal header already names the filter, so `hideTitle` keeps only the clear link. */
export const Section = ({ id, title, action, hideTitle, children }: { id: string; title: string; action?: ReactNode; hideTitle?: boolean; children: ReactNode }) => (
  <section id={`fs-${id}`}>
    {(!hideTitle || action) && (
      <div className={classNames('flex items-center mb-3 px-0.5', hideTitle ? 'justify-end' : 'justify-between')}>
        {!hideTitle && <h3 className="text-sm font-bold text-slate-800 whitespace-nowrap">{title}</h3>}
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
  return { selected, isOn, clear, toggle };
};

export const SpecialtySection = ({ onDone, hideTitle, defaultOpen }: SectionProps & { defaultOpen?: boolean }) => {
  const { categories, selectedCategory, selectedSubCategory } = useSearch();
  const [open, setOpen] = useState(!!defaultOpen);
  const [openCategory, setOpenCategory] = useState<string | undefined>(selectedCategory?.value);
  // the list opens with the current specialty already expanded: bring it into view so its sub-specialties are not cut off below the fold
  const listVisible = hideTitle || open;
  useEffect(() => {
    if (!listVisible || !selectedCategory?.value) return;
    const t = setTimeout(() => document.getElementById(`fs-cat-${selectedCategory.value}`)?.scrollIntoView?.({ block: 'start' }), 120);
    return () => clearTimeout(t);
  }, [listVisible, selectedCategory?.value]);
  if (!categories?.length) return null;
  const label = selectedSubCategory?.title ?? selectedCategory?.title;

  return (
    <Section id="category" title="تخصص‌ها" hideTitle={hideTitle}>
      {!hideTitle && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(v => !v)}
          className={classNames('w-full px-3.5 h-12 rounded-xl border flex items-center justify-between gap-2 transition-colors', label ? ACTIVE : IDLE)}
        >
          <span className={classNames('text-sm line-clamp-1 text-right', label ? 'font-bold' : 'font-medium text-slate-500')}>{label ?? 'همهٔ تخصص‌ها — انتخاب کنید'}</span>
          <Chevron open={open} />
        </button>
      )}

      {(hideTitle || open) && (
        <ul className={classNames('overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100', hideTitle ? 'max-h-[60vh]' : 'mt-2.5 max-h-[52vh]')} data-testid="specialty-list">
          {categories.map((item: Category) => {
            const subs = item.sub_categories ?? [];
            const isOpen = openCategory === item.value;
            const isCurrent = selectedCategory?.value === item.value;
            return (
              <li key={item.value} id={`fs-cat-${item.value}`}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenCategory(isOpen ? undefined : item.value)}
                  className={classNames('w-full px-3.5 h-12 flex items-center justify-between gap-2 text-right', isOpen && 'bg-slate-50')}
                >
                  <span className={classNames('text-sm', isCurrent ? 'font-bold text-primary' : 'font-medium text-slate-800')}>{item.title}</span>
                  <span className="flex items-center gap-2">
                    {subs.length > 0 && <span className="text-[11px] text-slate-400">{faNum(subs.length)} زیرتخصص</span>}
                    <Chevron open={isOpen} />
                  </span>
                </button>
                {isOpen && (
                  <div className="px-3.5 pb-3.5 pt-1 bg-slate-50 flex flex-wrap gap-2" data-testid="sub-categories">
                    <Link href={item.url} shallow className={pillClass(isCurrent && !selectedSubCategory)} onClick={onDone}>
                      همه {item.title}
                    </Link>
                    {subs.map(sub => (
                      <Link key={sub.value} href={sub.url} shallow className={pillClass(selectedSubCategory?.value === sub.value)} onClick={onDone}>
                        {sub.title}
                      </Link>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
};

export const ResultTypeSection = ({ onDone, hideTitle }: SectionProps) => {
  const group = useGroup('result_type');
  const { isOn, toggle } = useSelection(onDone);
  if (!group?.items?.length) return null;
  return (
    <Section id="result_type" title={group.title || 'نوع نتایج'} hideTitle={hideTitle}>
      <div className="grid grid-cols-2 gap-2.5">
        {group.items.map((item: any) => {
          const Illustration = RESULT_TYPE_ICON(item.value);
          const active = isOn('result_type', item.value);
          return (
            <button key={item.value} type="button" aria-pressed={active} onClick={() => toggle('result_type', item.value)} className={classNames(cardClass(active), 'p-2.5 min-h-[68px] text-right flex items-center gap-2.5')}>
              {active && <Check />}
              <span className="w-10 h-10 rounded-lg bg-white border border-slate-100 flex items-center justify-center shrink-0">
                <Illustration size={28} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs leading-5 font-bold">{item.title}</span>
                {item.count ? <span className="block text-[11px] text-slate-400 font-medium">{faNum(item.count)} نتیجه</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    </Section>
  );
};

const ChoiceCards = ({ name, group, all, icons, labels, size, onDone }: { name: string; group: any; all: { label: string; icon: Icon }; icons: Record<string, Icon>; labels?: (item: any) => string; size: number; onDone?: () => void }) => {
  const { selected, isOn, clear, toggle } = useSelection(onDone);
  const AllIcon = all.icon;
  return (
    <div className="grid grid-cols-3 gap-2.5">
      <button type="button" aria-pressed={!selected?.[name]} onClick={() => clear(name)} className={classNames(cardClass(!selected?.[name]), 'p-2.5 flex flex-col items-center gap-1.5')}>
        {!selected?.[name] && <Check />}
        <span className="w-11 h-11 rounded-lg bg-white border border-slate-100 flex items-center justify-center">
          <AllIcon size={size} />
        </span>
        <span className="text-xs font-bold whitespace-nowrap">{all.label}</span>
      </button>
      {group.items.map((item: any) => {
        const Illustration = icons[item.value] ?? AllIcon;
        const active = isOn(name, item.value);
        return (
          <button key={item.value} type="button" aria-pressed={active} onClick={() => toggle(name, item.value)} className={classNames(cardClass(active), 'p-2.5 flex flex-col items-center gap-1.5')}>
            {active && <Check />}
            <span className="w-11 h-11 rounded-lg bg-white border border-slate-100 flex items-center justify-center">
              <Illustration size={size} />
            </span>
            <span className="text-xs font-bold whitespace-nowrap">{labels ? labels(item) : item.title}</span>
          </button>
        );
      })}
    </div>
  );
};

export const GenderSection = ({ onDone, hideTitle }: SectionProps) => {
  const group = useGroup('gender');
  const { selected, clear } = useSelection(onDone);
  if (!group?.items?.length) return null;
  return (
    <Section id="gender" title={group.title || 'جنسیت پزشک'} hideTitle={hideTitle} action={selected?.gender ? <ClearLink onClick={() => clear('gender')} /> : null}>
      <ChoiceCards name="gender" group={group} all={{ label: 'همه', icon: RefIconAllGenders }} icons={GENDER_ICON} labels={item => `پزشک ${item.title}`} size={32} onDone={onDone} />
    </Section>
  );
};

export const TurnTypeSection = ({ onDone, hideTitle }: SectionProps) => {
  const group = useGroup('turn_type');
  const { selected, clear } = useSelection(onDone);
  if (!group?.items?.length) return null;
  return (
    <Section id="turn_type" title={group.title || 'خدمت'} hideTitle={hideTitle} action={selected?.turn_type ? <ClearLink onClick={() => clear('turn_type')} /> : null}>
      <ChoiceCards name="turn_type" group={group} all={{ label: 'همه خدمات', icon: RefIconAllServices }} icons={TURN_TYPE_ICON} labels={item => TURN_TYPE_LABEL[item.value] ?? item.title} size={28} onDone={onDone} />
    </Section>
  );
};

export const DegreeSection = ({ onDone, hideTitle }: SectionProps) => {
  const group = useGroup('degree');
  const { selected, isOn, clear, toggle } = useSelection(onDone);
  if (!group?.items?.length) return null;
  return (
    <Section id="degree" title={group.title || 'درجه علمی'} hideTitle={hideTitle} action={selected?.degree ? <ClearLink onClick={() => clear('degree')} /> : null}>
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

export const FreeturnSection = ({ onDone, hideTitle }: SectionProps) => {
  const { selected, isOn, clear, toggle } = useSelection(onDone);
  const hasValue = !!selected?.freeturn && selected.freeturn !== 'all';
  return (
    <Section id="freeturn" title="اولین نوبت خالی" hideTitle={hideTitle} action={hasValue ? <ClearLink onClick={() => clear('freeturn')} /> : null}>
      <div className="flex flex-wrap gap-2">
        {Object.entries(freeturnItems).map(([value, label]) => {
          const active = value === 'all' ? !hasValue : isOn('freeturn', value);
          return (
            <button key={value} type="button" aria-pressed={active} onClick={() => (value === 'all' ? clear('freeturn') : toggle('freeturn', value))} className={pillClass(active)}>
              {label}
            </button>
          );
        })}
      </div>
    </Section>
  );
};

/** Any other radio/switch filter of the backend (neighbourhood, «خوش برخورد», …): the old components, unchanged behaviour. */
export const OtherFilterSection = ({ filter, onDone }: { filter: any; onDone?: () => void }) => (
  <div id={`fs-${filter.name}`}>
    {filter.type === 'radio' && <RadioFilter title={filter.title} items={filter.items} name={filter.name} onChange={onDone} />}
    {filter.type === 'switch' && <SwitchFilter title={filter.title} name={filter.name} />}
  </div>
);
