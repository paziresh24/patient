import classNames from '@/common/utils/classNames';
import { PanelPrimaryButton } from '../../../components/ui';
import { SheetBody } from '../../vacation/components/ui';
import { DsDrawer } from '@/modules/doctorHome/components/DsDrawer';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { Check, ChevronDown, DollarSign, Info, Pencil, Tag } from 'lucide-react';
import { SheetSelect } from '../../../components/sheetSelect';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { acceptPaymentRules, cleanupProfileImage, editCost, getAvgCostOnlineVisit, patchPaymentSettings } from '../../../apis/tariffs';
import { usePaymentSettings } from '../queries';
import {
  CLINIC_TARIFF_OPTIONS_TOMAN,
  MAX_SERVICE_NAME_LENGTH,
  ONLINE_VISIT_CENTER_ID,
  VISIT_PRICE_OPTIONS_TOMAN,
  formatToman,
  parseTomanInput,
  resolveInitialPriceSelect,
  resolvePreviousDepositRial,
  rialToToman,
  sanitizeServiceNameInput,
  toFaDigits,
  type PriceSelectValue,
} from '../utils';

type Props = {
  onClose: () => void;
  centerId: string | number;
  centerTypeId?: number;
  serviceId: string | number;
  serviceAlias: string;
  initialFreePrice?: number;
  serviceTypeId: number;
  doctorId?: number;
};

const FIELD = 'h-11 w-full rounded-xl bg-gray-100 px-3 text-[15px] text-[#222] outline-none placeholder:text-[#a3a3a3] focus:ring-2 focus:ring-primary/30';
const LABEL = 'mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-primary';

const InfoRow = ({ label, value, end }: { label: string; value: string; end?: ReactNode }) => (
  <div className="mt-3 flex min-h-[48px] items-center gap-2 border-t border-black/[0.06] py-3 text-[14px]">
    <span className="text-[#767c86]">{label}</span>
    <span className="flex-1 font-medium tabular-nums text-emerald-600">{value}</span>
    {end}
  </div>
);

