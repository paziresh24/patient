/**
 * «نوبت برای چه کسی؟» of the redesigned mobile filters (owner's personal preview only, ?filter_sheet_navid=1): the account
 * holder and their family members as the booking step's own cards, each with the insurance the inquiry finds for them, adding a
 * member or their national code in place, and the booking step's insurance picker as a page of the same sheet. Kept out of
 * visitPricePreview so its account and family-member APIs load only with the filter sheet.
 */
import Button from '@/common/components/atom/button/button';
import { ShieldCheck, Plus, Users } from 'lucide-react';
import { useGetSubuser } from '@/common/apis/services/auth/subuser/getSubuser';
import { useAddSubuser } from '@/common/apis/services/auth/subuser/addSubuser';
import { useEditSubuser } from '@/common/apis/services/auth/subuser/editSubuser';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import BookingSelect from '@/modules/booking/components/select';
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import { FormFields, PatinetProfileForm } from '@/modules/patient/views/form';
import { getRealInquiry, retryInquiry } from '@/modules/visitFeeV2/realPrice';
import orderBy from 'lodash/orderBy';
import { toast } from 'react-hot-toast';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ageFrom, isoToPersianText, normaliseBirth, persianToIso } from './birthDate';
import { DEMO_SELF, INS_DEMO, demoAddPerson, demoInquiry, demoRetry, demoSetNationalCode, subscribeDemo, useDemoPeople } from './insDemo';
import {
  BASE_LABEL,
  InsurancePicker,
  PersonIns,
  SELF,
  SUPP_CATALOG,
  SUPP_LABEL,
  activeKey,
  emit,
  getStore,
  usePreviewStore,
} from './visitPricePreview';

/** dates of birth the patient typed (the inquiry had none), per person key — kept in this browser, like the insurances */
const LS_BIRTH = 'search_person_birth';
let births: Record<string, string> | null = null;
const birthListeners = new Set<() => void>();
const loadBirths = (): Record<string, string> => {
  if (births) return births;
  try {
    const v = JSON.parse(window.localStorage.getItem(LS_BIRTH) || '{}');
    births = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    births = {};
  }
  return births as Record<string, string>;
};
const EMPTY: Record<string, string> = {};
function useBirths(): Record<string, string> {
  return useSyncExternalStore(
    l => {
      birthListeners.add(l);
      return () => birthListeners.delete(l);
    },
    () => (typeof window === 'undefined' ? EMPTY : loadBirths()),
    () => EMPTY,
  );
}
/** a typed date of birth: kept for the person and put on their insurance entry, so the prices use its age at once */
function saveBirth(key: string, iso: string) {
  births = { ...loadBirths(), [key]: iso };
  try {
    window.localStorage.setItem(LS_BIRTH, JSON.stringify(births));
  } catch {
    /* ignore */
  }
  birthListeners.forEach(l => l());
  const have = getStore().ins[key];
  if (have) emit({ ...getStore(), ins: { ...getStore().ins, [key]: { ...have, birth: iso } } });
}

/** «تاریخ تولد» when no source had it — the booking step's own field (Persian date, ____/__/__) */
function BirthInput({ p }: { p: PersonRow }) {
  const [v, setV] = useState('');
  const iso = persianToIso(v);
  const complete = /^\d{4}\/\d{1,2}\/\d{1,2}$/.test(v.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))));
  return (
    <div className="flex flex-wrap gap-2" onClick={e => e.stopPropagation()} data-testid="person-birth-input">
      <span className="text-xs basis-full text-slate-500">تاریخ تولد {p.isSelf ? 'خودتان' : 'این فرد'} را وارد کنید (قیمت بعضی پزشکان به سن بستگی دارد).</span>
      <input
        inputMode="numeric"
        dir="ltr"
        maxLength={10}
        value={v}
        onChange={e => setV(e.target.value.replace(/[^\d۰-۹/]/g, ''))}
        placeholder="____/__/__"
        aria-label={`تاریخ تولد ${p.name}`}
        style={{ outline: 'none', boxShadow: 'none' }}
        className="flex-1 min-w-0 h-9 px-3 text-sm text-center bg-white border border-solid rounded-[10px] border-slate-200 focus:border-primary"
      />
      <button
        type="button"
        disabled={!iso}
        onClick={() => iso && saveBirth(p.key, iso)}
        className="shrink-0 h-9 px-3 rounded-[10px] text-[13px] font-medium bg-primary text-white disabled:opacity-40"
      >
        ثبت
      </button>
      {complete && !iso && <span className="basis-full text-[12px] text-red-600">این تاریخ درست نیست؛ مثال: ۱۳۷۲/۱۲/۰۳</span>}
    </div>
  );
}

