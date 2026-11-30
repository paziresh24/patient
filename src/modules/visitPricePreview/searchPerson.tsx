/**
 * «بیمه و فرد مراجعه‌کننده» of the redesigned mobile filters (owner's personal preview only, ?filter_sheet_navid=1):
 * uses Booking's own card (`Select` + `EditIcon`), Booking's own profile form (`PatinetProfileForm`), and Booking's own
 * insurance picker (`InsurancePicker`) as pages inside the same filter sheet — never a modal on top of a sheet, and never
 * raw input boxes crammed inside a person card.
 */
import Button from '@/common/components/atom/button/button';
import TextField from '@/common/components/atom/textField';
import AddIcon from '@/common/components/icons/add';
import EditIcon from '@/common/components/icons/edit';
import { ShieldCheck } from 'lucide-react';
import { useGetSubuser } from '@/common/apis/services/auth/subuser/getSubuser';
import { useAddSubuser } from '@/common/apis/services/auth/subuser/addSubuser';
import { useEditSubuser } from '@/common/apis/services/auth/subuser/editSubuser';
import { usePatchUser } from '@/common/apis/services/auth/user/patchUser';
import { hasDoctorIdentity } from '@/common/utils/doctorIdentity';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import BookingSelect from '@/modules/booking/components/select';
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import { FormFields, PatinetProfileForm } from '@/modules/patient/views/form';
import { getRealInquiry, retryInquiry } from '@/modules/visitFeeV2/realPrice';
import axios from 'axios';
import orderBy from 'lodash/orderBy';
import { toast } from 'react-hot-toast';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ageFrom, isoToPersianText, normaliseBirth, persianToIso } from './birthDate';
import {
  INS_DEMO,
  demoAddPerson,
  demoInquiry,
  demoRetry,
  demoUpdatePerson,
  demoUpdateSelf,
  getDemoSelf,
  subscribeDemo,
  useDemoPeople,
} from './insDemo';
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
  setEditTargetLabel,
  usePreviewStore,
} from './visitPricePreview';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const toEnDigits = (s?: string | null) =>
  String(s ?? '')
    .replace(/[۰-۹]/g, d => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, d => String(AR_DIGITS.indexOf(d)));

const toFaDigits = (s?: string | null) => toEnDigits(s).replace(/\d/g, d => FA_DIGITS[Number(d)]);

const cleanDigits = (s?: string | null) => toEnDigits(s).replace(/\D/g, '');

/** Auto-formats Persian/English digits into YYYY/MM/DD without ugly underscores, and lets Backspace step cleanly past slashes. */
function formatJalaliTyping(prev: string, raw: string): string {
  let next = toEnDigits(raw).replace(/[^\d/]/g, '');
  if (next.length < toEnDigits(prev).length && next.endsWith('/')) {
    next = next.slice(0, -1);
  }
  if (next.includes('/')) {
    const parts = next.split('/').slice(0, 3);
    const capped = [parts[0]?.slice(0, 4), parts[1]?.slice(0, 2), parts[2]?.slice(0, 2)].filter(x => x !== undefined);
    return toFaDigits(capped.join('/'));
  }
  const d = next.slice(0, 8);
  const formatted = d.length > 6 ? `${d.slice(0, 4)}/${d.slice(4, 6)}/${d.slice(6)}` : d.length > 4 ? `${d.slice(0, 4)}/${d.slice(4)}` : d;
  return toFaDigits(formatted);
}

/** Dates of birth entered manually when the insurance gateway did not return one (e.g. uninsured / Armed Forces). */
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

/** Which person's profile or birth date is currently being edited in the subpage of the sheet. */
let editPersonKey: string = SELF;
const editListeners = new Set<() => void>();
function setEditingPerson(p: PersonRow) {
  editPersonKey = p.key;
  setEditTargetLabel(p.isSelf ? 'خودم' : p.name);
  editListeners.forEach(l => l());
}
function useEditingPersonKey(): string {
  return useSyncExternalStore(
    l => {
      editListeners.add(l);
      return () => editListeners.delete(l);
    },
    () => editPersonKey,
    () => SELF,
  );
}

