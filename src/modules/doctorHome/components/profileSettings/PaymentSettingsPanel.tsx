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
import classNames from '@/common/utils/classNames';
import { normalizeDigitInput } from '@/common/utils/normalizeDigitInput';
import { usePaymentAccountStore } from '../../store/paymentAccount';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CreditCard, Landmark, MessageSquareText, Plus, Repeat, Search, Trash2, UserRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
  RecurringSettlement,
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

const CARD_LENGTH = 16;
const IBAN_LENGTH = 24;

const apiError = (error: unknown, fallback: string) => ((error as any)?.response?.data?.message ? getErrorMessage(error) : fallback);

const groupCard = (card?: string) => (card ? card.replace(/(\d{4})(?=\d)/g, '$1 ') : '');

const accountLabel = (account: PayAccount, isDoctor: boolean) =>
  isDoctor && account.account === 'p24' ? `ویزیت آنلاین ${account.name}` : account.name;

/** A 403 from the register call means the legal profile is missing (the Katibe page opens it then). */
const needsProfile = (error: unknown) => (error as any)?.response?.status === 403;

/** The accounts the doctor manages money for, and the one picked (the last one by default, like Katibe). */
const usePaymentAccount = () => {
  const info = useUserInfoStore(state => state.info);
  const userId = String(info.id ?? '');
  const selected = usePaymentAccountStore(state => state.uniqueid);
  const accounts = useQuery(payAccountsKey(userId), () => getPayAccounts(userId), { enabled: !!userId, retry: 1, staleTime: 0 });
  const current = useMemo<PayAccount | null>(() => {
    const all = accounts.data ?? [];
    return all.find(item => item.uniqueid === selected) ?? all[all.length - 1] ?? null;
  }, [accounts.data, selected]);
  return { info, accounts, current, isDoctor: Boolean((info as any).is_doctor) };
};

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

type Props = { onClose: () => void; onOpen?: (screen: 'paymentCard' | 'paymentIban' | 'paymentProfile') => void };

