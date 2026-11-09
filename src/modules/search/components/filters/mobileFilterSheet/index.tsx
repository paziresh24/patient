import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import { Category, useSearch } from '@/modules/search/hooks/useSearch';
import { useSearchRouting } from '@/modules/search/hooks/useSearchRouting';
import classNames from '@/common/utils/classNames';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ComponentType, ReactNode, useState } from 'react';
import { freeturnItems } from '../sort';
import {
  RefIconAllGenders,
  RefIconAllServices,
  RefIconClinic,
  RefIconFemaleDoctor,
  RefIconHospital,
  RefIconInPersonConsult,
  RefIconMaleDoctor,
  RefIconOnlineConsult,
  RefIconProps,
  RefIconResetFilters,
  RefIconStethoscope,
} from './icons';

const RadioFilter = dynamic(() => import('../advancedSearch/sections/radio'));
const SwitchFilter = dynamic(() => import('../advancedSearch/sections/switch'));

type Icon = ComponentType<RefIconProps>;

// فیلترهایی که این شیت خودش با طراحی جدید می‌کشد؛ بقیهٔ فیلترهای رادیویی/سوئیچی بک‌اند پایین شیت با همان کامپوننت‌های قبلی می‌آیند.
const HANDLED = ['result_type', 'gender', 'turn_type', 'degree', 'freeturn'];

const RESULT_TYPE_UI: Record<string, { icon: Icon; sub: string }> = {
  'فقط پزشکان': { icon: RefIconStethoscope, sub: 'تمامی پزشکان' },
  'پزشکان مطبی': { icon: RefIconClinic, sub: 'مطب و درمانگاه' },
  'پزشکان بیمارستانی': { icon: RefIconHospital, sub: 'شاغل در بیمارستان' },
};
const GENDER_ICON: Record<string, Icon> = { male: RefIconMaleDoctor, female: RefIconFemaleDoctor };
const TURN_TYPE_ICON: Record<string, Icon> = { 'non-consult': RefIconInPersonConsult, consult: RefIconOnlineConsult };
const TURN_TYPE_LABEL: Record<string, string> = { 'non-consult': 'نوبت حضوری', consult: 'ویزیت آنلاین' };

const faNum = (n: number) => n.toLocaleString('fa-IR');

const Section = ({ title, action, children, first }: { title: string; action?: ReactNode; children: ReactNode; first?: boolean }) => (
  <div className={classNames(!first && 'pt-4 border-t border-slate-100')}>
    <div className="flex items-center justify-between mb-2.5 px-0.5">
      <span className="text-[13px] font-extrabold text-[#0B3B60] whitespace-nowrap">{title}</span>
      {action}
    </div>
    {children}
  </div>
);

const cardClass = (active: boolean) =>
  classNames(
    'rounded-2xl border transition-all',
    active ? 'bg-[#F0F9FF] border-[#0E7490] text-[#0B3B60] shadow-[0_4px_14px_rgba(14,116,144,0.12)]' : 'bg-[#F8FAFC] border-slate-200 text-slate-700',
  );

const pillClass = (active: boolean) =>
  classNames(
    'px-3 py-1.5 rounded-xl border text-[12px] whitespace-nowrap transition-all',
    active ? 'border-[#0E7490] bg-[#F0F9FF] text-[#0B3B60] font-extrabold' : 'border-slate-200 bg-[#F8FAFC] text-slate-600 font-semibold',
  );

interface MobileFilterSheetProps {
  onClose: () => void;
  onRemoveAll: () => void;
}

