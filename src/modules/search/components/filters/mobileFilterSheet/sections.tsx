import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import { useSearch } from '@/modules/search/hooks/useSearch';
import classNames from '@/common/utils/classNames';
import dynamic from 'next/dynamic';
import { ComponentType, ReactNode } from 'react';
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

const cardClass = (active: boolean) => classNames('rounded-xl border transition-colors active:bg-slate-50', active ? ACTIVE : IDLE);
const pillClass = (active: boolean) => classNames('px-3 h-9 rounded-lg border text-xs transition-colors active:bg-slate-50 inline-flex items-center', active ? `${ACTIVE} font-bold` : `${IDLE} font-medium`);

const Radio = ({ active }: { active: boolean }) => (
  <span aria-hidden className={classNames('w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0', active ? 'border-primary' : 'border-slate-300')}>
    {active && <span className="w-2.5 h-2.5 rounded-full bg-primary" />}
  </span>
);

/** Heading row + body. In the single-filter sheet the modal header already names the filter, so `hideTitle` drops it. */
export const Section = ({ id, title, icon, action, hideTitle, children }: { id: string; title: string; icon?: string; action?: ReactNode; hideTitle?: boolean; children: ReactNode }) => (
  <section id={`fs-${id}`}>
    {(!hideTitle || action) && (
      <div className={classNames('flex items-center mb-3 px-0.5', hideTitle ? 'justify-end' : 'justify-between')}>
        {!hideTitle && (
          <h3 className="text-sm font-bold text-slate-800 whitespace-nowrap inline-flex items-center gap-2">
            {icon && (
              // eslint-disable-next-line @next/next/no-img-element
              <span aria-hidden className="w-7 h-7 shrink-0 flex items-center justify-center">
                <img src={`/images/filter-icons/${icon}.png`} alt="" className="max-w-full max-h-full object-contain" />
              </span>
            )}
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
    <Section id="category" title="تخصص‌ها">
      <button type="button" onClick={onOpen} className={classNames('w-full px-3.5 h-12 rounded-xl border flex items-center justify-between gap-2 transition-colors', label ? ACTIVE : IDLE)}>
        <span className={classNames('text-sm line-clamp-1 text-right', label ? 'font-bold' : 'font-medium text-slate-500')}>{label ?? 'انتخاب کنید'}</span>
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
    <Section id="result_type" icon="hospital_affiliation" title={group.title || 'نوع نتایج'} hideTitle={hideTitle}>
      <div className="grid grid-cols-2 gap-2.5">
        {group.items.map((item: any) => {
          const Illustration = RESULT_TYPE_ICON(item.value);
          const active = isOn('result_type', item.value);
          return (
            <button key={item.value} type="button" aria-pressed={active} onClick={() => toggle('result_type', item.value)} className={classNames(cardClass(active), 'p-2.5 min-h-[68px] text-right flex items-center gap-2.5')}>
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
  if (!group?.items?.length) return null;
  return (
    <Section id="gender" title={group.title || 'جنسیت پزشک'} hideTitle={hideTitle}>
      <ChoiceCards name="gender" group={group} all={{ label: 'همه', icon: RefIconAllGenders }} icons={GENDER_ICON} labels={item => `پزشک ${item.title}`} size={32} onDone={onDone} />
    </Section>
  );
};

export const TurnTypeSection = ({ onDone, hideTitle }: SectionProps) => {
  const group = useGroup('turn_type');
  if (!group?.items?.length) return null;
  return (
    <Section id="turn_type" icon="turn_type" title={group.title || 'خدمت'} hideTitle={hideTitle}>
      <ChoiceCards name="turn_type" group={group} all={{ label: 'همه خدمات', icon: RefIconAllServices }} icons={TURN_TYPE_ICON} labels={item => TURN_TYPE_LABEL[item.value] ?? item.title} size={28} onDone={onDone} />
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
      <div className="grid grid-cols-2 gap-2.5">
        {Object.entries(freeturnItems).map(([value, label]) => {
          const active = selected?.freeturn === value;
          return (
            <button key={value} type="button" aria-pressed={active} onClick={() => choose('freeturn', value)} className={classNames(cardClass(active), 'px-3 h-12 flex items-center justify-between gap-2 text-right')}>
              <span className={classNames('text-xs', active ? 'font-bold' : 'font-medium')}>{label}</span>
              <Radio active={active} />
            </button>
          );
        })}
      </div>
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
    <ul className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden" data-testid="sort-list">
      {entries.map(([value, label]) => {
        const active = selected?.sortBy === value;
        return (
          <li key={value}>
            <button type="button" aria-pressed={active} onClick={() => choose('sortBy', value)} className={classNames('w-full px-4 h-[52px] flex items-center justify-between gap-3 text-right active:bg-slate-50', active && 'bg-[#EEF2FF]')}>
              <span className={classNames('text-sm', active ? 'font-bold text-primary' : 'font-medium text-slate-800')}>{label}</span>
              <Radio active={active} />
            </button>
          </li>
        );
      })}
    </ul>
  );
};

/** Radio filter as rows (neighbourhood, …): the same items and the same link/click behaviour as the old RadioFilter. */
export const OptionListSection = ({ filter, onDone }: { filter: any; onDone?: () => void }) => {
  const { filters: selected, handleChange, goTo } = useFilterChange();
  const items: any[] = filter.items ?? [];
  const pick = (item: any) => {
    if (item.href) goTo(item.href);
    else handleChange(filter.name, item.value);
    onDone?.();
  };
  return (
    <ul id={`fs-${filter.name}`} className="max-h-[60vh] overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100" data-testid="option-list">
      {items.map(item => {
        const active = selected?.[filter.name] === item.value;
        return (
          <li key={item.value}>
            <button type="button" aria-pressed={active} onClick={() => pick(item)} className={classNames('w-full px-4 h-[52px] flex items-center gap-3 text-right active:bg-slate-50', active && 'bg-[#EEF2FF]')}>
              <Radio active={active} />
              <span className={classNames('flex-1 text-sm', active ? 'font-bold text-primary' : 'font-medium text-slate-800')}>{item.title}</span>
              {item.count ? <span className="text-[11px] text-slate-400">{faNum(item.count)}</span> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
};

/** Any other radio/switch filter of the backend (neighbourhood, «خوش برخورد», …): rows in the small sheet, the old components in the full list. */
export const OtherFilterSection = ({ filter, onDone }: { filter: any; onDone?: () => void }) => (
  <div id={`fs-${filter.name}`}>
    {filter.type === 'radio' && (onDone ? <OptionListSection filter={filter} onDone={onDone} /> : <RadioFilter title={filter.title} items={filter.items} name={filter.name} />)}
    {filter.type === 'switch' && (
      <div className="px-4 h-[52px] rounded-xl border border-slate-200 bg-white flex flex-col justify-center">
        <SwitchFilter title={filter.title} name={filter.name} />
      </div>
    )}
  </div>
);
