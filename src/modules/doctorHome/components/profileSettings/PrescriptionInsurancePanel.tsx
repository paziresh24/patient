import { apiGatewayClient } from '@/common/apis/client';
import { getDoctorMedicalCode } from '@/common/apis/services/doctor/getDoctorMedicalCode';
import Skeleton from '@/common/components/atom/skeleton';
import { SettingsButton, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { normalizeDigitInput } from '@/common/utils/normalizeDigitInput';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { Building2, HeartPulse, RotateCw, ShieldCheck } from 'lucide-react';
import { ComponentProps, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  type CenterLike,
  type InsuranceAuthInsurer,
  type PrescriptionInsurancesPayload,
  type SalamatAuthRow,
  type SakhadDoctorRecord,
  type SalamatDoctorRecord,
  type TaminDoctorRecord,
  buildSalamatAuthRows,
  dedupeCentersByTitleAddress,
  evaluateInsurances,
  extractApiErrorMessage,
  fetchDoctorCentersForInsurances,
  fetchPrescriptionInsurances,
  fetchSakhadAuthenticated,
  isAnyInsurerReady,
  isSakhadRegistered,
  pickSakhadRecord,
  notifyInsuranceAuthTelegram,
  pickBestSalamatRecordForIdentifiers,
  registerMyPatientsPrescriptionV2UserId,
  salamatStatusForIdentifiers,
  setOtpPanelOpen,
  shouldShowPrescriptionInsuranceUi,
  submitInsuranceAuthOtp,
  submitSakhadInsuranceAuth,
  submitSalamatInsuranceAuth,
  submitTaminInsuranceAuth,
  verifySakhadOtp,
} from '../../apis/prescriptionInsurances';
import { SavedPasswordGuide } from './SavedPasswordGuide';

/**
 * E-prescription insurer auth (port of Nelson ProfileInsurancesSection): Tamin for all centers,
 * Salamat per center (office + online visit 5532 grouped), SMS OTP step with a 10-min reuse lock.
 * Content-only; rendered inside the profile-settings screen.
 */

type Props = { onClose: () => void };

type TaminForm = { docId: string; nationalCode: string; mobileNo: string; username: string; password: string };
type SalamatForm = { medicalCode: string; username: string; password: string };
type SakhadForm = { username: string; mobile: string; medicalCode: string };
type Defaults = { medicalCode: string; nationalCode: string; cell: string };
type OtpState = { insurer: InsuranceAuthInsurer | 'sakhad'; sessionId: string; rowKey: string; identifier?: string; hint: string };

const TAMIN_KEY = 'tamin';
const SAKHAD_KEY = 'sakhad';
const SAKHAD_LOGO = 'https://bimehnama.s3.ir-thr-at1.arvanstorage.ir/base%2Fniruhaye-mosalah-insurance.svg';
const OTP_TITLES = { tamin: 'کد پیامک تأمین اجتماعی', salamat: 'کد پیامک بیمه سلامت', sakhad: 'کد پیامک نیروهای مسلح' } as const;
const LOAD_ERROR = 'ورود انجام شد، اما وضعیت بیمه بارگذاری نشد — دوباره تلاش کنید یا فرم احراز را پر کنید.';
const CENTERS_ERROR = 'لیست مراکز از سرویس نسخه‌نویسی بارگذاری نشد. لطفاً دوباره تلاش کنید.';

const toCell = (value?: string) => {
  const digits = normalizeDigitInput(String(value ?? ''));
  return digits && !digits.startsWith('0') ? `0${digits}` : digits;
};
const plain = (value: string, max: number) =>
  // eslint-disable-next-line no-control-regex -- strip control chars from free text
  value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<[^>]*>/g, '')
    .slice(0, max);

/** Status value at the row end: accent when verified, muted otherwise. */
const statusValue = (ready: boolean) => (ready ? 'احراز شده' : <span className="text-[#8a8a8a]">احراز نشده</span>);