export const MobileFilterSheet = ({ onClose, onRemoveAll }: MobileFilterSheetProps) => {
  const { filters: backendFilters, categories, selectedCategory, selectedSubCategory, total, isLoading } = useSearch();
  const { handleChange, removeFilter, filters: selected } = useFilterChange();
  const { changeRoute } = useSearchRouting();
  const [specialtyOpen, setSpecialtyOpen] = useState(false);

  const group = (name: string) => backendFilters?.find((f: any) => f.name === name);
  const resultType = group('result_type');
  const gender = group('gender');
  const turnType = group('turn_type');
  const degree = group('degree');
  const others = (backendFilters ?? []).filter((f: any) => !HANDLED.includes(f.name) && ['radio', 'switch'].includes(f.type));

  const isOn = (name: string, value: string) => selected?.[name] === value;
  const toggle = (name: string, value: string) => (isOn(name, value) ? removeFilter(name) : handleChange(name, value));

  const activeCount = [...HANDLED, ...others.map((f: any) => f.name)].filter(name => !!selected?.[name] && selected[name] !== 'all').length + (selectedCategory ? 1 : 0);

  const pickCategory = (item: Category) => {
    if (selectedCategory?.value === item.value) return;
    changeRoute({ params: { category: item.value }, query: {}, previousQueries: true });
  };

  return (
    <div className="flex flex-col pb-36" data-testid="mobile-filter-sheet">
      <div className="space-y-5">
        {activeCount > 0 && (
          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F0F9FF] text-[#0E7490]">{faNum(activeCount)} فیلتر فعال</span>
        )}

        {/* ۱. تخصص‌ها: تخصص‌های واقعی از پاسخ جستجو */}
        {categories?.length > 0 && (
          <div>
            <button type="button" aria-expanded={specialtyOpen} onClick={() => setSpecialtyOpen(v => !v)} className="w-full py-1 px-0.5 flex items-center justify-between">
              <span className="text-[13px] font-extrabold text-[#0B3B60] whitespace-nowrap">تخصص‌ها</span>
              <span className="flex items-center gap-1.5">
                <span className={classNames('text-[12px] line-clamp-1', selectedCategory ? 'font-extrabold text-[#0E7490]' : 'font-medium text-slate-500')}>
                  {selectedSubCategory?.title ?? selectedCategory?.title ?? 'انتخاب کنید'}
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={classNames('transition-transform', specialtyOpen ? '-rotate-90 text-[#0E7490]' : 'text-slate-400')}>
                  <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
            {specialtyOpen && (
              <div className="mt-2.5 pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-1.5 max-h-72 overflow-y-auto">
                {categories.map(item => {
                  const active = selectedCategory?.value === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => pickCategory(item)}
                      className={classNames(
                        'px-3 py-2 rounded-xl border text-[12px] text-right flex items-center justify-between gap-1 transition-all',
                        active ? 'bg-[#F0F9FF] border-[#0E7490] text-[#0B3B60] font-extrabold' : 'bg-[#F8FAFC] border-slate-200 text-slate-600 font-semibold',
                      )}
                    >
                      <span className="line-clamp-1">{item.title}</span>
                      <span className={classNames('w-3.5 h-3.5 shrink-0 rounded-full border flex items-center justify-center', active ? 'border-[#0E7490] bg-[#0E7490]' : 'border-slate-300 bg-white')}>
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {selectedCategory?.sub_categories?.length ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="sub-categories">
                <Link href={selectedCategory.url} shallow className={pillClass(!selectedSubCategory)} onClick={onClose}>
                  همه {selectedCategory.title}
                </Link>
                {selectedCategory.sub_categories.map(sub => (
                  <Link key={sub.value} href={sub.url} shallow className={pillClass(selectedSubCategory?.value === sub.value)} onClick={onClose}>
                    {sub.title}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {/* ۲. نوع نتایج: ۲×۲ */}
        {resultType && resultType.items?.length > 0 && (
          <Section title={resultType.title || 'نوع نتایج'}>
            <div className="grid grid-cols-2 gap-2.5">
              {resultType.items.map((item: any) => {
                const ui = RESULT_TYPE_UI[item.value] ?? { icon: RefIconStethoscope, sub: '' };
                const Illustration = ui.icon;
                const active = isOn('result_type', item.value);
                return (
                  <button key={item.value} type="button" aria-pressed={active} onClick={() => toggle('result_type', item.value)} className={classNames(cardClass(active), 'p-2.5 text-right flex items-center gap-2.5')}>
                    <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm">
                      <Illustration size={28} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-extrabold whitespace-nowrap">{item.title}</div>
                      <div className="text-[10px] text-slate-400 font-medium whitespace-nowrap mt-0.5">
                        {item.count ? `${faNum(item.count)} نتیجه` : ui.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {/* ۳. جنسیت پزشک: همه / آقا / خانم */}
        {gender && gender.items?.length > 0 && (
          <Section title={gender.title || 'جنسیت پزشک'}>
            <div className="grid grid-cols-3 gap-2.5">
              <button type="button" aria-pressed={!selected?.gender} onClick={() => removeFilter('gender')} className={classNames(cardClass(!selected?.gender), 'p-2.5 flex flex-col items-center gap-1.5')}>
                <span className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center"><RefIconAllGenders size={34} /></span>
                <span className="text-[12px] font-extrabold whitespace-nowrap">همه</span>
              </button>
              {gender.items.map((item: any) => {
                const Illustration = GENDER_ICON[item.value] ?? RefIconAllGenders;
                const active = isOn('gender', item.value);
                return (
                  <button key={item.value} type="button" aria-pressed={active} onClick={() => toggle('gender', item.value)} className={classNames(cardClass(active), 'p-2.5 flex flex-col items-center gap-1.5')}>
                    <span className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center"><Illustration size={34} /></span>
                    <span className="text-[12px] font-extrabold whitespace-nowrap">پزشک {item.title}</span>
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {/* ۴. خدمت: همه / حضوری / آنلاین */}
        {turnType && turnType.items?.length > 0 && (
          <Section title={turnType.title || 'خدمت'}>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" aria-pressed={!selected?.turn_type} onClick={() => removeFilter('turn_type')} className={classNames(cardClass(!selected?.turn_type), 'p-2.5 flex flex-col items-center gap-1.5')}>
                <span className="w-10 h-10 rounded-xl bg-white flex items-center justify-center"><RefIconAllServices size={26} /></span>
                <span className="text-[11.5px] font-extrabold whitespace-nowrap">همه خدمات</span>
              </button>
              {turnType.items.map((item: any) => {
                const Illustration = TURN_TYPE_ICON[item.value] ?? RefIconAllServices;
                const active = isOn('turn_type', item.value);
                return (
                  <button key={item.value} type="button" aria-pressed={active} onClick={() => toggle('turn_type', item.value)} className={classNames(cardClass(active), 'p-2.5 flex flex-col items-center gap-1.5')}>
                    <span className="w-10 h-10 rounded-xl bg-white flex items-center justify-center"><Illustration size={26} /></span>
                    <span className="text-[11.5px] font-extrabold whitespace-nowrap">{TURN_TYPE_LABEL[item.value] ?? item.title}</span>
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        {/* ۵. درجه علمی: فقط مقادیر واقعی بک‌اند (انتخاب تکی، چون API یک مقدار می‌گیرد) */}
        {degree && degree.items?.length > 0 && (
          <Section
            title={degree.title || 'درجه علمی'}
            action={
              selected?.degree ? (
                <button type="button" onClick={() => removeFilter('degree')} className="text-[11px] font-bold text-[#0E7490]">
                  پاک کردن
                </button>
              ) : null
            }
          >
            <div className="flex flex-wrap gap-1.5">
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
        <Section title="اولین نوبت خالی">
          <div className="flex flex-wrap gap-1.5">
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
          <Section title="سایر فیلترها">
            <div className="space-y-3">
              {others.map((item: any) => (
                <div key={item.name}>
                  {item.type === 'radio' && <RadioFilter title={item.title} items={item.items} name={item.name} />}
                  {item.type === 'switch' && <SwitchFilter title={item.title} name={item.name} />}
                </div>
              ))}
            </div>
          </Section>
        )}
      </div>

      <div className="fixed bottom-0 right-0 z-10 w-full px-4 py-3 bg-white/95 backdrop-blur border-t border-slate-100 grid grid-cols-12 gap-2.5">
        <button
          type="button"
          disabled={isLoading}
          onClick={onClose}
          className="col-span-7 py-2.5 px-3 rounded-2xl bg-[#2563EB] active:scale-[0.99] text-white font-extrabold text-[13px] text-center whitespace-nowrap disabled:opacity-60"
        >
          مشاهده {faNum(total ?? 0)} نتیجه
        </button>
        <button
          type="button"
          onClick={onRemoveAll}
          className="col-span-5 py-2.5 px-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] text-[#0B3B60] font-extrabold text-[11.5px] flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <RefIconResetFilters size={14} />
          <span>حذف تمام فیلترها</span>
        </button>
      </div>
    </div>
  );
};

export default MobileFilterSheet;
