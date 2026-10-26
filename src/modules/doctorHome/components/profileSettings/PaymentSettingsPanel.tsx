import { getErrorMessage } from '@/common/utils/errorHandler';
import {
  Latin,
  SettingsActionRow,
  SettingsDone,
  SettingsInput,
  SettingsRadio,
  SettingsRow,
  SettingsSection,
} from '@/common/components/settings/settingsList';
import { normalizeDigitInput } from '@/common/utils/normalizeDigitInput';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Building2, CreditCard, Landmark, MessageSquareText, Plus, Repeat, Search, Trash2, UserRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  addBankAccountByCard,
  addBankAccountByIban,
  bankAccountsKey,
  BankAccount,
  deleteBankAccount,
  disableRecurringSettlement,
  enableRecurringSettlement,
  getBankAccounts,
  getPayAccounts,
  getPayCenter,
  getPayProfile,
  getRecurringSettlement,
  IbanInquiry,
  inquireIban,
  PayAccount,
  payAccountsKey,
  payCenterKey,
  PayProfile,
  payProfileKey,
  recurringKey,
  savePayProfile,
  setSettlementSms,
} from '../../apis/paymentSettings';
import { RowsSkeleton, RowSwitch } from './chatSettingsUi';

/**
 * Profile «تنظیمات پرداخت»: bank accounts and automatic settlement. Native port of the Katibe page
 * `dashboard/apps/katibe/setting` (katibe-front `financial-profiles`); same services and payloads.
 * Balance, transactions and manual settlement stay on the Nelson page, not here.
 */

type View = 'main' | 'card' | 'iban' | 'profile';

const CARD_LENGTH = 16;
const IBAN_LENGTH = 24;

const apiError = (error: unknown, fallback: string) => ((error as any)?.response?.data?.message ? getErrorMessage(error) : fallback);

const groupCard = (card?: string) => (card ? card.replace(/(\d{4})(?=\d)/g, '$1 ') : '');

const accountLabel = (account: PayAccount, isDoctor: boolean) =>
  isDoctor && account.account === 'p24' ? `ویزیت آنلاین ${account.name}` : account.name;

const BackRow = ({ onClick }: { onClick: () => void }) => (
  <SettingsSection>
    <SettingsActionRow icon={ArrowRight} title="بازگشت به تنظیمات پرداخت" onClick={onClick} />
  </SettingsSection>
);

const BankAccountRow = ({
  item,
  confirming,
  onAsk,
  onDelete,
}: {
  item: BankAccount;
  confirming: boolean;
  onAsk: () => void;
  onDelete: () => void;
}) => (
  <SettingsRow
    icon={Landmark}
    iconColor="bg-sky-500"
    title={item.ownername || item.name || 'حساب بانکی'}
    subtitle={
      <Latin>
        {item.iban || groupCard(item.cardid)}
        {item.payment_number ? ` · ${item.payment_number}` : ''}
      </Latin>
    }
    tone={confirming ? 'danger' : 'default'}
    onClick={confirming ? onDelete : onAsk}
    end={
      <span className="flex shrink-0 items-center gap-1 text-[12.5px] text-red-500">
        <Trash2 size={18} aria-hidden />
        {confirming ? 'حذف شود؟' : ''}
      </span>
    }
  />
);

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <SettingsSection title={label}>{children}</SettingsSection>
);