/** Borderless field row: label as placeholder, repeated muted at the end once filled; locked = muted. */
const Field = ({ label, ...rest }: ComponentProps<typeof SettingsInput> & { label: string }) => (
  <SettingsInput
    aria-label={label}
    {...rest}
    placeholder={rest.placeholder ?? label}
    end={rest.value ? label : undefined}
    className={rest.disabled ? 'text-[#8a8a8a]' : undefined}
  />
);

const ErrorText = ({ children }: { children: ReactNode }) => (
  <span role="alert" className="text-red-500">
    {children}
  </span>
);

const SkeletonSection = ({ rows }: { rows: number }) => (
  <div className="overflow-hidden rounded-[14px] bg-white pb-1">
    <Skeleton w="6rem" h="0.8rem" rounded="full" className="mx-4 mb-2 mt-3.5" />
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex min-h-[46px] items-center gap-4 px-4">
        <Skeleton w="26px" h="26px" rounded="full" />
        <Skeleton w="40%" h="0.85rem" rounded="full" className="flex-1" />
        <Skeleton w="4rem" h="0.85rem" rounded="full" />
      </div>
    ))}
  </div>
);

const PanelSkeleton = () => (
  <div className="flex flex-1 flex-col gap-3" aria-busy="true" aria-label="در حال بارگذاری وضعیت احراز…">
    <Skeleton w="80%" h="0.8rem" rounded="full" className="mx-4 mt-1" />
    <SkeletonSection rows={1} />
    <SkeletonSection rows={2} />
  </div>
);