export const PaymentSettingsPanel = ({ onOpen }: Props) => {
  const queryClient = useQueryClient();
  const select = usePaymentAccountStore(state => state.select);
  const { accounts, current, isDoctor } = usePaymentAccount();

  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [settlementAccount, setSettlementAccount] = useState<string | null>(null);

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

  // Warm every account's data so switching the pills shows the other account at once.
  useEffect(() => {
    (accounts.data ?? []).forEach(item => {
      if (item.uniqueid === current?.uniqueid) return;
      queryClient.prefetchQuery(bankAccountsKey(item), () => getBankAccounts(item));
      queryClient.prefetchQuery(recurringKey(item), () => getRecurringSettlement(item));
      queryClient.prefetchQuery(payProfileKey(item), () => getPayProfile(item));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts.data, current?.uniqueid]);

  useEffect(() => {
    setConfirmDelete(null);
    setSettlementAccount(null);
  }, [current?.uniqueid]);

  // Every change shows at once; a refusal puts the old value back (no toasts on settings).
  const optimistic = <T,>(key: readonly unknown[], apply: (old: T | undefined) => T) => {
    const previous = queryClient.getQueryData<T>(key);
    queryClient.setQueryData<T>(key, apply);
    return () => queryClient.setQueryData(key, previous);
  };
  const bankKey = bankAccountsKey(scopeKey);
  const recKey = recurringKey(scopeKey);
  const settle = () => {
    queryClient.invalidateQueries(bankKey);
    queryClient.invalidateQueries(recKey);
  };

  const removeAccount = useMutation((accountId: number | string) => deleteBankAccount(accountId), {
    onMutate: accountId => {
      setConfirmDelete(null);
      const undoBank = optimistic<BankAccount[]>(bankKey, old => (old ?? []).filter(item => item.accountid !== accountId));
      const undoRec = optimistic<RecurringSettlement | null>(recKey, old => (old && old.accountid === accountId ? null : old ?? null));
      return () => {
        undoBank();
        undoRec();
      };
    },
    onError: (_error, _id, undo) => undo?.(),
    onSettled: settle,
  });

  const enableSettlement = useMutation((accountId: number | string) => enableRecurringSettlement(accountId), {
    onMutate: accountId => {
      const item = (queryClient.getQueryData<BankAccount[]>(bankKey) ?? []).find(row => row.accountid === accountId);
      return optimistic<RecurringSettlement | null>(recKey, () => ({
        accountid: accountId,
        iban: item?.iban,
        payment_number: item?.payment_number,
        metadata: { sms_alert: false },
      }));
    },
    onError: (_error, _id, undo) => undo?.(),
    onSettled: settle,
  });
  const disableSettlement = useMutation((accountId: number | string) => disableRecurringSettlement(accountId), {
    onMutate: () => optimistic<RecurringSettlement | null>(recKey, () => null),
    onError: (_error, _id, undo) => undo?.(),
    onSettled: settle,
  });
  const smsMutation = useMutation(({ id, on }: { id: number | string; on: boolean }) => setSettlementSms(id, on), {
    onMutate: ({ on }) =>
      optimistic<RecurringSettlement | null>(recKey, old => (old ? { ...old, metadata: { ...old.metadata, sms_alert: on } } : old ?? null)),
    onError: (_error, _vars, undo) => undo?.(),
    onSettled: settle,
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
  // One skeleton while an account's data is still coming, so sections never pop in and out under the pills.
  const loadingAccount = bank.isLoading || recurring.isLoading;
  const settlementTarget = settlementAccount ?? (bankList[0] ? String(bankList[0].accountid) : null);

  return (
    <div className="flex flex-col gap-3">
      {(accounts.data?.length ?? 0) > 1 && (
        <div role="tablist" aria-label="حساب" className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
          {accounts.data!.map(item => {
            const on = item.uniqueid === current.uniqueid;
            return (
              <button
                key={item.uniqueid}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => select(item.uniqueid)}
                className={classNames(
                  'flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13.5px] transition-colors duration-150',
                  (accounts.data?.length ?? 0) <= 2 ? 'min-w-0 flex-1' : 'shrink-0',
                  on ? 'bg-primary text-white' : 'bg-white text-[#222] active:bg-black/[0.06]',
                )}
              >
                {item.type === 'centerid' ? <Building2 size={16} aria-hidden /> : <UserRound size={16} aria-hidden />}
                <span className="min-w-0 max-w-[200px] truncate">{accountLabel(item, isDoctor)}</span>
              </button>
            );
          })}
        </div>
      )}

      {loadingAccount ? (
        <RowsSkeleton rows={4} />
      ) : (
        <>
          {(bankList.length > 0 || active) && (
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
                    ) : undefined
                  }
                  onClick={() => {
                    if (!active && settlementTarget) enableSettlement.mutate(settlementTarget);
                    if (active?.accountid != null) disableSettlement.mutate(active.accountid);
                  }}
                  end={
                    <RowSwitch
                      checked={!!active}
                      label="تسویه خودکار"
                      disabled={!active && !settlementTarget}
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
                  onClick={() => smsMutation.mutate({ id: active.settlementrequestid!, on: !active.metadata?.sms_alert })}
                  end={
                    <RowSwitch
                      checked={!!active.metadata?.sms_alert}
                      label="پیامک تسویه خودکار"
                      onChange={on => smsMutation.mutate({ id: active.settlementrequestid!, on })}
                    />
                  }
                />
              )}
            </SettingsSection>
          )}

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
            <SettingsActionRow icon={CreditCard} title="ثبت با شماره کارت" onClick={() => onOpen?.('paymentCard')} />
            <SettingsActionRow icon={Plus} title="ثبت با شماره شبا" onClick={() => onOpen?.('paymentIban')} />
          </SettingsSection>

          {isClinic && (
            <SettingsSection title="اطلاعات حقوقی" footer="برای ثبت حساب بانکی مرکز، این اطلاعات لازم است.">
              <SettingsRow
                icon={Building2}
                iconColor="bg-indigo-500"
                title={profile.data?.name || 'ثبت اطلاعات حقوقی'}
                subtitle={profile.data?.national_id ? <Latin>{profile.data.national_id}</Latin> : undefined}
                onClick={() => onOpen?.('paymentProfile')}
              />
            </SettingsSection>
          )}
        </>
      )}
    </div>
  );
};

/** Inline error under a field; settings screens never use toasts. */
const ErrorText = ({ children }: { children: string }) => <span className="text-red-500">{children}</span>;

export const PaymentCardPanel = ({ onClose, onOpen }: Props) => {
  const queryClient = useQueryClient();
  const { info, current } = usePaymentAccount();
  const [card, setCard] = useState('');
  const [error, setError] = useState('');
  const valid = card.length === CARD_LENGTH;
  const profile = useQuery(payProfileKey(current ?? { id: '', type: 'userid' }), () => getPayProfile(current!), { enabled: !!current });
  const nationalCode = profile.data?.national_id || String(info.national_code ?? '');
  const rawMobile = normalizeDigitInput(String((info as any).cell ?? info.username ?? ''));
  const mobile = rawMobile && !rawMobile.startsWith('0') ? `0${rawMobile}` : rawMobile;

  const save = useMutation(() => addBankAccountByCard(current!, card), {
    onSuccess: () => {
      queryClient.invalidateQueries(bankAccountsKey(current!));
      onClose();
    },
    onError: err => {
      if (needsProfile(err) && current?.type === 'centerid') return onOpen?.('paymentProfile');
      setError(`خطا در ثبت حساب: ${apiError(err, 'شماره کارت را بررسی کنید')}`);
    },
  });
  if (!current) return <RowsSkeleton rows={2} />;
  return (
    <div className="flex flex-col gap-3">
      <SettingsSection
        footer={
          error ? (
            <ErrorText>{error}</ErrorText>
          ) : (
            <>
              شماره کارت باید متعلق به شما بوده و با کد ملی <Latin>{nationalCode || '—'}</Latin> و شماره موبایل{' '}
              <Latin>{mobile || '—'}</Latin> بررسی می‌شود. کارت بلوبانک پذیرفته نمی‌شود.
            </>
          )
        }
      >
        <SettingsInput
          aria-label="شمارهٔ کارت"
          type="tel"
          inputMode="numeric"
          maxLength={CARD_LENGTH}
          value={card}
          placeholder="شماره کارت را وارد کنید"
          error={!!error || (card.length > 0 && !valid)}
          onValueChange={value => {
            setCard(normalizeDigitInput(value, CARD_LENGTH));
            setError('');
          }}
        />
      </SettingsSection>
      <SettingsDone label="ثبت" loading={save.isLoading} disabled={!valid} onClick={() => save.mutate()} />
    </div>
  );
};