export const PaymentSettingsPanel = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const info = useUserInfoStore(state => state.info);
  const userId = String(info.id ?? '');
  const isDoctor = Boolean((info as any).is_doctor);
  const nationalCode = String(info.national_code ?? '');
  const mobile = String((info as any).cell ?? info.username ?? '');

  const [view, setView] = useState<View>('main');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [settlementAccount, setSettlementAccount] = useState<string | null>(null);

  const accounts = useQuery(payAccountsKey(userId), () => getPayAccounts(userId), { enabled: !!userId, retry: 1, staleTime: 0 });
  const current = useMemo<PayAccount | null>(() => {
    const all = accounts.data ?? [];
    return all.find(item => item.uniqueid === selectedId) ?? all[all.length - 1] ?? null;
  }, [accounts.data, selectedId]);
  const scopeKey = current ?? { id: '', type: 'userid' as const };

  const center = useQuery(payCenterKey(current?.id), () => getPayCenter(current!.id), {
    enabled: current?.type === 'centerid',
    retry: 1,
  });
  const isClinic = current?.type === 'centerid' && center.data?.type_id === 2;

  const profile = useQuery(payProfileKey(scopeKey), () => getPayProfile(current!), { enabled: !!current, retry: 1 });
  const bank = useQuery(bankAccountsKey(scopeKey), () => getBankAccounts(current!), { enabled: !!current, retry: 1, staleTime: 0 });
  const recurring = useQuery(recurringKey(scopeKey), () => getRecurringSettlement(current!), {
    enabled: !!current,
    retry: 1,
    staleTime: 0,
  });

  useEffect(() => {
    setView('main');
    setConfirmDelete(null);
    setSettlementAccount(null);
  }, [current?.uniqueid]);

  const refreshBank = () => queryClient.invalidateQueries(bankAccountsKey(scopeKey));
  const refreshRecurring = () => queryClient.invalidateQueries(recurringKey(scopeKey));

  const removeAccount = useMutation((accountId: number | string) => deleteBankAccount(accountId), {
    onSuccess: () => {
      toast.success('حساب مورد نظر با موفقیت حذف شد.');
      setConfirmDelete(null);
      refreshBank();
      refreshRecurring();
    },
    onError: error => toast.error(apiError(error, 'حذف حساب انجام نشد.')),
  });

  const enableSettlement = useMutation((accountId: number | string) => enableRecurringSettlement(accountId), {
    onSuccess: () => {
      toast.success('تسویه خودکار فعال شد.');
      refreshRecurring();
    },
    onError: error => toast.error(apiError(error, 'فعال‌سازی تسویه خودکار انجام نشد.')),
  });
  const disableSettlement = useMutation((accountId: number | string) => disableRecurringSettlement(accountId), {
    onSuccess: () => {
      toast.success('تسویه خودکار غیرفعال شد.');
      refreshRecurring();
    },
    onError: error => toast.error(apiError(error, 'غیرفعال‌سازی تسویه خودکار انجام نشد.')),
  });
  const smsMutation = useMutation(({ id, on }: { id: number | string; on: boolean }) => setSettlementSms(id, on), {
    onSuccess: refreshRecurring,
    onError: error => toast.error(apiError(error, 'ذخیره نشد.')),
  });

  if (accounts.isLoading) return <RowsSkeleton rows={5} />;
  if (accounts.isError || !current) {
    return (
      <SettingsSection footer="حساب مالی برای این کاربر پیدا نشد. اگر چند بار تکرار شد، بعداً دوباره امتحان کنید.">
        <SettingsRow icon={Repeat} iconColor="bg-slate-400" title="تلاش دوباره" onClick={() => accounts.refetch()} />
      </SettingsSection>
    );
  }

  const bankList = bank.data ?? [];
  const active = recurring.data ?? null;
  const settlementTarget = settlementAccount ?? (bankList[0] ? String(bankList[0].accountid) : null);
  const busy = enableSettlement.isLoading || disableSettlement.isLoading;

  if (view === 'card') {
    return (
      <CardForm
        account={current}
        nationalCode={profile.data?.national_id || nationalCode}
        mobile={mobile}
        onBack={() => setView('main')}
        onDone={() => {
          refreshBank();
          setView('main');
        }}
        onNeedProfile={() => setView('profile')}
      />
    );
  }
  if (view === 'iban') {
    return (
      <IbanForm
        account={current}
        onBack={() => setView('main')}
        onDone={() => {
          refreshBank();
          setView('main');
        }}
        onNeedProfile={() => setView('profile')}
      />
    );
  }
  if (view === 'profile') {
    return (
      <ProfileForm
        account={current}
        initial={profile.data ?? {}}
        onBack={() => setView('main')}
        onDone={() => {
          queryClient.invalidateQueries(payProfileKey(scopeKey));
          setView('main');
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {(accounts.data?.length ?? 0) > 1 && (
        <SettingsSection title="حساب کاربری" footer="تنظیمات پرداخت برای هر حساب جدا ثبت می‌شود.">
          {accounts.data!.map(item => (
            <SettingsRow
              key={item.uniqueid}
              icon={item.type === 'centerid' ? Building2 : UserRound}
              iconColor={item.type === 'centerid' ? 'bg-indigo-500' : 'bg-teal-500'}
              title={accountLabel(item, isDoctor)}
              onClick={() => setSelectedId(item.uniqueid)}
              end={<SettingsRadio checked={item.uniqueid === current.uniqueid} />}
            />
          ))}
        </SettingsSection>
      )}

      <SettingsSection
        title="تسویه خودکار"
        footer={
          active
            ? 'روزانه ۷ صبح کل موجودی حساب به‌صورت پایا برای شما واریز می‌شود.'
            : 'با فعال کردن تسویه خودکار، درآمد شما هر شب به حساب بانکی‌تان واریز می‌شود.'
        }
      >
        {recurring.isLoading ? (
          <SettingsRow icon={Repeat} iconColor="bg-slate-400" title="در حال بارگذاری…" />
        ) : (
          <SettingsRow
            icon={Repeat}
            iconColor="bg-emerald-500"
            title={active ? 'تسویه خودکار فعال است' : 'تسویه خودکار غیرفعال است'}
            subtitle={
              active ? (
                <Latin>
                  {active.iban}
                  {active.payment_number && String(active.payment_number).length > 1 ? ` · ${active.payment_number}` : ''}
                </Latin>
              ) : (
                bankList.length === 0 && 'ابتدا یک حساب بانکی ثبت کنید'
              )
            }
            value={active ? 'فعال' : undefined}
            end={
              <RowSwitch
                checked={!!active}
                label="تسویه خودکار"
                disabled={busy || (!active && !settlementTarget)}
                onChange={on => {
                  if (on && settlementTarget) enableSettlement.mutate(settlementTarget);
                  if (!on && active?.accountid != null) disableSettlement.mutate(active.accountid);
                }}
              />
            }
          />
        )}
        {active?.settlementrequestid != null && (
          <SettingsRow
            icon={MessageSquareText}
            iconColor="bg-amber-500"
            title="برای هر تسویه خودکار به من پیامک بده"
            end={
              <RowSwitch
                checked={!!active.metadata?.sms_alert}
                label="پیامک تسویه خودکار"
                disabled={smsMutation.isLoading}
                onChange={on => smsMutation.mutate({ id: active.settlementrequestid!, on })}
              />
            }
          />
        )}
      </SettingsSection>

      {!active && bankList.length > 1 && (
        <SettingsSection title="حساب واریز تسویه خودکار">
          {bankList.map(item => {
            const id = String(item.accountid);
            return (
              <SettingsRow
                key={id}
                icon={Landmark}
                iconColor="bg-sky-500"
                title={item.ownername || item.name || 'حساب بانکی'}
                subtitle={<Latin>{item.iban || groupCard(item.cardid)}</Latin>}
                onClick={() => setSettlementAccount(id)}
                end={<SettingsRadio checked={id === settlementTarget} />}
              />
            );
          })}
        </SettingsSection>
      )}

      <SettingsSection
        title="حساب بانکی"
        footer={bank.isLoading || bankList.length > 0 ? undefined : 'هنوز حسابی ثبت نشده است. یک حساب جدید ثبت کنید.'}
      >
        {bank.isLoading && <SettingsRow icon={Landmark} iconColor="bg-slate-400" title="در حال بارگذاری…" />}
        {bankList.map(item => {
          const id = String(item.accountid);
          return (
            <BankAccountRow
              key={id}
              item={item}
              confirming={confirmDelete === id}
              onAsk={() => setConfirmDelete(id)}
              onDelete={() => removeAccount.mutate(item.accountid)}
            />
          );
        })}
        <SettingsActionRow icon={CreditCard} title="ثبت با شماره کارت" onClick={() => setView('card')} />
        <SettingsActionRow icon={Plus} title="ثبت با شماره شبا" onClick={() => setView('iban')} />
      </SettingsSection>

      {isClinic && (
        <SettingsSection title="اطلاعات حقوقی" footer="برای ثبت حساب بانکی مرکز، این اطلاعات لازم است.">
          <SettingsRow
            icon={Building2}
            iconColor="bg-indigo-500"
            title={profile.data?.name || 'ثبت اطلاعات حقوقی'}
            subtitle={profile.data?.national_id ? <Latin>{profile.data.national_id}</Latin> : undefined}
            onClick={() => setView('profile')}
          />
        </SettingsSection>
      )}
    </div>
  );
};

/** A 403 from the register call means the legal profile is missing (the Katibe page opens it then). */
const needsProfile = (error: unknown) => (error as any)?.response?.status === 403;

const CardForm = ({
  account,
  nationalCode,
  mobile,
  onBack,
  onDone,
  onNeedProfile,
}: {
  account: PayAccount;
  nationalCode: string;
  mobile: string;
  onBack: () => void;
  onDone: () => void;
  onNeedProfile: () => void;
}) => {
  const [card, setCard] = useState('');
  const save = useMutation(() => addBankAccountByCard(account, card), {
    onSuccess: () => {
      toast.success('حساب مورد نظر ثبت گردید');
      onDone();
    },
    onError: error => {
      if (needsProfile(error) && account.type === 'centerid') {
        toast.error('ابتدا اطلاعات حقوقی مرکز را کامل کنید.');
        onNeedProfile();
        return;
      }
      toast.error(`خطا در ثبت حساب: ${apiError(error, 'شماره کارت را بررسی کنید')}`);
    },
  });
  const valid = card.length === CARD_LENGTH;
  return (
    <div className="flex flex-col gap-3">
      <BackRow onClick={onBack} />
      <SettingsSection
        title="ثبت با شماره کارت"
        footer={
          <>
            شماره کارت باید متعلق به شما بوده و با کد ملی <Latin>{nationalCode || '—'}</Latin> و شماره موبایل <Latin>{mobile || '—'}</Latin>{' '}
            بررسی می‌شود. کارت بلوبانک پذیرفته نمی‌شود.
          </>
        }
      >
        <SettingsInput
          aria-label="شمارهٔ کارت"
          type="tel"
          inputMode="numeric"
          maxLength={CARD_LENGTH}
          value={card}
          placeholder="شماره کارت را وارد کنید"
          error={card.length > 0 && !valid}
          onValueChange={value => setCard(normalizeDigitInput(value, CARD_LENGTH))}
        />
      </SettingsSection>
      <SettingsDone label="ثبت" loading={save.isLoading} disabled={!valid} onClick={() => save.mutate()} />
    </div>
  );
};

const IbanForm = ({
  account,
  onBack,
  onDone,
  onNeedProfile,
}: {
  account: PayAccount;
  onBack: () => void;
  onDone: () => void;
  onNeedProfile: () => void;
}) => {
  const [iban, setIban] = useState('');
  const [paymentNumber, setPaymentNumber] = useState('');
  const [inquiry, setInquiry] = useState<IbanInquiry | null>(null);
  const valid = iban.length === IBAN_LENGTH;

  const inquire = useMutation(() => inquireIban(iban), {
    onSuccess: result => {
      if (!result.ownerName && !result.accountNumber) {
        toast.error('خطا در عملیات استعلام. لطفا شماره شبا را بررسی کرده و مجددا تلاش نمایید');
        return;
      }
      setInquiry(result);
    },
    onError: () => toast.error('خطا در عملیات استعلام. لطفا شماره شبا را بررسی کرده و مجددا تلاش نمایید'),
  });
  const save = useMutation(() => addBankAccountByIban(account, { iban, paymentNumber, inquiry: inquiry! }), {
    onSuccess: () => {
      toast.success('حساب مورد نظر ثبت گردید');
      onDone();
    },
    onError: error => {
      if (needsProfile(error) && account.type === 'centerid') {
        toast.error('ابتدا اطلاعات حقوقی مرکز را کامل کنید.');
        onNeedProfile();
        return;
      }
      toast.error(`خطا در ثبت حساب: ${apiError(error, 'شماره شبا را بررسی کنید')}`);
    },
  });

  return (
    <div className="flex flex-col gap-3">
      <BackRow onClick={onBack} />
      <SettingsSection title="ثبت با شماره شبا" footer="شبا را بدون IR و فقط ۲۴ رقم وارد کنید.">
        <SettingsInput
          aria-label="شمارهٔ شبا"
          type="tel"
          inputMode="numeric"
          maxLength={IBAN_LENGTH}
          value={iban}
          placeholder="لطفا شماره شبا را وارد نمایید"
          end={<Latin>IR</Latin>}
          error={iban.length > 0 && !valid}
          onValueChange={value => {
            setIban(normalizeDigitInput(value, IBAN_LENGTH));
            setInquiry(null);
          }}
        />
        {!inquiry && (
          <SettingsActionRow icon={Search} title="استعلام" disabled={!valid} loading={inquire.isLoading} onClick={() => inquire.mutate()} />
        )}
      </SettingsSection>
      {inquiry && (
        <>
          <SettingsSection title="نتیجهٔ استعلام">
            <SettingsRow icon={UserRound} iconColor="bg-teal-500" title={inquiry.ownerName || '—'} subtitle="نام و نام خانوادگی" />
            <SettingsRow icon={Landmark} iconColor="bg-sky-500" title={inquiry.bankName || '—'} subtitle="بانک" />
            {inquiry.accountNumber && (
              <SettingsRow
                icon={CreditCard}
                iconColor="bg-slate-500"
                title={<Latin>{inquiry.accountNumber}</Latin>}
                subtitle="شماره حساب"
              />
            )}
          </SettingsSection>
          <SettingsSection title="شناسه واریز" footer="شناسه واریز را در صورت لزوم وارد کنید.">
            <SettingsInput
              aria-label="شناسهٔ واریز"
              type="tel"
              inputMode="numeric"
              value={paymentNumber}
              placeholder="شناسه واریز در صورت لزوم"
              onValueChange={value => setPaymentNumber(normalizeDigitInput(value, 30))}
            />
          </SettingsSection>
          <SettingsDone label="ثبت" loading={save.isLoading} onClick={() => save.mutate()} />
        </>
      )}
    </div>
  );
};

const PROFILE_FIELDS: Array<{ key: keyof PayProfile; label: string; numeric?: boolean; max?: number }> = [
  { key: 'name', label: 'نام' },
  { key: 'national_id', label: 'شناسه ملی', numeric: true, max: 11 },
  { key: 'registration_number', label: 'شناسه ثبت', numeric: true },
  { key: 'economic_code', label: 'شناسه اقتصادی', numeric: true },
  { key: 'postal_code', label: 'کد پستی', numeric: true, max: 10 },
  { key: 'phone', label: 'شماره تماس', numeric: true, max: 11 },
  { key: 'address', label: 'آدرس' },
];

const ProfileForm = ({
  account,
  initial,
  onBack,
  onDone,
}: {
  account: PayAccount;
  initial: PayProfile;
  onBack: () => void;
  onDone: () => void;
}) => {
  const [form, setForm] = useState<PayProfile>(initial);
  const save = useMutation(() => savePayProfile(account, form), {
    onSuccess: () => {
      toast.success('اطلاعات ذخیره شد.');
      onDone();
    },
    onError: error => toast.error(apiError(error, 'ذخیره نشد.')),
  });
  return (
    <div className="flex flex-col gap-3">
      <BackRow onClick={onBack} />
      {PROFILE_FIELDS.map(field => (
        <Field key={field.key} label={field.label}>
          <SettingsInput
            aria-label={field.label}
            {...(field.numeric ? { type: 'tel', inputMode: 'numeric' as const } : {})}
            value={form[field.key] ?? ''}
            placeholder={field.label}
            onValueChange={value =>
              setForm(prev => ({ ...prev, [field.key]: field.numeric ? normalizeDigitInput(value, field.max) : value }))
            }
          />
        </Field>
      ))}
      <SettingsDone label="ذخیره" loading={save.isLoading} disabled={!form.name} onClick={() => save.mutate()} />
    </div>
  );
};

export default PaymentSettingsPanel;