/** Re-render on the local test build's simulated inquiry (a no-op in production). */
function useDemoTick() {
  useSyncExternalStore(INS_DEMO ? subscribeDemo : noSub, demoVersion, demoVersion);
}
let demoV = 0;
if (INS_DEMO) subscribeDemo(() => (demoV += 1));
const demoVersion = () => demoV;
const noSub = () => () => undefined;

function usePersonInsurance(key: string, nationalCode?: string): { ins?: PersonIns; pending: boolean; failed: boolean } {
  const st = usePreviewStore();
  const raw = cleanDigits(nationalCode);
  const nc = validNationalCode(raw) ? raw : '';
  const saved = st.ins[key];
  const fresh = saved && !(saved.nc && cleanDigits(saved.nc) !== nc);
  useDemoTick();
  const q =
    fresh || !nc
      ? undefined
      : INS_DEMO
        ? demoInquiry(nc)
        : getRealInquiry(
            nc,
            SUPP_CATALOG.map(([k, n]) => [k, n] as [string, string]),
          );
  const found = q && q !== 'failed' ? (q as PersonIns) : undefined;
  useEffect(() => {
    if (!found || fresh) return;
    const typed = typeof window === 'undefined' ? undefined : loadBirths()[key];
    emit({ ...getStore(), ins: { ...getStore().ins, [key]: { ...found, nc, ...(!found.birth && typed ? { birth: typed } : {}) } } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found?.base, found?.supp, found?.birth, key, nc]);
  if (fresh) return { ins: saved, pending: false, failed: false };
  if (!nc) return { pending: false, failed: true };
  return { ins: found, pending: q === undefined, failed: q === 'failed' };
}

/** Iranian national code check digit: ten digits that pass it, or it is a typo (not a service failure). */
export const validNationalCode = (raw?: string | null) => {
  const nc = cleanDigits(raw);
  if (!/^\d{10}$/.test(nc) || /^(\d)\1{9}$/.test(nc)) return false;
  const sum = nc
    .slice(0, 9)
    .split('')
    .reduce((t, d, i) => t + Number(d) * (10 - i), 0);
  const r = sum % 11;
  return Number(nc[9]) === (r < 2 ? r : 11 - r);
};

const retries = new Map<string, number>();
const MAX_RETRIES = 3;

/** People inquired in this visit (chosen at least once). */
const askedPeople = new Set<string>();

type PersonRow = { key: string; name: string; isSelf: boolean; nc?: string; raw?: any };

/**
 * Account holder first, then family members (newest first).
 * Legacy `sub_users` often hold a duplicate row with the account holder's own national code — filter it out so the user never sees themselves twice.
 */
function usePeople(): { people: PersonRow[]; isLogin: boolean; loading: boolean; refresh: () => void } {
  const realLogin = useUserInfoStore(state => state.isLogin);
  const realInfo = useUserInfoStore(state => state.info);
  const demoPeople = useDemoPeople();
  useDemoTick();
  const isLogin = INS_DEMO || realLogin;
  const info: any = INS_DEMO ? getDemoSelf() : realInfo;
  const { data, mutate: realMutate, isIdle: realIdle, isLoading: realLoading } = useGetSubuser();
  const isIdle = INS_DEMO ? false : realIdle;
  const isLoading = INS_DEMO ? false : realLoading;
  const mutate = INS_DEMO ? () => undefined : realMutate;
  useEffect(() => {
    if (!INS_DEMO && realLogin && realIdle) realMutate();
  }, [realLogin, realIdle, realMutate]);

  const subsRaw: any[] = INS_DEMO ? demoPeople : isLogin ? (data as any)?.data?.result ?? [] : [];
  const selfNc = cleanDigits(info?.national_code);
  const selfFullName = [info?.name, info?.family].filter(Boolean).join(' ').trim();
  const selfCell = cleanDigits(info?.cell).replace(/^0/, '');

  const seenNcs = new Set<string>(selfNc ? [selfNc] : []);
  const subs = orderBy(subsRaw, 'created_at', 'desc').filter(u => {
    const uNc = cleanDigits(u?.national_code);
    if (uNc) {
      if (seenNcs.has(uNc)) return false;
      seenNcs.add(uNc);
      return true;
    }
    const uName = [u?.name, u?.family].filter(Boolean).join(' ').trim();
    const uCell = cleanDigits(u?.cell).replace(/^0/, '');
    if (!selfNc && selfFullName && uName === selfFullName && (!uCell || uCell === selfCell)) return false;
    return true;
  });

  return {
    isLogin,
    refresh: () => mutate(),
    loading: isLogin && (isIdle || isLoading),
    people: [
      { key: SELF, name: selfFullName || 'خودم', isSelf: true, nc: info?.national_code, raw: info },
      ...subs.map(u => ({
        key: String(u.id),
        name: [u.name, u.family].filter(Boolean).join(' ') || 'بدون نام',
        isSelf: false,
        nc: u.national_code,
        raw: u,
      })),
    ],
  };
}

export function useChosenPersonName(): string {
  const st = usePreviewStore();
  const { people, isLogin } = usePeople();
  const key = isLogin && st.forWhom ? st.forWhom : SELF;
  const p = people.find(x => x.key === key) ?? people[0];
  return p.isSelf ? 'خودم' : p.name;
}

const insNames = (ins?: PersonIns) =>
  ins ? [ins.base !== 'none' ? BASE_LABEL[ins.base] : '', ins.supp !== 'none' ? SUPP_LABEL[ins.supp] : ''].filter(Boolean) : [];

function PersonCard({
  p,
  chosen,
  onPick,
  onEditIns,
  onEditPerson,
  onEditBirth,
}: {
  p: PersonRow;
  chosen: boolean;
  onPick: () => void;
  onEditIns: () => void;
  onEditPerson: () => void;
  onEditBirth: () => void;
}) {
  if (chosen) askedPeople.add(p.key);
  const asked = askedPeople.has(p.key);
  const ncRaw = cleanDigits(p.nc);
  const hasNc = ncRaw.length > 0;
  const badNc = hasNc && !validNationalCode(ncRaw);
  const [, bump] = useState(0);
  const { ins, pending } = usePersonInsurance(p.key, asked ? p.nc : undefined);
  const typedBirth = useBirths()[p.key];
  const birth = normaliseBirth(ins?.birth ?? typedBirth ?? p.raw?.birth_date);
  const age = ageFrom(birth);
  const names = insNames(ins);
  const empty = !pending && !ins;
  const tries = retries.get(ncRaw) ?? 0;

  const retry = () => {
    if (!ncRaw || tries >= MAX_RETRIES) return;
    retries.set(ncRaw, tries + 1);
    if (INS_DEMO) demoRetry(ncRaw);
    else retryInquiry(ncRaw);
    bump(n => n + 1);
  };

  const cell = String(p.raw?.cell ?? '').trim();
  const mobile = cell ? (cell.startsWith('0') ? cell : `0${cell}`) : undefined;
  const ncShown = hasNc ? ncRaw : '';
  const canEditProfile = !p.isSelf || !hasDoctorIdentity(p.raw);

  const showBirthAdd = chosen && asked && !pending && hasNc && !badNc && !birth;
  const hasMetaLine = Boolean(ncShown || birth || showBirthAdd);

  return (
    <div data-testid={`search-for-${p.key}`} data-selected={chosen ? '1' : '0'}>
      <BookingSelect
        selected={chosen}
        onSelect={onPick}
        title={p.isSelf && p.name !== 'خودم' ? `${p.name} (خودم)` : p.name}
        subTitle={mobile}
        actionText={canEditProfile ? 'ویرایش' : undefined}
        actionIcon={canEditProfile ? <EditIcon width={18} height={18} /> : undefined}
        actionIconOnly
        action={
          canEditProfile
            ? () => {
                setEditingPerson(p);
                onEditPerson();
              }
            : undefined
        }
        footer={
          hasMetaLine || asked ? (
            <div className="px-4 pb-3.5 -mt-1 ps-12">
              {hasMetaLine && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  {ncShown && (
                    <span data-testid="person-nc">
                      کد ملی: <bdi dir="ltr">{toFaDigits(ncShown)}</bdi>
                    </span>
                  )}
                  {birth ? (
                    <>
                      {ncShown && (
                        <span className="text-slate-300" aria-hidden>
                          ·
                        </span>
                      )}
                      <button
                        type="button"
                        data-testid="person-birth"
                        onClick={e => {
                          e.stopPropagation();
                          setEditingPerson(p);
                          onEditBirth();
                        }}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-primary"
                      >
                        <span>
                          متولد <bdi dir="ltr">{isoToPersianText(birth)}</bdi>
                        </span>
                        {age !== undefined && (
                          <span className={age < 15 ? 'font-semibold text-slate-700' : 'text-slate-500'}>
                            ({age.toLocaleString('fa-IR')} ساله)
                          </span>
                        )}
                      </button>
                    </>
                  ) : showBirthAdd ? (
                    <>
                      {ncShown && (
                        <span className="text-slate-300" aria-hidden>
                          ·
                        </span>
                      )}
                      <button
                        type="button"
                        data-testid="person-birth-add"
                        onClick={e => {
                          e.stopPropagation();
                          setEditingPerson(p);
                          onEditBirth();
                        }}
                        className="text-xs font-medium text-primary"
                      >
                        ثبت تاریخ تولد
                      </button>
                    </>
                  ) : null}
                </div>
              )}

              {asked && (
                <div
                  className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs"
                  data-testid="search-for-card-ins"
                >
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <ShieldCheck size={16} strokeWidth={1.6} className="shrink-0 text-slate-400" aria-hidden />
                    {pending ? (
                      <span className="text-slate-500">در حال استعلام بیمه…</span>
                    ) : names.length ? (
                      names.map(t => (
                        <span key={t} className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                          {t}
                        </span>
                      ))
                    ) : ins ? (
                      <span className="text-slate-500">بدون بیمه</span>
                    ) : (
                      <span className="text-slate-500">
                        {!hasNc ? 'کد ملی ثبت نشده' : badNc ? 'کد ملی اشتباه است' : 'بیمه دریافت نشد'}
                      </span>
                    )}
                  </div>

                  {chosen && !pending && (
                    <div className="shrink-0 flex items-center gap-3" onClick={e => e.stopPropagation()}>
                      {!hasNc && canEditProfile ? (
                        <button
                          type="button"
                          data-testid="search-for-edit-nc"
                          onClick={() => {
                            setEditingPerson(p);
                            onEditPerson();
                          }}
                          className="font-semibold text-primary"
                        >
                          ثبت کد ملی
                        </button>
                      ) : badNc && canEditProfile ? (
                        <button
                          type="button"
                          data-testid="search-for-edit-nc"
                          onClick={() => {
                            setEditingPerson(p);
                            onEditPerson();
                          }}
                          className="font-semibold text-primary"
                        >
                          اصلاح کد ملی
                        </button>
                      ) : empty ? (
                        <>
                          {tries < MAX_RETRIES && (
                            <button
                              type="button"
                              data-testid="search-for-ins-retry"
                              onClick={retry}
                              className="font-semibold text-primary"
                            >
                              تلاش مجدد
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid="search-for-ins-edit"
                            onClick={onEditIns}
                            className="font-semibold text-primary"
                          >
                            انتخاب بیمه
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          data-testid="search-for-ins-edit"
                          onClick={onEditIns}
                          className="font-semibold text-primary"
                        >
                          تغییر بیمه
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : undefined
        }
      />
    </div>
  );
}

function PersonPicker({
  onAdd,
  onEditIns,
  onEditPerson,
  onEditBirth,
}: {
  onAdd?: () => void;
  onEditIns: () => void;
  onEditPerson: () => void;
  onEditBirth: () => void;
}) {
  const st = usePreviewStore();
  const { people, isLogin, loading } = usePeople();
  const hasToken = typeof document !== 'undefined' && /(?:^|;\s*)token=/.test(document.cookie);
  if (!isLogin) {
    return hasToken ? <div className="h-24 rounded-lg bg-slate-100 animate-pulse" aria-hidden /> : null;
  }
  const wantedKey = st.forWhom ?? SELF;
  const chosenPerson = people.find(x => x.key === wantedKey) ?? people[0];
  const selKey = chosenPerson.key;

  const choose = (p: PersonRow) => {
    emit({ ...getStore(), forWhom: p.isSelf ? undefined : p.key, forName: p.isSelf ? undefined : p.name });
  };

  return (
    <div data-testid="search-for-picker" className="flex flex-col space-y-3">
      <p className="text-sm font-medium text-slate-700">مراجعه‌کننده را انتخاب کنید</p>
      <div className="flex flex-col space-y-3">
        {people.map(p => (
          <PersonCard
            key={p.key}
            p={p}
            chosen={selKey === p.key}
            onPick={() => choose(p)}
            onEditIns={onEditIns}
            onEditPerson={onEditPerson}
            onEditBirth={onEditBirth}
          />
        ))}
        {loading && people.length === 1 && <div className="h-14 rounded-lg bg-slate-100 animate-pulse" aria-hidden />}
        {onAdd && (
          <Button
            variant="secondary"
            icon={<AddIcon className="w-5 h-5" />}
            className="w-full !border-dashed !border-slate-300"
            data-testid="search-for-add"
            onClick={onAdd}
          >
            افزودن کاربر جدید
          </Button>
        )}
      </div>
    </div>
  );
}

/** Main sheet page: pick the person (and see their insurance), then apply. */
export function SearchInsurancePanel({
  onDone,
  onAdd,
  onEdit,
  onEditPerson,
  onEditBirth,
}: {
  onDone: () => void;
  onAdd?: () => void;
  onEdit: () => void;
  onEditPerson?: () => void;
  onEditBirth?: () => void;
}) {
  const name = useChosenPersonName();
  return (
    <div className="pb-24" data-testid="insurance-summary">
      <PersonPicker
        onAdd={onAdd}
        onEditIns={onEdit}
        onEditPerson={onEditPerson ?? (() => undefined)}
        onEditBirth={onEditBirth ?? (() => undefined)}
      />
      <div className="fixed bottom-0 right-0 z-10 w-full p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200">
        <Button block onClick={onDone} data-testid="insurance-confirm">
          {name === 'خودم' ? 'نمایش نتایج برای خودم' : `نمایش نتایج برای ${name.split(' ')[0]}`}
        </Button>
      </div>
    </div>
  );
}

/** Sheet subpage: Booking's own insurance picker for the chosen person. */
export function PersonInsuranceEditPanel({ onDone }: { onDone: () => void }) {
  const st = usePreviewStore();
  const key = activeKey();
  const typedBirth = useBirths()[key];
  const ins = st.ins[key];
  const birth = ins?.birth ?? typedBirth;
  return (
    <div className="pt-1" data-testid="ins-edit-for">
      <InsurancePicker
        value={ins ?? { base: 'none', supp: 'none' }}
        // a pick by hand: no `nc`, so no later inquiry replaces it
        onChange={next =>
          emit({
            ...getStore(),
            ins: { ...getStore().ins, [key]: { base: next.base, supp: next.supp, ...(birth ? { birth } : {}) } },
          })
        }
        onDone={onDone}
      />
    </div>
  );
}

/** Sheet subpage: clean single-field Persian birth-date entry (using Paziresh24's TextField, no raw underscores on the card). */
export function BirthEditPanel({ onDone }: { onDone: () => void }) {
  const targetKey = useEditingPersonKey();
  const { people } = usePeople();
  const st = usePreviewStore();
  const savedBirths = useBirths();
  const p = people.find(x => x.key === targetKey) ?? people[0];
  const existingIso = normaliseBirth(st.ins[p.key]?.birth ?? savedBirths[p.key] ?? p.raw?.birth_date);
  const [val, setVal] = useState(() => (existingIso ? isoToPersianText(existingIso) ?? '' : ''));
  const iso = persianToIso(val);
  const enDigitsOnly = cleanDigits(val);
  const showErr = enDigitsOnly.length === 8 && !iso;

  return (
    <form
      data-testid="person-birth-panel"
      className="flex flex-col space-y-4 pt-1 pb-20"
      onSubmit={e => {
        e.preventDefault();
        if (!iso) return;
        saveBirth(p.key, iso);
        onDone();
      }}
    >
      <TextField
        label="تاریخ تولد شمسی"
        placeholder="مثال: ۱۳۷۲/۱۲/۰۳"
        inputMode="numeric"
        dir="ltr"
        maxLength={10}
        value={val}
        onChange={e => setVal(prev => formatJalaliTyping(prev, e.target.value))}
        error={showErr}
        helperText={showErr ? 'تاریخ واردشده معتبر نیست؛ مثال: ۱۳۷۲/۱۲/۰۳' : 'تعرفهٔ ویزیت برخی پزشکان برای کودکان و بزرگسالان متفاوت است.'}
        className="text-center text-base tracking-wider"
        autoFocus
      />
      <div className="fixed bottom-0 right-0 z-10 w-full p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200">
        <Button block type="submit" disabled={!iso} data-testid="person-birth-save">
          تأیید
        </Button>
      </div>
    </form>
  );
}

const ADD_FIELDS: FormFields = ['NAME', 'FAMILY', 'GENDER', 'NATIONAL_CODE', 'CELL', 'IS_FOREIGNER'];
const SELF_EDIT_FIELDS: FormFields = ['NAME', 'FAMILY', 'GENDER', 'NATIONAL_CODE', 'IS_FOREIGNER'];

/** Sheet subpage: edit an existing person's details with Booking's own `PatinetProfileForm` (same rules as `UserCard`). */
export function EditPersonPanel({ onDone }: { onDone: () => void }) {
  const targetKey = useEditingPersonKey();
  const { people, refresh } = usePeople();
  const setUserInfo = useUserInfoStore(state => state.setUserInfo);
  const userInfo = useUserInfoStore(state => state.info);
  const patchUser = usePatchUser();
  const editSubuser = useEditSubuser();
  const addSubUser = useAddSubuser();

  const p = people.find(x => x.key === targetKey) ?? people[0];

  const resetInquiryIfChanged = (key: string, nextNc?: string) => {
    const prevNc = cleanDigits(p.nc);
    const cleanNext = cleanDigits(nextNc);
    if (prevNc !== cleanNext) {
      const nextIns = { ...getStore().ins };
      delete nextIns[key];
      emit({ ...getStore(), ins: nextIns });
    }
    askedPeople.add(key);
  };

  const handleSubmit = async (data: any) => {
    const nextNc = cleanDigits(data.national_code);
    const genderVal = data.gender?.value ?? data.gender;

    if (INS_DEMO) {
      if (p.isSelf) {
        const own = cleanDigits(p.nc);
        if (own && nextNc && nextNc !== own) {
          const added = demoAddPerson({
            name: data.name,
            family: data.family,
            national_code: nextNc,
            gender: genderVal,
            cell: data.cell,
            is_foreigner: data.is_foreigner ? '1' : '0',
          });
          askedPeople.add(String(added.id));
          emit({ ...getStore(), forWhom: String(added.id), forName: [added.name, added.family].filter(Boolean).join(' ') });
          onDone();
          return;
        }
        demoUpdateSelf({ name: data.name, family: data.family, national_code: nextNc, gender: genderVal });
        resetInquiryIfChanged(p.key, nextNc);
        onDone();
        return;
      }
      demoUpdatePerson(p.key, {
        name: data.name,
        family: data.family,
        national_code: nextNc,
        gender: genderVal,
        cell: data.cell,
        is_foreigner: data.is_foreigner ? '1' : '0',
      });
      resetInquiryIfChanged(p.key, nextNc);
      emit({ ...getStore(), forWhom: p.key, forName: [data.name, data.family].filter(Boolean).join(' ') });
      onDone();
      return;
    }

    if (p.isSelf) {
      const own = cleanDigits(p.nc);
      // Same safety rule as Booking's UserCard: if self already has a national code and a different code is entered, add as another person.
      if (own && nextNc && nextNc !== own) {
        const res = await addSubUser.mutateAsync({
          ...data,
          national_code: nextNc,
          gender: genderVal,
          is_foreigner: data.is_foreigner ? '1' : '0',
          is_foreigner_web: data.is_foreigner,
        });
        if (res.data.status === ClinicStatus.SUCCESS) {
          refresh();
          const id = res.data?.result?.id;
          if (id) {
            askedPeople.add(String(id));
            emit({ ...getStore(), forWhom: String(id), forName: [data.name, data.family].filter(Boolean).join(' ') });
          }
          onDone();
          return;
        }
        toast.error(res.data.message);
        return;
      }
      try {
        const { is_foreigner, cell, ...userData } = data;
        await patchUser.mutateAsync({
          ...userData,
          national_code: nextNc,
          user_id: userInfo?.id,
          gender: genderVal,
        });
        setUserInfo({
          ...userInfo,
          ...data,
          national_code: nextNc,
          gender: genderVal,
          cell: userInfo?.cell,
        });
        resetInquiryIfChanged(SELF, nextNc);
        onDone();
      } catch (error) {
        if (axios.isAxiosError(error)) {
          toast.error(error.response?.data?.message || 'خطا در ذخیرهٔ اطلاعات');
        }
      }
      return;
    }

    const res = await editSubuser.mutateAsync({
      ...data,
      national_code: nextNc,
      gender: genderVal,
      is_foreigner: data.is_foreigner ? '1' : '0',
      is_foreigner_web: data.is_foreigner,
      id: p.key,
    });
    if (res.data.status === ClinicStatus.SUCCESS) {
      refresh();
      resetInquiryIfChanged(p.key, nextNc);
      emit({ ...getStore(), forWhom: p.key, forName: [data.name, data.family].filter(Boolean).join(' ') });
      onDone();
      return;
    }
    if (res.data.status !== ClinicStatus.FORM_VALIDATION) toast.error(res.data.message);
  };

  return (
    <div data-testid="person-edit-panel">
      <PatinetProfileForm
        fields={p.isSelf ? SELF_EDIT_FIELDS : ADD_FIELDS}
        defaultValues={{
          ...p.raw,
          is_foreigner: p.raw?.is_foreigner == '1' || p.raw?.is_foreigner === true,
        }}
        loading={patchUser.isLoading || editSubuser.isLoading || addSubUser.isLoading}
        errorsField={{ ...(editSubuser.data?.data?.details ?? {}), ...(addSubUser.data?.data?.details ?? {}) }}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

/** Sheet subpage: add a family member with Booking's own `PatinetProfileForm`. */
export function AddPersonPanel({ onDone }: { onDone: () => void }) {
  const addSubUser = useAddSubuser();
  const { mutate: refresh } = useGetSubuser();
  return (
    <div className="pb-6" data-testid="add-person-page">
      <PatinetProfileForm
        fields={ADD_FIELDS}
        loading={INS_DEMO ? false : addSubUser.isLoading}
        errorsField={INS_DEMO ? undefined : { ...(addSubUser.data as any)?.data?.details }}
        onSubmit={async (d: any) => {
          const nextNc = cleanDigits(d.national_code);
          if (INS_DEMO) {
            const added = demoAddPerson({
              name: d.name,
              family: d.family,
              national_code: nextNc,
              gender: d.gender?.value,
              cell: d.cell,
              is_foreigner: d.is_foreigner ? '1' : '0',
            });
            askedPeople.add(String(added.id));
            emit({ ...getStore(), forWhom: String(added.id), forName: [added.name, added.family].filter(Boolean).join(' ') });
            onDone();
            return;
          }
          const res = await addSubUser.mutateAsync({
            ...d,
            national_code: nextNc,
            gender: d.gender?.value,
            is_foreigner: d.is_foreigner ? '1' : '0',
            is_foreigner_web: d.is_foreigner,
          });
          if (res.data.status === ClinicStatus.SUCCESS) {
            refresh();
            const id = res.data?.result?.id;
            if (id) {
              askedPeople.add(String(id));
              emit({ ...getStore(), forWhom: String(id), forName: [d.name, d.family].filter(Boolean).join(' ') });
            }
            onDone();
            return;
          }
          toast.error(res.data.message);
        }}
      />
    </div>
  );
}
