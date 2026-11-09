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
  RefIconResetFilters,
  RefIconStethoscope,
} from './icons';

const RadioFilter = dynamic(() => import('../advancedSearch/sections/radio'));
const SwitchFilter = dynamic(() => import('../advancedSearch/sections/switch'));

type Icon = ComponentType<RefIconProps>;

/** Which section the sheet should scroll to when it opens (a top chip was tapped). `n` makes the same name re-trigger. */
export interface SheetFocus {
  name: string;
  n: number;
}

// Filters this sheet draws itself; the other radio/switch filters of the backend follow at the bottom with their old components.
const HANDLED = ['result_type', 'gender', 'turn_type', 'degree', 'freeturn'];

const RESULT_TYPE_ICON = (value: string): Icon => {
  if (value.includes('کلینیک') || value.includes('مراکز')) return RefIconMedicalCenter;
  if (value.includes('بیمارستانی')) return RefIconHospital;
  if (value.includes('مطبی')) return RefIconClinic;
  return RefIconStethoscope;
};
const GENDER_ICON: Record<string, Icon> = { male: RefIconMaleDoctor, female: RefIconFemaleDoctor };
const TURN_TYPE_ICON: Record<string, Icon> = { 'non-consult': RefIconInPersonConsult, consult: RefIconOnlineConsult };
const TURN_TYPE_LABEL: Record<string, string> = { 'non-consult': 'نوبت حضوری', consult: 'ویزیت آنلاین' };

const faNum = (n: number) => n.toLocaleString('fa-IR');