export const PrescriptionInsurancePanel = ({ onClose }: Props) => {
  void onClose;
  const user = useUserInfoStore(state => state.info);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [payload, setPayload] = useState<PrescriptionInsurancesPayload | null>(null);
  const [centers, setCenters] = useState<CenterLike[]>([]);
  const [defaults, setDefaults] = useState<Defaults>({ medicalCode: '', nationalCode: '', cell: '' });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [taminForm, setTaminForm] = useState<TaminForm>({ docId: '', nationalCode: '', mobileNo: '', username: '', password: '' });
  const [salamatForms, setSalamatForms] = useState<Record<string, SalamatForm>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [otp, setOtp] = useState<OtpState | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [otpPending, setOtpPending] = useState(false);
  const [sakhadAuthed, setSakhadAuthed] = useState(false);
  const [sakhadForm, setSakhadForm] = useState<SakhadForm>({ username: '', mobile: '', medicalCode: '' });
  const meRef = useRef<{ id: string; name: string; family: string }>({ id: '', name: '', family: '' });
  const enrolledRef = useRef(false);

  const evaluated = useMemo(() => evaluateInsurances(payload), [payload]);
  const salamatRecords = evaluated.salamatRecords;
  const salamatRows = useMemo(() => buildSalamatAuthRows(centers), [centers]);
  const anyConnected = useMemo(() => isAnyInsurerReady(payload, centers), [payload, centers]);
  const showUi = shouldShowPrescriptionInsuranceUi(defaults.medicalCode);
  const sakhadSaved = useMemo(() => isSakhadRegistered(pickSakhadRecord(payload)), [payload]);
  const sakhadReady = sakhadSaved && sakhadAuthed;

  const hydrateTamin = (record: TaminDoctorRecord | null, defs: Defaults) => {
    const nc = String(record?.nationalCode || defs.nationalCode || '').trim();
    setTaminForm({
      docId: String(record?.docId || record?.medicalCode || defs.medicalCode || '').trim(),
      nationalCode: nc,
      mobileNo: String(record?.mobileNo || defs.cell || '').trim(),
      username: String(record?.username || nc || '').trim(),
      password: '',
    });
  };

  const hydrateSakhad = (record: SakhadDoctorRecord | null, defs: Defaults) => {
    setSakhadForm({
      username: String(record?.username || defs.nationalCode || '').trim(),
      mobile: toCell(record?.mobile || defs.cell),
      medicalCode: String(record?.nomedicalSystem || record?.nomedical_system || defs.medicalCode || '').trim(),
    });
  };

  const hydrateSalamat = (row: SalamatAuthRow, records: SalamatDoctorRecord[], defs: Defaults) => {
    const rec = pickBestSalamatRecordForIdentifiers(records, row.identifiers);
    setSalamatForms(prev => ({
      ...prev,
      [row.key]: {
        medicalCode: String(rec?.medicalCode || defs.medicalCode || '').trim(),
        username: String(rec?.username || '').trim(),
        password: '',
      },
    }));
  };

  const enrollIfEligible = useCallback(async (connected: boolean) => {
    const uid = meRef.current.id;
    if (!connected || !uid || enrolledRef.current) return;
    enrolledRef.current = true;
    try {
      await registerMyPatientsPrescriptionV2UserId(uid);
    } catch {
      enrolledRef.current = false;
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const [me, medical, insResult, centersResult] = await Promise.all([
      apiGatewayClient
        .get('/v1/auth/me')
        .then(({ data }) => data?.users?.[0] ?? data ?? null)
        .catch(() => null),
      user.provider?.slug ? getDoctorMedicalCode(user.provider.slug) : Promise.resolve({ medical_code: '' }),
      fetchPrescriptionInsurances()
        .then(ins => ({ ok: true as const, ins }))
        .catch(err => ({ ok: false as const, err })),
      fetchDoctorCentersForInsurances()
        .then(list => ({ ok: true as const, list }))
        .catch(() => ({ ok: false as const, list: [] as CenterLike[] })),
    ]);

    meRef.current = {
      id: String(user.id ?? me?.id ?? ''),
      name: String(user.name || me?.name || ''),
      family: String(user.family || me?.family || ''),
    };
    const defs: Defaults = {
      medicalCode: String(medical?.medical_code || '').trim(),
      nationalCode: String(user.national_code || me?.national_code || '').trim(),
      cell: toCell(user.cell || me?.cell),
    };
    setDefaults(defs);

    const ins = insResult.ok ? insResult.ins : {};
    if (!insResult.ok) setLoadError(extractApiErrorMessage(insResult.err, LOAD_ERROR));
    else if (!centersResult.ok) setLoadError(CENTERS_ERROR);

    const next = evaluateInsurances(ins);
    const deduped = dedupeCentersByTitleAddress(centersResult.list, next.salamatRecords);
    setPayload(ins);
    setCenters(deduped);
    if (isSakhadRegistered(pickSakhadRecord(ins))) {
      fetchSakhadAuthenticated()
        .then(setSakhadAuthed)
        .catch(() => setSakhadAuthed(false));
    }
    hydrateTamin(next.taminRecord, defs);
    hydrateSakhad(pickSakhadRecord(ins), defs);
    buildSalamatAuthRows(deduped).forEach(row => hydrateSalamat(row, next.salamatRecords, defs));
    setLoading(false);
    void enrollIfEligible(next.hasTamin || next.hasSalamat || isAnyInsurerReady(ins, deduped));
  }, [enrollIfEligible, user.cell, user.family, user.id, user.name, user.national_code, user.provider?.slug]);

  useEffect(() => {
    void bootstrap();
    return () => setOtpPanelOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on open
  }, []);

  const refreshStatus = async () => {
    try {
      const next = await fetchPrescriptionInsurances();
      const ev = evaluateInsurances(next);
      setPayload(next);
      hydrateTamin(ev.taminRecord, defaults);
      salamatRows.forEach(row => hydrateSalamat(row, ev.salamatRecords, defaults));
      const connected = isAnyInsurerReady(next, centers) || ev.hasTamin || ev.hasSalamat;
      await enrollIfEligible(connected);
      // hasTamin / hasSalamat stay independent (never derived from `connected`).
      return { hasTamin: ev.hasTamin, hasSalamat: ev.hasSalamat };
    } catch {
      return { hasTamin: evaluated.hasTamin, hasSalamat: evaluated.hasSalamat };
    }
  };

  const notify = (opts: {
    insurer: 'tamin' | 'salamat' | 'salamat_otp';
    centerId?: string | null;
    taminDocId?: string | null;
    hasTamin?: boolean;
    hasSalamat?: boolean;
  }) => {
    const center = opts.centerId ? centers.find(c => String(c.id) === String(opts.centerId)) : undefined;
    notifyInsuranceAuthTelegram({
      user_id: meRef.current.id,
      name: meRef.current.name,
      family: meRef.current.family,
      cell: defaults.cell,
      medical_code: defaults.medicalCode,
      national_code: defaults.nationalCode,
      insurer: opts.insurer,
      center_id: opts.centerId,
      center_name: center?.name || center?.title || null,
      tamin_doc_id: opts.taminDocId,
      has_tamin: opts.hasTamin,
      has_salamat: opts.hasSalamat,
      slug: user.provider?.slug,
    });
  };

  const setError = (key: string, message: string) => setErrors(prev => ({ ...prev, [key]: message }));

  const toggle = (key: string, hydrate: () => void) => {
    if (openKey !== key) hydrate();
    setOpenKey(openKey === key ? null : key);
    setError(key, '');
  };

  const openOtp = (state: OtpState) => {
    setOtp(state);
    setOtpPanelOpen(true);
    setOtpCode('');
    setOtpError('');
    setOpenKey(state.rowKey);
  };

  const closeOtp = () => {
    setOtp(null);
    setOtpCode('');
    setOtpError('');
    setOtpPanelOpen(false);
  };

  const onSubmitTamin = async () => {
    if (pendingKey) return;
    setPendingKey(TAMIN_KEY);
    setError(TAMIN_KEY, '');
    try {
      const result = await submitTaminInsuranceAuth({
        docId: plain(taminForm.docId, 64),
        nationalCode: normalizeDigitInput(taminForm.nationalCode, 10),
        mobileNo: normalizeDigitInput(taminForm.mobileNo, 11) || taminForm.mobileNo.trim(),
        username: plain(taminForm.username, 64),
        password: plain(taminForm.password, 128),
      });
      if (!result.ok) {
        setError(TAMIN_KEY, result.message);
        toast.error(result.message);
        return;
      }
      if (result.kind !== 'saved') {
        openOtp({ insurer: 'tamin', sessionId: result.sessionId, rowKey: TAMIN_KEY, hint: result.hint });
        if (result.kind === 'otp_required') toast('کد پیامک ارسال شد؛ لطفاً کد را وارد کنید.');
        return;
      }
      const status = await refreshStatus();
      setOpenKey(null);
      toast.success('اطلاعات تأمین اجتماعی ثبت شد');
      notify({ insurer: 'tamin', taminDocId: plain(taminForm.docId, 64), hasTamin: true, hasSalamat: status.hasSalamat });
    } finally {
      setPendingKey(null);
    }
  };

  /** Reload the saved record and the live-session flag (the card is green only with both). */
  const refreshSakhad = async () => {
    try {
      const next = await fetchPrescriptionInsurances();
      setPayload(next);
      const record = pickSakhadRecord(next);
      hydrateSakhad(record, defaults);
      setSakhadAuthed(isSakhadRegistered(record) ? await fetchSakhadAuthenticated().catch(() => false) : false);
    } catch {
      setSakhadAuthed(await fetchSakhadAuthenticated().catch(() => false));
    }
  };

  const onSubmitSakhad = async () => {
    if (pendingKey) return;
    setPendingKey(SAKHAD_KEY);
    setError(SAKHAD_KEY, '');
    try {
      const result = await submitSakhadInsuranceAuth({
        username: plain(sakhadForm.username, 64),
        mobile: sakhadForm.mobile,
        nomedicalSystem: plain(sakhadForm.medicalCode, 64),
        cid: pickSakhadRecord(payload)?.cid,
      });
      if (!result.ok) {
        setError(SAKHAD_KEY, result.message);
        toast.error(result.message);
        if (result.saved) void refreshSakhad();
        return;
      }
      openOtp({ insurer: 'sakhad', sessionId: '', rowKey: SAKHAD_KEY, hint: result.hint });
      toast('کد پیامک ارسال شد؛ لطفاً کد را وارد کنید.');
    } finally {
      setPendingKey(null);
    }
  };

  const onSubmitSalamat = async (row: SalamatAuthRow, form: SalamatForm) => {
    if (pendingKey) return;
    setPendingKey(row.key);
    setError(row.key, '');
    try {
      const result = await submitSalamatInsuranceAuth({
        medicalCode: plain(form.medicalCode, 64),
        identifiers: row.identifiers,
        asIdentifiersArray: row.isOfficeOnlineGroup,
        username: plain(form.username, 64),
        password: plain(form.password, 128),
        records: salamatRecords,
      });
      if (!result.ok) {
        setError(row.key, result.message);
        toast.error(result.message);
        return;
      }
      if (result.kind !== 'saved') {
        openOtp({
          insurer: 'salamat',
          sessionId: result.sessionId,
          rowKey: row.key,
          identifier: result.identifier,
          hint: result.kind === 'otp_reuse' ? 'برای تکمیل احراز بیمه سلامت این مرکز، کد پیامک را وارد کنید.' : result.hint,
        });
        if (result.kind === 'otp_required') toast('کد پیامک ارسال شد؛ لطفاً کد را وارد کنید.');
        return;
      }
      const status = await refreshStatus();
      setOpenKey(null);
      toast.success('اطلاعات بیمه سلامت ذخیره شد');
      notify({
        insurer: 'salamat',
        centerId: row.isOfficeOnlineGroup ? row.identifiers.join(',') : row.identifiers[0],
        hasTamin: status.hasTamin,
        hasSalamat: true,
      });
    } finally {
      setPendingKey(null);
    }
  };

  const onSubmitOtp = async () => {
    if (otpPending || !otp) return;
    setOtpPending(true);
    setOtpError('');
    try {
      if (otp.insurer === 'sakhad') {
        const verified = await verifySakhadOtp(otpCode);
        if (!verified.ok) {
          setOtpError(verified.message);
          return;
        }
        await refreshSakhad();
        closeOtp();
        setOpenKey(null);
        toast.success('هویت نیروهای مسلح تأیید شد');
        return;
      }
      const result = await submitInsuranceAuthOtp({
        insurer: otp.insurer,
        code: normalizeDigitInput(otpCode, 8),
        sessionId: otp.sessionId,
      });
      if (!result.ok) {
        setOtpError(result.message);
        return;
      }
      const status = await refreshStatus();
      const done = otp;
      closeOtp();
      setOpenKey(null);
      toast.success(done.insurer === 'tamin' ? 'هویت تأمین اجتماعی تأیید شد' : 'هویت بیمه سلامت تأیید شد');
      notify({
        insurer: done.insurer === 'tamin' ? 'tamin' : 'salamat_otp',
        centerId: done.insurer === 'salamat' ? done.identifier : null,
        taminDocId: done.insurer === 'tamin' ? taminForm.docId : undefined,
        hasTamin: done.insurer === 'tamin' ? true : status.hasTamin,
        hasSalamat: done.insurer === 'salamat' ? true : status.hasSalamat,
      });
    } finally {
      setOtpPending(false);
    }
  };

  // OTP step: its own input section with the hint (or error) as footer, then the confirm button.
  const renderOtp = (o: OtpState) => (
    <>
      <SettingsSection
        title={OTP_TITLES[o.insurer]}
        footer={otpError ? <ErrorText>{otpError}</ErrorText> : o.hint || undefined}
      >
        <Field
          label="کد تأیید"
          placeholder="کد پیامک"
          value={otpCode}
          inputMode="numeric"
          maxLength={8}
          autoComplete="one-time-code"
          onChange={e => setOtpCode(normalizeDigitInput(e.target.value, 8))}
        />
      </SettingsSection>
      <SettingsButton loading={otpPending} onClick={() => void onSubmitOtp()}>
        تأیید و ادامه
      </SettingsButton>
    </>
  );

  const lockedOrEditable = (value: string, onChange: (v: string) => void) =>
    defaults.medicalCode
      ? { value, readOnly: true, disabled: true }
      : { value, onChange: (e: { target: { value: string } }) => onChange(plain(e.target.value, 64)) };

  if (loading) return <PanelSkeleton />;

  if (!showUi) {
    // Parent hides the row for psychologists; Nelson renders nothing here too.
    return null;
  }

  const taminReady = evaluated.hasTamin;
  const taminOpen = openKey === TAMIN_KEY;
  const taminOtp = taminOpen && otp?.rowKey === TAMIN_KEY;

  const sakhadOpen = openKey === SAKHAD_KEY;
  const sakhadOtp = sakhadOpen && otp?.rowKey === SAKHAD_KEY;

  const openSalamatRow = salamatRows.find(row => row.key === openKey);
  const salamatOtp = !!openSalamatRow && otp?.rowKey === openSalamatRow.key;
  const salamatStatusOf = (row: SalamatAuthRow) => salamatStatusForIdentifiers(salamatRecords, row.identifiers);
  const salamatFormOf = (row: SalamatAuthRow): SalamatForm => {
    const stored = salamatForms[row.key];
    return {
      medicalCode: String(stored?.medicalCode || defaults.medicalCode || '').trim(),
      username: String(stored?.username || ''),
      password: String(stored?.password || ''),
    };
  };
  const salamatHint = (row: SalamatAuthRow) => {
    const status = salamatStatusOf(row);
    return status === 'invalid'
      ? 'اطلاعات ورود را دوباره وارد کنید.'
      : status === 'incomplete'
      ? 'نام‌کاربری و رمز را تکمیل کنید تا احراز برای همه مراکز این گروه کامل شود.'
      : status === 'ready'
      ? 'در صورت تغییر رمز، به‌روزرسانی کنید.'
      : row.isOfficeOnlineGroup
      ? 'یک‌بار احراز برای مطب و ویزیت آنلاین کافی است.'
      : 'نام‌کاربری و رمز حساب بیمه سلامت را وارد کنید.';
  };

  return (
    <div className="flex flex-1 flex-col gap-3 pb-4">
      <p className="px-[18px] pt-1 text-[12.5px] leading-[19px] text-[#767c86]">
        <span className={anyConnected ? 'font-medium text-primary' : 'font-medium text-[#222]'}>
          {anyConnected ? 'آماده · ' : 'نیاز به احراز · '}
        </span>
        یک‌بار احراز هویت کافی است تا زمان ویزیت بتوانید نسخه ثبت کنید.
      </p>

      {loadError && (
        <SettingsSection footer={<ErrorText>{loadError}</ErrorText>}>
          <SettingsRow icon={RotateCw} tone="accent" title="تلاش دوباره" onClick={() => void bootstrap()} />
        </SettingsSection>
      )}

      <SettingsSection
        title="تأمین اجتماعی"
        footer={
          taminOpen && !taminOtp ? (
            errors[TAMIN_KEY] ? (
              <ErrorText>{errors[TAMIN_KEY]}</ErrorText>
            ) : (
              'کد نظام و کد ملی از پروفایل شماست. موبایل، نام کاربری تأمین اجتماعی و رمز عبور را تکمیل کنید.'
            )
          ) : undefined
        }
      >
        <SettingsRow
          icon={ShieldCheck}
          iconColor="bg-sky-600"
          title="همه مراکز"
          value={statusValue(taminReady)}
          onClick={() => toggle(TAMIN_KEY, () => hydrateTamin(evaluated.taminRecord, defaults))}
        />
        {taminOpen && !taminOtp && (
          <>
            <Field
              label="کد نظام پزشکی"
              placeholder="کد نظام پزشکی (مثلاً م-26993)"
              {...lockedOrEditable(taminForm.docId, v => setTaminForm(f => ({ ...f, docId: v })))}
            />
            <Field
              label="کد ملی"
              inputMode="numeric"
              maxLength={10}
              {...(defaults.nationalCode
                ? { value: taminForm.nationalCode, readOnly: true, disabled: true }
                : {
                    value: taminForm.nationalCode,
                    onChange: (e: { target: { value: string } }) => {
                      const nc = normalizeDigitInput(e.target.value, 10);
                      setTaminForm(f => ({ ...f, nationalCode: nc, username: f.username || nc }));
                    },
                  })}
            />
            <Field
              label="موبایل"
              type="tel"
              inputMode="tel"
              maxLength={11}
              value={taminForm.mobileNo}
              onChange={e => setTaminForm(f => ({ ...f, mobileNo: normalizeDigitInput(e.target.value, 11) }))}
            />
            <Field
              label="نام کاربری تأمین اجتماعی"
              autoComplete="username"
              value={taminForm.username}
              onChange={e => setTaminForm(f => ({ ...f, username: plain(e.target.value, 64) }))}
            />
            <Field
              label="رمز عبور"
              type="password"
              autoComplete="new-password"
              placeholder={taminReady ? 'رمز عبور (برای تغییر وارد کنید)' : 'رمز عبور'}
              value={taminForm.password}
              onChange={e => setTaminForm(f => ({ ...f, password: plain(e.target.value, 128) }))}
            />
          </>
        )}
      </SettingsSection>
      {taminOpen &&
        (taminOtp && otp ? (
          renderOtp(otp)
        ) : (
          <>
            <SavedPasswordGuide highlight="tamin" />
            <SettingsButton loading={pendingKey === TAMIN_KEY} onClick={() => void onSubmitTamin()}>
              {taminReady ? 'ذخیره تغییرات' : 'احراز و تأیید'}
            </SettingsButton>
          </>
        ))}

      {!centers.length ? (
        <SettingsSection title="بیمه سلامت">
          <p className="px-4 pb-2 pt-1 text-[13px] leading-5 text-[#8a8a8a]">
            لیست مراکز بارگذاری نشد — برای تأمین اجتماعی از فرم بالا استفاده کنید.
          </p>
        </SettingsSection>
      ) : (
        <>
          <SettingsSection
            title="بیمه سلامت"
            footer={
              openSalamatRow && !salamatOtp ? (
                errors[openSalamatRow.key] ? (
                  <ErrorText>{errors[openSalamatRow.key]}</ErrorText>
                ) : (
                  salamatHint(openSalamatRow)
                )
              ) : undefined
            }
          >
            {salamatRows.flatMap(row => {
              const form = salamatFormOf(row);
              const setForm = (patch: Partial<SalamatForm>) => setSalamatForms(prev => ({ ...prev, [row.key]: { ...form, ...patch } }));
              const existingPw = pickBestSalamatRecordForIdentifiers(salamatRecords, row.identifiers)?.password;
              const header = (
                <SettingsRow
                  key={row.key}
                  icon={row.isOfficeOnlineGroup ? HeartPulse : Building2}
                  iconColor={row.isOfficeOnlineGroup ? 'bg-green-600' : 'bg-teal-500'}
                  title={row.title}
                  subtitle={row.subtitle && row.subtitle.trim() !== '-' ? row.subtitle : undefined}
                  value={statusValue(salamatStatusOf(row) === 'ready')}
                  onClick={() => toggle(row.key, () => hydrateSalamat(row, salamatRecords, defaults))}
                />
              );
              if (openKey !== row.key || salamatOtp) return [header];
              // Fields are direct section children so the inset dividers keep working.
              return [
                header,
                <Field
                  key={`${row.key}-mc`}
                  label="کد نظام پزشکی"
                  placeholder="کد نظام پزشکی (مثلاً م-۳۷۴۵)"
                  {...lockedOrEditable(form.medicalCode, v => setForm({ medicalCode: v }))}
                />,
                <Field
                  key={`${row.key}-user`}
                  label="نام کاربری بیمه سلامت"
                  autoComplete="username"
                  value={form.username}
                  onChange={e => setForm({ username: plain(e.target.value, 64) })}
                />,
                <Field
                  key={`${row.key}-pw`}
                  label="رمز عبور"
                  type="password"
                  autoComplete="current-password"
                  placeholder={existingPw ? 'رمز عبور (برای تغییر وارد کنید)' : 'رمز عبور'}
                  value={form.password}
                  onChange={e => setForm({ password: plain(e.target.value, 128) })}
                />,
              ];
            })}
          </SettingsSection>
          {openSalamatRow &&
            (salamatOtp && otp ? (
              renderOtp(otp)
            ) : (
              <>
                <SavedPasswordGuide highlight="salamat" />
                <SettingsButton
                  loading={pendingKey === openSalamatRow.key}
                  onClick={() => void onSubmitSalamat(openSalamatRow, salamatFormOf(openSalamatRow))}
                >
                  {salamatStatusOf(openSalamatRow) === 'ready' ? 'ذخیره تغییرات' : 'احراز و تأیید'}
                </SettingsButton>
              </>
            ))}
        </>
      )}
      <SettingsSection
        title="نیروهای مسلح"
        footer={
          sakhadOpen && !sakhadOtp ? (
            errors[SAKHAD_KEY] ? (
              <ErrorText>{errors[SAKHAD_KEY]}</ErrorText>
            ) : (
              'کد ملی، موبایل و کد نظام از پروفایل شماست. با تأیید، کد پیامک نیروهای مسلح ارسال می‌شود.'
            )
          ) : undefined
        }
      >
        <SettingsRow
          iconSrc={SAKHAD_LOGO}
          title="احراز نیروهای مسلح"
          subtitle={
            sakhadReady ? 'احراز تکمیل شده' : sakhadSaved ? 'اطلاعات ثبت شده؛ تأیید احراز لازم است' : 'کدملی، موبایل و نظام پزشکی'
          }
          value={statusValue(sakhadReady)}
          onClick={() => toggle(SAKHAD_KEY, () => hydrateSakhad(pickSakhadRecord(payload), defaults))}
        />
        {sakhadOpen && !sakhadOtp && (
          <>
            <Field
              label="کدملی / نام کاربری"
              autoComplete="username"
              value={sakhadForm.username}
              onChange={e => setSakhadForm(f => ({ ...f, username: plain(e.target.value, 64) }))}
            />
            <Field
              label="موبایل"
              type="tel"
              inputMode="tel"
              maxLength={11}
              value={sakhadForm.mobile}
              onChange={e => setSakhadForm(f => ({ ...f, mobile: normalizeDigitInput(e.target.value, 11) }))}
            />
            <Field
              label="کد نظام پزشکی"
              placeholder="کد نظام پزشکی (مثلاً م-۳۷۴۵)"
              {...lockedOrEditable(sakhadForm.medicalCode, v => setSakhadForm(f => ({ ...f, medicalCode: v })))}
            />
          </>
        )}
      </SettingsSection>
      {sakhadOpen &&
        (sakhadOtp && otp ? (
          renderOtp(otp)
        ) : (
          <SettingsButton loading={pendingKey === SAKHAD_KEY} onClick={() => void onSubmitSakhad()}>
            {sakhadReady ? 'ذخیره تغییرات' : 'احراز و تأیید'}
          </SettingsButton>
        ))}
    </div>
  );
};

export default PrescriptionInsurancePanel;