export const PaymentIbanPanel = ({ onClose, onOpen }: Props) => {
  const queryClient = useQueryClient();
  const { current } = usePaymentAccount();
  const [iban, setIban] = useState('');
  const [paymentNumber, setPaymentNumber] = useState('');
  const [inquiry, setInquiry] = useState<IbanInquiry | null>(null);
  const [error, setError] = useState('');
  const valid = iban.length === IBAN_LENGTH;
  const inquiryFailed = 'خطا در عملیات استعلام. لطفا شماره شبا را بررسی کرده و مجددا تلاش نمایید';

  const inquire = useMutation(() => inquireIban(iban), {
    onSuccess: result => (!result.ownerName && !result.accountNumber ? setError(inquiryFailed) : setInquiry(result)),
    onError: () => setError(inquiryFailed),
  });
  const save = useMutation(() => addBankAccountByIban(current!, { iban, paymentNumber, inquiry: inquiry! }), {
    onSuccess: () => {
      queryClient.invalidateQueries(bankAccountsKey(current!));
      onClose();
    },
    onError: err => {
      if (needsProfile(err) && current?.type === 'centerid') return onOpen?.('paymentProfile');
      setError(`خطا در ثبت حساب: ${apiError(err, 'شماره شبا را بررسی کنید')}`);
    },
  });
  if (!current) return <RowsSkeleton rows={2} />;

  return (
    <div className="flex flex-col gap-3">
      <SettingsSection footer={error ? <ErrorText>{error}</ErrorText> : 'شبا را بدون IR و فقط ۲۴ رقم وارد کنید.'}>
        <SettingsInput
          aria-label="شمارهٔ شبا"
          type="tel"
          inputMode="numeric"
          maxLength={IBAN_LENGTH}
          value={iban}
          placeholder="لطفا شماره شبا را وارد نمایید"
          end={<Latin>IR</Latin>}
          error={!!error || (iban.length > 0 && !valid)}
          onValueChange={value => {
            setIban(normalizeDigitInput(value, IBAN_LENGTH));
            setInquiry(null);
            setError('');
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

export const PaymentProfilePanel = ({ onClose }: Props) => {
  const queryClient = useQueryClient();
  const { current } = usePaymentAccount();
  const profile = useQuery(payProfileKey(current ?? { id: '', type: 'userid' }), () => getPayProfile(current!), { enabled: !!current });
  const [form, setForm] = useState<PayProfile | null>(null);
  const [error, setError] = useState('');
  const values = form ?? profile.data ?? {};
  const save = useMutation(() => savePayProfile(current!, values), {
    onSuccess: () => {
      queryClient.invalidateQueries(payProfileKey(current!));
      onClose();
    },
    onError: err => setError(apiError(err, 'ذخیره نشد.')),
  });
  if (!current || profile.isLoading) return <RowsSkeleton rows={4} />;
  return (
    <div className="flex flex-col gap-3">
      {PROFILE_FIELDS.map((field, index) => (
        <SettingsSection
          key={field.key}
          title={field.label}
          footer={error && index === PROFILE_FIELDS.length - 1 ? <ErrorText>{error}</ErrorText> : undefined}
        >
          <SettingsInput
            aria-label={field.label}
            {...(field.numeric ? { type: 'tel', inputMode: 'numeric' as const } : {})}
            value={values[field.key] ?? ''}
            placeholder={field.label}
            onValueChange={value => {
              setError('');
              setForm({ ...values, [field.key]: field.numeric ? normalizeDigitInput(value, field.max) : value });
            }}
          />
        </SettingsSection>
      ))}
      <SettingsDone label="ذخیره" loading={save.isLoading} disabled={!values.name} onClick={() => save.mutate()} />
    </div>
  );
};

export default PaymentSettingsPanel;