const Check = () => (
  <span aria-hidden className="absolute top-1.5 left-1.5 w-4 h-4 rounded-full bg-[#0E7490] flex items-center justify-center">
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
    className={classNames('shrink-0 transition-transform duration-200', open ? '-rotate-90 text-[#0E7490]' : 'text-slate-400')}
  >
    <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Section = ({
  id,
  title,
  hint,
  action,
  flash,
  first,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  action?: ReactNode;
  flash?: boolean;
  first?: boolean;
  children: ReactNode;
}) => (
  <section
    id={`fs-${id}`}
    className={classNames('scroll-mt-3 rounded-2xl transition-shadow duration-500', !first && 'pt-5 border-t border-slate-100', flash && 'shadow-[0_0_0_3px_rgba(14,116,144,0.22)]')}
  >
    <div className="flex items-baseline justify-between mb-3 px-0.5">
      <div className="flex items-baseline gap-2 min-w-0">
        <h3 className="text-[13.5px] font-extrabold text-[#0B3B60] whitespace-nowrap">{title}</h3>
        {hint && <span className="text-[11px] text-slate-400 truncate">{hint}</span>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const ClearLink = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="text-[11.5px] font-bold text-[#0E7490] whitespace-nowrap">
    پاک کردن
  </button>
);

const cardClass = (active: boolean) =>
  classNames(
    'relative rounded-2xl border transition-all active:scale-[0.98]',
    active ? 'bg-[#F0F9FF] border-[#0E7490] text-[#0B3B60] shadow-[0_4px_14px_rgba(14,116,144,0.14)]' : 'bg-white border-slate-200 text-slate-700',
  );

const pillClass = (active: boolean) =>
  classNames(
    'px-3 py-1.5 rounded-xl border text-[12px] leading-5 transition-all active:scale-[0.98]',
    active ? 'border-[#0E7490] bg-[#F0F9FF] text-[#0B3B60] font-extrabold' : 'border-slate-200 bg-white text-slate-600 font-semibold',
  );

interface MobileFilterSheetProps {
  onClose: () => void;
  onRemoveAll: () => void;
  focus?: SheetFocus;
}

export const MobileFilterSheet = ({ onClose, onRemoveAll, focus }: MobileFilterSheetProps) => {
  const { filters: backendFilters, categories, selectedCategory, selectedSubCategory, total, isLoading } = useSearch();
  const { handleChange, removeFilter, filters: selected } = useFilterChange();
  const [specialtyOpen, setSpecialtyOpen] = useState(focus?.name === 'category');
  const [openCategory, setOpenCategory] = useState<string | undefined>(selectedCategory?.value);
  const [flash, setFlash] = useState<string | undefined>();

  // A top chip (جنسیت، تخصص، …) opened the sheet: bring its section into view and flash it, so the sheet answers the tap.
  useEffect(() => {
    if (!focus?.name) return;
    if (focus.name === 'category') setSpecialtyOpen(true);
    const t = setTimeout(() => {
      document.getElementById(`fs-${focus.name}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      setFlash(focus.name);
    }, 180);
    const t2 = setTimeout(() => setFlash(undefined), 1800);
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
    };
  }, [focus?.name, focus?.n]);

  const group = (name: string) => backendFilters?.find((f: any) => f.name === name);
  const resultType = group('result_type');
  const gender = group('gender');
  const turnType = group('turn_type');
  const degree = group('degree');
  const others = (backendFilters ?? []).filter((f: any) => !HANDLED.includes(f.name) && ['radio', 'switch'].includes(f.type));

  const isOn = (name: string, value: string) => selected?.[name] === value;
  const toggle = (name: string, value: string) => (isOn(name, value) ? removeFilter(name) : handleChange(name, value));

  const activeCount =
    [...HANDLED, ...others.map((f: any) => f.name)].filter(name => !!selected?.[name] && selected[name] !== 'all' && selected[name] !== 'false').length +
    (selectedCategory ? 1 : 0);

  const specialtyLabel = selectedSubCategory?.title ?? selectedCategory?.title;

  return (
    <div className="flex flex-col pb-28" data-testid="mobile-filter-sheet">
      <div className="space-y-5">
        {activeCount > 0 && (
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-bold bg-[#F0F9FF] text-[#0E7490]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#14B8A6]" />
              {faNum(activeCount)} فیلتر فعال
            </span>
          </div>
        )}

        {/* ۱. تخصص‌ها: همهٔ تخصص‌های پاسخ جستجو؛ با لمس هر کدام، زیرتخصص‌هایش زیر همان باز می‌شود */}
        {categories?.length > 0 && (
          <Section id="category" title="تخصص‌ها" first flash={flash === 'category'}>
            <button
              type="button"
              aria-expanded={specialtyOpen}
              onClick={() => setSpecialtyOpen(v => !v)}
              className={classNames(
                'w-full px-3.5 py-3 rounded-2xl border flex items-center justify-between gap-2 transition-colors',
                specialtyLabel ? 'bg-[#F0F9FF] border-[#0E7490]' : 'bg-white border-slate-200',
              )}
            >
              <span className={classNames('text-[12.5px] line-clamp-1 text-right', specialtyLabel ? 'font-extrabold text-[#0B3B60]' : 'font-medium text-slate-500')}>
                {specialtyLabel ?? 'همهٔ تخصص‌ها — انتخاب کنید'}
              </span>
              <Chevron open={specialtyOpen} />
            </button>

            {specialtyOpen && (
              <ul className="mt-2.5 max-h-[52vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100" data-testid="specialty-list">
                {categories.map((item: Category) => {
                  const subs = item.sub_categories ?? [];
                  const isOpen = openCategory === item.value;
                  const isCurrent = selectedCategory?.value === item.value;
                  return (
                    <li key={item.value}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenCategory(isOpen ? undefined : item.value)}
                        className={classNames('w-full px-3.5 py-3 flex items-center justify-between gap-2 text-right', isOpen && 'bg-[#F8FAFC]')}
                      >
                        <span className={classNames('text-[12.5px]', isCurrent ? 'font-extrabold text-[#0E7490]' : 'font-bold text-slate-700')}>{item.title}</span>
                        <span className="flex items-center gap-2">
                          {subs.length > 0 && <span className="text-[10.5px] text-slate-400">{faNum(subs.length)} زیرتخصص</span>}
                          <Chevron open={isOpen} />
                        </span>
                      </button>
                      {isOpen && (
                        <div className="px-3.5 pb-3.5 pt-1 bg-[#F8FAFC] flex flex-wrap gap-1.5" data-testid="sub-categories">
                          <Link href={item.url} shallow className={pillClass(isCurrent && !selectedSubCategory)} onClick={onClose}>
                            همه {item.title}
                          </Link>
                          {subs.map(sub => (
                            <Link key={sub.value} href={sub.url} shallow className={pillClass(selectedSubCategory?.value === sub.value)} onClick={onClose}>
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
        )}

        {/* ۲. نوع نتایج: ۲×۲ */}
        {resultType && resultType.items?.length > 0 && (
          <Section id="result_type" title={resultType.title || 'نوع نتایج'} flash={flash === 'result_type'}>
            <div className="grid grid-cols-2 gap-2.5">
              {resultType.items.map((item: any) => {
                const Illustration = RESULT_TYPE_ICON(item.value);
                const active = isOn('result_type', item.value);
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggle('result_type', item.value)}
                    className={classNames(cardClass(active), 'p-2.5 min-h-[68px] text-right flex items-center gap-2.5')}
                  >
                    {active && <Check />}
                    <span className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm">
                      <Illustration size={28} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] leading-[18px] font-extrabold">{item.title}</span>
                      {item.count ? <span className="block text-[10.5px] text-slate-400 font-medium mt-0.5">{faNum(item.count)} نتیجه</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {/* ۳. جنسیت پزشک: همه / آقا / خانم */}
        {gender && gender.items?.length > 0 && (
          <Section id="gender" title={gender.title || 'جنسیت پزشک'} flash={flash === 'gender'} action={selected?.gender ? <ClearLink onClick={() => removeFilter('gender')} /> : null}>
            <div className="grid grid-cols-3 gap-2.5">
              <button type="button" aria-pressed={!selected?.gender} onClick={() => removeFilter('gender')} className={classNames(cardClass(!selected?.gender), 'p-2.5 flex flex-col items-center gap-1.5')}>
                {!selected?.gender && <Check />}
                <span className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center shadow-sm">
                  <RefIconAllGenders size={34} />
                </span>
                <span className="text-[12px] font-extrabold whitespace-nowrap">همه</span>
              </button>
              {gender.items.map((item: any) => {
                const Illustration = GENDER_ICON[item.value] ?? RefIconAllGenders;
                const active = isOn('gender', item.value);
                return (
                  <button key={item.value} type="button" aria-pressed={active} onClick={() => toggle('gender', item.value)} className={classNames(cardClass(active), 'p-2.5 flex flex-col items-center gap-1.5')}>
                    {active && <Check />}
                    <span className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center shadow-sm">
                      <Illustration size={34} />
                    </span>
                    <span className="text-[12px] font-extrabold whitespace-nowrap">پزشک {item.title}</span>
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {/* ۴. خدمت: همه / حضوری / آنلاین */}
        {turnType && turnType.items?.length > 0 && (
          <Section id="turn_type" title={turnType.title || 'خدمت'} flash={flash === 'turn_type'} action={selected?.turn_type ? <ClearLink onClick={() => removeFilter('turn_type')} /> : null}>
            <div className="grid grid-cols-3 gap-2.5">
              <button type="button" aria-pressed={!selected?.turn_type} onClick={() => removeFilter('turn_type')} className={classNames(cardClass(!selected?.turn_type), 'p-2.5 flex flex-col items-center gap-1.5')}>
                {!selected?.turn_type && <Check />}
                <span className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-sm">
                  <RefIconAllServices size={26} />
                </span>
                <span className="text-[11.5px] font-extrabold whitespace-nowrap">همه خدمات</span>
              </button>
              {turnType.items.map((item: any) => {
                const Illustration = TURN_TYPE_ICON[item.value] ?? RefIconAllServices;
                const active = isOn('turn_type', item.value);
                return (
                  <button key={item.value} type="button" aria-pressed={active} onClick={() => toggle('turn_type', item.value)} className={classNames(cardClass(active), 'p-2.5 flex flex-col items-center gap-1.5')}>
                    {active && <Check />}
                    <span className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-sm">
                      <Illustration size={26} />
                    </span>
                    <span className="text-[11.5px] font-extrabold whitespace-nowrap">{TURN_TYPE_LABEL[item.value] ?? item.title}</span>
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {/* ۵. درجه علمی: فقط مقادیر واقعی بک‌اند (انتخاب تکی، چون API یک مقدار می‌گیرد) */}
        {degree && degree.items?.length > 0 && (
          <Section id="degree" title={degree.title || 'درجه علمی'} flash={flash === 'degree'} action={selected?.degree ? <ClearLink onClick={() => removeFilter('degree')} /> : null}>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!selected?.degree} onClick={() => removeFilter('degree')} className={pillClass(!selected?.degree)}>
                همه درجات
              </button>
              {degree.items.map((item: any) => (
                <button key={item.value} type="button" aria-pressed={isOn('degree', item.value)} onClick={() => toggle('degree', item.value)} className={pillClass(isOn('degree', item.value))}>
                  {item.title}
                </button>
              ))}
            </div>
          </Section>
        )}

        {/* ۶. اولین نوبت خالی: همان گزینه‌های واقعی پارامتر freeturn */}
        <Section id="freeturn" title="اولین نوبت خالی" flash={flash === 'freeturn'} action={selected?.freeturn && selected.freeturn !== 'all' ? <ClearLink onClick={() => removeFilter('freeturn')} /> : null}>
          <div className="flex flex-wrap gap-2">
            {Object.entries(freeturnItems).map(([value, label]) => {
              const active = value === 'all' ? !selected?.freeturn || selected.freeturn === 'all' : isOn('freeturn', value);
              return (
                <button key={value} type="button" aria-pressed={active} onClick={() => (value === 'all' ? removeFilter('freeturn') : toggle('freeturn', value))} className={pillClass(active)}>
                  {label}
                </button>
              );
            })}
          </div>
        </Section>

        {/* سایر فیلترهای رادیویی/سوئیچی بک‌اند (محله، خوش‌برخورد، …) با همان رفتار قبلی */}
        {others.length > 0 && (
          <Section id="others" title="سایر فیلترها">
            <div className="space-y-3">
              {others.map((item: any) => (
                <div key={item.name} id={`fs-${item.name}`} className={classNames('scroll-mt-3 rounded-xl transition-shadow duration-500', flash === item.name && 'shadow-[0_0_0_3px_rgba(14,116,144,0.22)]')}>
                  {item.type === 'radio' && <RadioFilter title={item.title} items={item.items} name={item.name} />}
                  {item.type === 'switch' && <SwitchFilter title={item.title} name={item.name} />}
                </div>
              ))}
            </div>
          </Section>
        )}
      </div>

      <div className="fixed bottom-0 right-0 z-10 w-full px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white/95 backdrop-blur border-t border-slate-100 grid grid-cols-12 gap-2.5">
        <button
          type="button"
          disabled={isLoading}
          onClick={onClose}
          className="col-span-7 py-3 px-3 rounded-2xl bg-[#2563EB] active:bg-[#1D4ED8] text-white font-extrabold text-[13.5px] text-center whitespace-nowrap shadow-[0_6px_16px_rgba(37,99,235,0.25)] disabled:opacity-60"
        >
          مشاهده {faNum(total ?? 0)} نتیجه
        </button>
        <button
          type="button"
          onClick={onRemoveAll}
          className="col-span-5 py-3 px-2 rounded-2xl border border-slate-200 bg-white text-[#0B3B60] font-extrabold text-[12px] flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <RefIconResetFilters size={14} />
          <span>حذف تمام فیلترها</span>
        </button>
      </div>
    </div>
  );
};

export default MobileFilterSheet;