/** Bottom-sheet price editor; same fields, validation and calls as nelson's service edit dialog. */
export const EditCostModal = ({ onClose, centerId, centerTypeId, serviceId, serviceAlias, initialFreePrice, serviceTypeId, doctorId }: Props) => {
  const queryClient = useQueryClient();
  const isOnlineCenter = String(centerId) === ONLINE_VISIT_CENTER_ID;
  const isClinicCenter = Number(centerTypeId) === 1;

  const settingsQuery = usePaymentSettings(centerId, true);
  const paymentSettings = settingsQuery.data ?? (settingsQuery.isError ? {} : null);
  const avgQuery = useQuery(['panel', 'tariffs', 'avg-cost'], getAvgCostOnlineVisit, {
    enabled: isOnlineCenter,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const loadingAvgCost = isOnlineCenter && avgQuery.isLoading;
  const avgCostMessage = loadingAvgCost ? 'در حال دریافت مبلغ پیشنهادی...' : avgQuery.data?.message ?? '';
  const avgCostToman = avgQuery.data ? rialToToman(avgQuery.data.avg_cost) || null : null;

  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(true);
  const [priceSelect, setPriceSelect] = useState<PriceSelectValue | ''>('');
  const [customPriceInput, setCustomPriceInput] = useState('');
  const [serviceNameInput, setServiceNameInput] = useState(() => sanitizeServiceNameInput(serviceAlias));
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [shareHintOpen, setShareHintOpen] = useState(false);
  const priceAutoSetRef = useRef(false);
  const customInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (settingsQuery.isError) toast.error('خطا در بارگذاری تنظیمات پرداخت');
  }, [settingsQuery.isError]);

  const paymentActive = paymentSettings?.active !== '0' && paymentSettings?.active !== 0;

  const selectedToman = useMemo((): number => {
    if (priceSelect === 'custom') return parseTomanInput(customPriceInput);
    if (typeof priceSelect === 'number' && Number.isFinite(priceSelect)) return priceSelect;
    // The average suggestion is optional; a missing value is not invalid while it loads.
    if (priceSelect === 'avg') {
      if (avgCostToman && avgCostToman > 0) return avgCostToman;
      return VISIT_PRICE_OPTIONS_TOMAN[0] ?? 0;
    }
    return -1;
  }, [priceSelect, customPriceInput, avgCostToman]);

  const isFreeService = !isOnlineCenter && selectedToman === 0;
  const doctorShare = isOnlineCenter && selectedToman > 0 ? Math.round(selectedToman * 0.7) : 0;
  const priceOptions = isOnlineCenter ? VISIT_PRICE_OPTIONS_TOMAN : CLINIC_TARIFF_OPTIONS_TOMAN;

  useEffect(() => {
    if (!paymentSettings || priceAutoSetRef.current) return;

    const paymentIsActive = paymentSettings.active !== '0' && paymentSettings.active !== 0;
    if (!isOnlineCenter && !paymentIsActive) {
      setPriceSelect(0);
      setCustomPriceInput('');
      priceAutoSetRef.current = true;
      return;
    }

    const serviceToman = initialFreePrice != null ? rialToToman(initialFreePrice) : null;
    const settingsToman = rialToToman(paymentSettings.deposit_amount);
    const depositToman = serviceToman != null ? serviceToman : settingsToman;

    if (!isOnlineCenter && depositToman <= 0) {
      setPriceSelect(0);
      setCustomPriceInput('');
      priceAutoSetRef.current = true;
      return;
    }
    if (depositToman <= 0) return;

    const initial = resolveInitialPriceSelect(depositToman, avgCostToman, !isOnlineCenter);
    // Wait for the average suggestion before picking «avg».
    if (initial.select === 'avg' && !avgCostToman) return;

    setPriceSelect(initial.select);
    setCustomPriceInput(initial.customInput);
    priceAutoSetRef.current = true;
  }, [paymentSettings, initialFreePrice, avgCostToman, isOnlineCenter, loadingAvgCost]);

  const choose = (raw: string) => {
    const value: PriceSelectValue = raw === 'custom' || raw === 'avg' ? raw : Number(raw);
    priceAutoSetRef.current = true;
    setPriceSelect(value);
    if (value === 'custom') {
      setTimeout(() => {
        customInputRef.current?.focus({ preventScroll: true });
        customInputRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 350);
    }
  };

  const validate = (): string | null => {
    if (!serviceNameInput.trim()) return 'وارد کردن نام خدمت الزامی است.';
    if (priceSelect === '') return 'انتخاب تعرفه الزامی است';
    if (!isOnlineCenter && selectedToman === 0) return null;
    if (priceSelect === 'custom') {
      const val = parseTomanInput(customPriceInput);
      if (!val) return 'مبلغ ویزیت نمی‌تواند صفر باشد';
      if (val <= 10000) return `مبلغ باید بیشتر از ${toFaDigits('10000')} تومان باشد.`;
    }
    if (selectedToman <= 0) return 'وارد کردن مبلغ الزامی است';
    return null;
  };

  const runProfileCleanup = () => {
    if (doctorId == null || !Number.isFinite(Number(doctorId))) return;
    void cleanupProfileImage(Number(doctorId)).catch(error => {
      console.error('Profile cleanup failed after service cost save:', error);
    });
  };

  const close = () => {
    setOpen(false);
    setTimeout(onClose, 250);
  };

  const finish = () => {
    queryClient.invalidateQueries(['panel', 'tariffs', 'services']);
    queryClient.invalidateQueries(['panel', 'tariffs', 'payment', String(centerId)]);
    close();
  };

  const save = async () => {
    const errorMsg = validate();
    if (errorMsg) {
      toast.error(errorMsg);
      return;
    }

    const aliasToSend = serviceNameInput.trim() || serviceAlias;
    const toman = selectedToman;

    setSaving(true);
    try {
      // مسیر رایگان مطب: edit-cost با active:0 جواب 422 می‌دهد، پس فقط پرداخت آنلاین مرکز غیرفعال می‌شود.
      // مبلغ قبلی حفظ می‌شود؛ اگر نام عوض شده، اول alias با مبلغ قبلی ذخیره می‌شود.
      if (!isOnlineCenter && isFreeService) {
        const previousDepositRial = resolvePreviousDepositRial(initialFreePrice, paymentSettings);
        const aliasChanged = aliasToSend !== serviceAlias;

        if (aliasChanged && previousDepositRial > 0) {
          const editResult = await editCost({
            active: 1,
            center_id: centerId,
            service_id: serviceId,
            service_alias: aliasToSend,
            service_type_id: serviceTypeId,
            deposit_amount: previousDepositRial,
          });
          if (editResult.status === '422') {
            toast.error(editResult.message || 'خطا در ذخیره مبلغ');
            return;
          }
        }

        await patchPaymentSettings({
          active: 0,
          center_id: centerId,
          ...(previousDepositRial > 0 ? { deposit_amount: previousDepositRial } : {}),
        });

        runProfileCleanup();
        toast.success(
          aliasChanged && previousDepositRial > 0
            ? 'نام خدمت ذخیره شد و پرداخت آنلاین غیرفعال شد.'
            : 'خدمت رایگان ذخیره شد و پرداخت آنلاین غیرفعال شد.',
        );
        finish();
        return;
      }

      if (!toman || toman <= 0) {
        toast.error('وارد کردن مبلغ الزامی است');
        return;
      }

      const editResult = await editCost({
        active: 1,
        center_id: centerId,
        service_id: serviceId,
        service_alias: aliasToSend,
        service_type_id: serviceTypeId,
        deposit_amount: toman * 10,
      });
      if (editResult.status === '422') {
        toast.error(editResult.message || 'خطا در ذخیره مبلغ');
        return;
      }

      if (!isOnlineCenter) {
        await patchPaymentSettings({ active: 1, center_id: centerId, deposit_amount: toman * 10 });
      } else if (!paymentActive && priceSelect === 'custom') {
        await patchPaymentSettings({ active: 1, center_id: centerId, deposit_amount: toman * 10 });
      }

      if (rulesAccepted) {
        await acceptPaymentRules(true);
      }

      runProfileCleanup();
      toast.success(aliasToSend !== serviceAlias ? 'نام و مبلغ خدمت به‌روزرسانی شد.' : 'مبلغ جدید آپدیت شد.');
      finish();
    } catch (error) {
      console.error('Error saving service cost:', error);
      const axiosMessage =
        axios.isAxiosError(error) && typeof error.response?.data?.message === 'string' ? error.response.data.message : null;
      toast.error(axiosMessage || 'خطا در ذخیره مبلغ');
    } finally {
      setSaving(false);
    }
  };

  const showRulesCheckbox = isOnlineCenter || selectedToman > 0;
  const customAmount = parseTomanInput(customPriceInput);
  const priceLabel = isOnlineCenter ? 'مبلغ ویزیت' : 'تعرفه';
  const customLabel = isOnlineCenter ? 'قیمت دلخواه' : 'تعرفه دلخواه';

  const triggerText = (() => {
    if (priceSelect === '') return isOnlineCenter ? 'انتخاب مبلغ ویزیت' : 'انتخاب تعرفه';
    if (priceSelect === 'custom') return customAmount > 0 ? formatToman(customAmount) : customLabel;
    if (priceSelect === 'avg' && avgCostToman) return `${formatToman(avgCostToman)} · میانگین تخصص`;
    return typeof priceSelect === 'number' ? formatToman(priceSelect) : '';
  })();

  const sheetOptions = [
    ...priceOptions.map(price => ({ value: String(price), label: formatToman(price) })),
    ...(isOnlineCenter && avgCostToman ? [{ value: 'avg', label: formatToman(avgCostToman), meta: 'میانگین تخصص' }] : []),
    { value: 'custom', label: customLabel, meta: 'مبلغ را خودتان وارد کنید' },
  ];

  return (
    <DsDrawer open={open} onOpenChange={next => !saving && (next ? setOpen(true) : close())} title="ویرایش خدمت" level={1}>
      <SheetBody
        title="ویرایش خدمت"
        footer={
          <div className="pb-[env(safe-area-inset-bottom)]">
            <PanelPrimaryButton disabled={saving || paymentSettings === null} onClick={save}>
              {saving ? 'در حال ذخیره...' : 'ذخیره تغییرات'}
            </PanelPrimaryButton>
            <button
              type="button"
              disabled={saving}
              onClick={close}
              className="mt-1 flex h-11 w-full items-center justify-center rounded-xl text-[14px] font-medium text-primary transition-colors duration-150 active:bg-black/[0.04] disabled:opacity-50"
            >
              انصراف
            </button>
          </div>
        }
      >
        <label className={LABEL} htmlFor="tariff-service-name">
          <Tag size={16} strokeWidth={1.8} className="shrink-0 text-[#8a8a8a]" aria-hidden />
          نام خدمت
        </label>
        <div className="relative">
        <input
          id="tariff-service-name"
          type="text"
          dir="auto"
          value={serviceNameInput}
          onChange={event => setServiceNameInput(sanitizeServiceNameInput(event.target.value))}
          placeholder="نام خدمت را وارد کنید"
          autoComplete="off"
          maxLength={MAX_SERVICE_NAME_LENGTH}
          aria-label="نام خدمت"
          className={classNames(FIELD, 'pe-10')}
        />
        <Pencil size={16} strokeWidth={1.8} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[#8a8a8a]" aria-hidden />
        </div>

        {isOnlineCenter && (loadingAvgCost || avgCostMessage) ? (
          <p className="mt-2 flex items-center gap-2 text-[12px] leading-5 text-[#767c86]">
            {loadingAvgCost ? <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-gray-300 border-t-primary" aria-hidden /> : null}
            {avgCostMessage || 'در حال دریافت مبلغ پیشنهادی...'}
          </p>
        ) : null}

        <p className={classNames(LABEL, 'mt-5')}>
          <DollarSign size={16} strokeWidth={1.8} className="shrink-0 text-[#8a8a8a]" aria-hidden />
          {priceLabel}
        </p>
        {paymentSettings === null ? (
          <div className="h-11 animate-pulse rounded-xl bg-gray-100" />
        ) : (
          <SheetSelect title={priceLabel} value={priceSelect === '' ? '' : String(priceSelect)} options={sheetOptions} onChange={choose} triggerClassName="w-full">
            {() => (
              <span className="flex h-11 w-full items-center justify-between gap-2 rounded-xl bg-gray-100 px-3 transition-colors duration-150 active:bg-gray-200">
                <span className={classNames('truncate text-[15px]', priceSelect === '' ? 'text-[#a3a3a3]' : 'text-[#222]')}>{triggerText}</span>
                <ChevronDown size={18} strokeWidth={1.8} className="shrink-0 text-[#8a8a8a]" aria-hidden />
              </span>
            )}
          </SheetSelect>
        )}

        {priceSelect === 'custom' && (
          <div className="mt-3">
            <p className="text-[13px] font-medium text-primary">مبلغ دلخواه (تومان)</p>
            <p className="mb-1.5 text-[12.5px] text-[#767c86]">مبلغ ویزیت را در کادر زیر وارد کنید</p>
            <input
              ref={customInputRef}
              inputMode="numeric"
              dir="ltr"
              placeholder="مثلاً ۳۵۰,۰۰۰"
              value={customPriceInput}
              onChange={event => {
                priceAutoSetRef.current = true;
                setCustomPriceInput(event.target.value);
              }}
              aria-label="مبلغ دلخواه به تومان"
              className={classNames(FIELD, 'text-left')}
            />
            <p className="mt-1.5 text-[12px] text-[#767c86]">{customAmount > 0 ? formatToman(customAmount) : 'عدد را به تومان بنویسید'}</p>
          </div>
        )}

        {isOnlineCenter && paymentSettings?.deposit_amount != null && selectedToman > 0 && (
          <>
            <InfoRow
              label="سهم درمانگر:"
              value={formatToman(doctorShare)}
              end={
                <button type="button" aria-label="اطلاعات" aria-expanded={shareHintOpen} onClick={() => setShareHintOpen(v => !v)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-primary active:bg-black/[0.04]">
                  <Info size={18} strokeWidth={1.8} aria-hidden />
                </button>
              }
            />
            {shareHintOpen && <p className="rounded-xl bg-gray-100 px-3 py-2 text-[12.5px] leading-5 text-[#767c86]">توجه داشته باشید که «۷۰٪ از مبلغ هر ویزیت» به درمانگر تعلق می‌گیرد.</p>}
          </>
        )}

        {!isOnlineCenter && isClinicCenter && selectedToman > 0 && <InfoRow label="سهم درمانگر:" value={formatToman(selectedToman)} />}

        {showRulesCheckbox && (
          <div className="mt-3 flex min-h-[44px] items-center gap-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={rulesAccepted}
              aria-label="پذیرش قوانین و مقررات"
              onClick={() => setRulesAccepted(v => !v)}
              className="flex h-11 w-6 shrink-0 items-center justify-center"
            >
              <span
                className={classNames(
                  'flex h-[22px] w-[22px] items-center justify-center rounded-full border-[1.5px] transition-colors duration-150',
                  rulesAccepted ? 'border-primary bg-primary text-white' : 'border-[#c4c4c4] bg-white',
                )}
                aria-hidden
              >
                {rulesAccepted && <Check size={13} strokeWidth={3} />}
              </span>
            </button>
            <span className="text-[13px] leading-6 text-[#222]">
              <a href="https://providers.paziresh24.com/rules" target="_blank" rel="noopener noreferrer" className="text-primary">
                قوانین و مقررات
              </a>{' '}
              را مطالعه کرده‌ام و می‌پذیرم.
            </span>
          </div>
        )}
      </SheetBody>
    </DsDrawer>
  );
};