/** re-render on the local test build's made-up inquiry (a no-op elsewhere) */
function useDemoTick() {
  useSyncExternalStore(INS_DEMO ? subscribeDemo : noSub, demoVersion, demoVersion);
}
let demoV = 0;
if (INS_DEMO) subscribeDemo(() => (demoV += 1));
const demoVersion = () => demoV;
const noSub = () => () => undefined;

function usePersonInsurance(key: string, nationalCode?: string): { ins?: PersonIns; pending: boolean; failed: boolean } {
  const st = usePreviewStore();
  // a code that fails its check digit is never sent: the inquiry would answer «no insurance» for a typo
  const raw = String(nationalCode ?? '').trim();
  const nc = validNationalCode(raw) ? raw : '';
  const saved = st.ins[key];
  const fresh = saved && !(saved.nc && saved.nc !== nc);
  useDemoTick();
  const q = fresh || !nc ? undefined : INS_DEMO ? demoInquiry(nc) : getRealInquiry(nc, SUPP_CATALOG.map(([k, n]) => [k, n] as [string, string]));
  const found = q && q !== 'failed' ? (q as PersonIns) : undefined;
  useEffect(() => {
    if (!found || fresh) return;
    // a date of birth typed earlier (the inquiry had none) stays with the person
    const typed = typeof window === 'undefined' ? undefined : loadBirths()[key];
    emit({ ...getStore(), ins: { ...getStore().ins, [key]: { ...found, nc, ...(!found.birth && typed ? { birth: typed } : {}) } } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found?.base, found?.supp, key, nc]);
  if (fresh) return { ins: saved, pending: false, failed: false };
  if (!nc) return { pending: false, failed: true };
  return { ins: found, pending: q === undefined, failed: q === 'failed' };
}

/** Iranian national code check digit: ten digits that pass it, or it is a typo (not a service failure) */
export const validNationalCode = (raw?: string | null) => {
  const nc = String(raw ?? '').trim();
  if (!/^\d{10}$/.test(nc) || /^(\d)\1{9}$/.test(nc)) return false;
  const sum = nc
    .slice(0, 9)
    .split('')
    .reduce((t, d, i) => t + Number(d) * (10 - i), 0);
  const r = sum % 11;
  return Number(nc[9]) === (r < 2 ? r : 11 - r);
};
/** failed inquiries asked again per national code: at most MAX_RETRIES, then only the manual pick is left */
const retries = new Map<string, number>();
const MAX_RETRIES = 3;

/** people inquired in this visit (chosen at least once) */
const askedPeople = new Set<string>();

type PersonRow = { key: string; name: string; isSelf: boolean; nc?: string; raw?: any };

/** the people «انتخاب بیمار» lists: the account holder first, then the family members, newest first */
function usePeople(): { people: PersonRow[]; isLogin: boolean; loading: boolean; refresh: () => void } {
  const realLogin = useUserInfoStore(state => state.isLogin);
  const realInfo = useUserInfoStore(state => state.info);
  const demoPeople = useDemoPeople();
  const isLogin = INS_DEMO || realLogin;
  const info: any = INS_DEMO ? DEMO_SELF : realInfo;
  const { data, mutate: realMutate, isIdle: realIdle, isLoading: realLoading } = useGetSubuser();
  const isIdle = INS_DEMO ? false : realIdle;
  const isLoading = INS_DEMO ? false : realLoading;
  const mutate = INS_DEMO ? () => undefined : realMutate;
  useEffect(() => {
    if (!INS_DEMO && realLogin && realIdle) realMutate();
  }, [realLogin, realIdle, realMutate]);
  const subs: any[] = INS_DEMO ? demoPeople : isLogin ? (data as any)?.data?.result ?? [] : [];
  const selfName = [info?.name, info?.family].filter(Boolean).join(' ');
  return {
    isLogin,
    refresh: () => mutate(),
    loading: isLogin && (isIdle || isLoading),
    people: [
      { key: SELF, name: selfName || 'خودم', isSelf: true, nc: info?.national_code, raw: info },
      ...orderBy(subs, 'created_at', 'desc').map(u => ({
        key: String(u.id),
        name: [u.name, u.family].filter(Boolean).join(' ') || 'بدون نام',
        isSelf: false,
        nc: u.national_code,
        raw: u,
      })),
    ],
  };
}

/** The person search is for (the chosen family member, else the account holder) — its name, for the edit page's title. */
export function useChosenPersonName(): string {
  const st = usePreviewStore();
  const { people, isLogin } = usePeople();
  const key = isLogin && st.forWhom ? st.forWhom : SELF;
  const p = people.find(x => x.key === key) ?? people[0];
  return p.isSelf ? 'خودم' : p.name;
}

const insNames = (ins?: PersonIns) =>
  ins ? [ins.base !== 'none' ? BASE_LABEL[ins.base] : '', ins.supp !== 'none' ? SUPP_LABEL[ins.supp] : ''].filter(Boolean) : [];

/** A family member with no national code: type it right in their card (no second sheet); saved ⇒ the inquiry runs by itself. */
function AddNationalCode({ p, onSaved }: { p: PersonRow; onSaved: () => void }) {
  const [nc, setNc] = useState('');
  const edit = useEditSubuser();
  const digits = nc.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\D/g, '');
  const ok = validNationalCode(digits);
  const wrong = digits.length === 10 && !ok;
  const save = async () => {
    const u = p.raw ?? {};
    if (INS_DEMO) {
      demoSetNationalCode(String(u.id), digits);
      onSaved();
      return;
    }
    try {
      const res: any = await edit.mutateAsync({
        id: String(u.id),
        name: u.name ?? '',
        family: u.family ?? '',
        gender: u.gender ?? '',
        cell: u.cell ?? '',
        national_code: digits,
      });
      if (res?.data?.status !== ClinicStatus.SUCCESS) {
        toast.error(res?.data?.message ?? 'کد ملی ثبت نشد');
        return;
      }
      onSaved();
    } catch {
      toast.error('کد ملی ثبت نشد');
    }
  };
  return (
    <div className="flex flex-wrap gap-2 mt-3" onClick={e => e.stopPropagation()} data-testid="search-for-add-nc">
      <input
        inputMode="numeric"
        maxLength={10}
        value={nc}
        onChange={e => setNc(e.target.value)}
        placeholder="کد ملی"
        aria-label={`کد ملی ${p.name}`}
        style={{ outline: 'none', boxShadow: 'none' }}
        className="flex-1 min-w-0 h-9 px-3 text-sm text-left bg-white border border-solid rounded-[10px] border-slate-200 focus:border-primary placeholder:text-right"
        dir="ltr"
      />
      <button
        type="button"
        disabled={!ok || edit.isLoading}
        onClick={save}
        className="shrink-0 h-9 px-3 rounded-[10px] text-[13px] font-medium bg-primary text-white disabled:opacity-40"
      >
        {edit.isLoading ? '…' : 'ذخیرهٔ کد ملی'}
      </button>
      {wrong && <span className="basis-full text-[12px] text-red-600" data-testid="nc-invalid">این کد ملی معتبر نیست؛ دوباره بررسی کنید.</span>}
    </div>
  );
}

/**
 * One person as a card, the way «انتخاب بیمار» shows them: the name, and THIS person's own insurance inside the same card —
 * so it is never in doubt whose insurance it is (owner 2026-11-23). Under it, why it is that insurance: the national-code
 * inquiry, or the patient's own pick. Only the chosen card offers to change it.
 */
function PersonCard({ p, chosen, onPick, onEdit, onRefresh }: { p: PersonRow; chosen: boolean; onPick: () => void; onEdit: () => void; onRefresh: () => void }) {
  // like «انتخاب بیمار»: a person is inquired when chosen, not everyone at once on opening (owner 2026-11-23); once asked, the
  // answer stays on their card
  const saved = usePreviewStore().ins[p.key];
  const [asked, setAsked] = useState(() => chosen || askedPeople.has(p.key) || !!saved);
  useEffect(() => {
    if (!chosen) return;
    askedPeople.add(p.key);
    setAsked(true);
  }, [chosen, p.key]);
  const { ins, pending } = usePersonInsurance(p.key, asked ? p.nc : undefined);
  const names = insNames(ins);
  const hasNc = /^\d{10}$/.test(String(p.nc ?? '').trim());
  const badNc = hasNc && !validNationalCode(p.nc);
  const [tries, setTries] = useState(() => retries.get(String(p.nc)) ?? 0);
  const empty = !pending && !ins;
  const cell = p.raw?.cell;
  // date of birth: the inquiry's, else typed here, else the account's own (booking asks for it the same way)
  const typedBirths = useBirths();
  const birth = ins?.birth ?? typedBirths[p.key] ?? normaliseBirth(p.raw?.birth_date);
  const age = ageFrom(birth);
  const ncShown = String(p.nc ?? '').trim();
  return (
    // the booking step's own card («انتخاب بیمار»): name, mobile under it; our rows (national code, insurance) in its footer
    <div role="radio" aria-checked={chosen} data-testid={`search-for-${p.isSelf ? 'self' : p.key}`}>
      <BookingSelect
        selected={chosen}
        onSelect={onPick}
        title={p.name + (p.isSelf ? ' (خودم)' : '')}
        subTitle={cell ? (String(cell).startsWith('0') ? cell : `0${cell}`) : undefined}
        footer={
          <div className="px-4 pb-4 -mt-1 space-y-2 ps-12">
            {ncShown && (
              <div className="text-xs text-slate-500" data-testid="person-nc">
                کد ملی: <span dir="ltr">{ncShown}</span>
              </div>
            )}
            {birth && (
              <div className="text-xs text-slate-500" data-testid="person-birth">
                {/* the slashed date is isolated, or the right-to-left line flips it with the age */}
                تاریخ تولد: <bdi dir="ltr">{isoToPersianText(birth)}</bdi>
                {age !== undefined && (
                  <>
                    {' · '}
                    <bdi className={age < 15 ? 'font-bold text-slate-700' : ''}>{age.toLocaleString('fa-IR')} ساله</bdi>
                  </>
                )}
              </div>
            )}
            {chosen && asked && !pending && !birth && <BirthInput p={p} />}
            {asked && (
              <div className="flex flex-wrap items-center gap-1 text-xs text-slate-700" data-testid="person-ins">
                <ShieldCheck size={16} strokeWidth={1.5} className="shrink-0 text-slate-500" aria-hidden />
                {pending ? (
                  <span className="text-slate-500">در حال استعلام بیمه…</span>
                ) : names.length ? (
                  names.map(t => (
                    <span key={t} className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {t}
                    </span>
                  ))
                ) : ins ? (
                  <span className="text-slate-500">بدون بیمه</span>
                ) : (
                  <span className="text-slate-500">{badNc ? 'کد ملی این فرد درست نیست' : hasNc ? 'بیمه پیدا نشد' : 'بیمه ثبت نشده'}</span>
                )}
                {chosen && !pending && !empty && (
                  <button
                    type="button"
                    data-testid="search-for-ins-edit"
                    onClick={e => {
                      e.stopPropagation();
                      onEdit();
                    }}
                    className="font-bold ms-auto shrink-0 text-primary"
                  >
                    تغییر بیمه
                  </button>
                )}
              </div>
            )}
            {chosen && empty && !hasNc && !p.isSelf && p.raw && <AddNationalCode p={p} onSaved={onRefresh} />}
            {chosen && !pending && empty && (
              <div className="flex flex-wrap gap-2">
                {hasNc && !badNc && tries < MAX_RETRIES && (
                  <button
                    type="button"
                    data-testid="search-for-ins-retry"
                    onClick={e => {
                      e.stopPropagation();
                      const n = (retries.get(String(p.nc)) ?? 0) + 1;
                      retries.set(String(p.nc), n);
                      setTries(n);
                      if (INS_DEMO) demoRetry(String(p.nc));
                      else retryInquiry(p.nc);
                    }}
                    className="h-8 px-3 rounded-lg text-xs font-bold bg-primary text-white"
                  >
                    دوباره امتحان کنید
                  </button>
                )}
                <button
                  type="button"
                  data-testid="search-for-ins-edit"
                  onClick={e => {
                    e.stopPropagation();
                    onEdit();
                  }}
                  className="h-8 px-3 rounded-lg text-xs font-bold text-primary border border-solid border-primary/40"
                >
                  ثبت بیمه
                </button>
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}

/**
 * «نوبت برای چه کسی؟» — the account holder and their family members as cards (the list «انتخاب بیمار» shows), each with its own
 * insurance from the national-code inquiry. The chosen person's insurance prices the results and is preselected at booking.
 */
export function PersonPicker({ onEdit, onAdd }: { onEdit: () => void; onAdd?: () => void }) {
  const st = usePreviewStore();
  const { people, isLogin, loading, refresh } = usePeople();
  const selKey = isLogin && st.forWhom ? st.forWhom : SELF;
  const pick = (p: PersonRow) => emit({ ...getStore(), forWhom: p.isSelf ? undefined : p.key, forName: p.isSelf ? undefined : p.name });
  return (
    <div data-testid="search-for-picker">
      <h3 className="text-[15px] font-semibold text-[#222] inline-flex items-center gap-2.5">
        <Users size={20} strokeWidth={1.5} className="text-[#3d4651]" aria-hidden />
        نوبت برای چه کسی؟
      </h3>
      <p className="mt-1 mb-4 text-[13px] leading-6 text-slate-500">قیمت‌ها با بیمهٔ فردی که انتخاب کنید نشان داده می‌شود.</p>
      <div role="radiogroup" aria-label="نوبت برای چه کسی؟" className="flex flex-col gap-3">
        {people.map(p => (
          <PersonCard key={p.key} p={p} chosen={selKey === p.key} onPick={() => pick(p)} onEdit={onEdit} onRefresh={refresh} />
        ))}
        {loading && <div className="h-[92px] rounded-2xl bg-slate-100 animate-pulse" />}
        {isLogin && onAdd && (
          <button
            type="button"
            data-testid="search-for-add"
            onClick={onAdd}
            className="h-14 rounded-2xl border border-dashed border-slate-300 text-[14px] font-medium text-primary inline-flex items-center justify-center gap-1.5 active:bg-slate-50"
          >
            <Plus size={18} strokeWidth={2} aria-hidden />
            افزودن فرد دیگر
          </button>
        )}
      </div>
      {!isLogin && <p className="mt-3 text-[13px] leading-6 text-slate-500">برای نوبت گرفتن برای اعضای خانواده، وارد حساب کاربری شوید.</p>}
    </div>
  );
}


/** The same insurance picker the chip opens, without a sheet of its own: the full filter sheet shows it as one of its own pages. */
/** «فرد جدید» — a PAGE of the same filter sheet (no sheet on top of a sheet), the booking step's own form; saved ⇒ picked. */
export function AddPersonPanel({ onDone }: { onDone: () => void }) {
  const { mutate } = useGetSubuser();
  const addSubUser = useAddSubuser();
  const pick = (key: string, label: string) => emit({ ...getStore(), forWhom: key, forName: label });
  const addPerson = async (d: any): Promise<boolean> => {
    if (INS_DEMO) {
      const u = demoAddPerson({ name: d.name, family: d.family, national_code: d.national_code, gender: d.gender?.value, cell: d.cell });
      pick(u.id, [u.name, u.family].filter(Boolean).join(' '));
      onDone();
      return true;
    }
    const res: any = await addSubUser.mutateAsync({
      cell: d.cell,
      family: d.family,
      name: d.name,
      national_code: d.national_code,
      is_foreigner: d.is_foreigner ? '1' : '0',
      is_foreigner_web: d.is_foreigner,
      ...(d.gender && { gender: d.gender?.value }),
    });
    if (res?.data?.status !== ClinicStatus.SUCCESS) {
      if (res?.data?.status !== ClinicStatus.FORM_VALIDATION) toast.error(res?.data?.message ?? 'ثبت نشد');
      return false;
    }
    mutate();
    const u = res.data.result ?? {};
    pick(String(u.id), [u.name ?? d.name, u.family ?? d.family].filter(Boolean).join(' '));
    onDone();
    return true;
  };
  return (
    <div className="pb-6" data-testid="add-person-page">
      <PatinetProfileForm
        loading={addSubUser.isLoading}
        onSubmit={addPerson}
        fields={['NAME', 'FAMILY', 'GENDER', 'NATIONAL_CODE', 'CELL', 'IS_FOREIGNER'] as FormFields}
        errorsField={{ ...(addSubUser.data as any)?.data?.details }}
      />
    </div>
  );
}

/** The «بیمه و فرد مراجعه‌کننده» page of the filter sheet: the people, each with their insurance; «تأیید» goes back to the list. */
export function SearchInsurancePanel({ onDone, onAdd, onEdit }: { onDone: () => void; onAdd?: () => void; onEdit: () => void }) {
  const name = useChosenPersonName();
  return (
    <div className="pb-24" data-testid="insurance-summary">
      <PersonPicker onEdit={onEdit} onAdd={onAdd} />
      <div className="fixed bottom-0 right-0 z-10 w-full p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200">
        <Button block onClick={onDone} data-testid="insurance-confirm">
          {name === 'خودم' ? 'نمایش نتایج برای خودم' : `نمایش نتایج برای ${name.split(' ')[0]}`}
        </Button>
      </div>
    </div>
  );
}


/** «تغییر بیمه» — its own page of the same sheet, titled with the person it is for (no picker under a list of people). */
export function PersonInsuranceEditPanel({ onDone }: { onDone: () => void }) {
  const st = usePreviewStore();
  const key = activeKey();
  const ins = st.ins[key];
  return (
    // the very picker «انتخاب بیمار» opens for «تغییر بیمه» (same tiles, list and buttons), shown as a page of this sheet
    <div className="pt-1" data-testid="ins-edit-for">
    <InsurancePicker
      value={ins ?? { base: 'none', supp: 'none' }}
      // a pick by hand: no `nc`, so no later inquiry replaces it
      onChange={next =>
        emit({ ...getStore(), ins: { ...getStore().ins, [key]: { base: next.base, supp: next.supp, ...(ins?.birth ? { birth: ins.birth } : {}) } } })
      }
      onDone={onDone}
    />
    </div>
  );
}

