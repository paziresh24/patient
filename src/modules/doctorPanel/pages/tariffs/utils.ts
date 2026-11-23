import { NATIVE_SUPPORT_PATH } from '@/modules/hami/supportLink';
import type { DrService, PaymentSettings } from '../../apis/tariffs';

export const ONLINE_VISIT_CENTER_ID = '5532';
export const SUPPORT_URL = NATIVE_SUPPORT_PATH;
export const MAX_SERVICE_NAME_LENGTH = 120;

const VISIT_PRICE_RIAL = [3_577_000, 4_987_000, 5_952_000, 6_813_000, 2_924_000, 2_315_000, 7_645_000, 9_500_000, 8_951_000, 10_806_000];

export const VISIT_PRICE_OPTIONS_TOMAN = Array.from(new Set(VISIT_PRICE_RIAL.map(r => Math.round(r / 10)))).sort((a, b) => a - b);

/** گزینه‌های تعرفه مطب: رایگان + همان presetهای ویرایش مبلغ */
export const CLINIC_TARIFF_OPTIONS_TOMAN: number[] = [0, ...VISIT_PRICE_OPTIONS_TOMAN];

export type PriceSelectValue = number | 'custom' | 'avg';

export type TariffCenter = {
  id: string | number;
  name: string;
  address: string;
  type_id?: number;
  user_center_id?: string | number;
  service_type_id?: number;
};

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const toEnglishDigits = (value: string) =>
  String(value)
    .replace(/[۰-۹]/g, d => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));

export const toFaDigits = (value: string | number) => toEnglishDigits(String(value)).replace(/\d/g, d => PERSIAN_DIGITS[Number(d)]);

export const formatToman = (amount: number): string => {
  if (amount === 0) return 'رایگان';
  return `${toFaDigits(amount.toLocaleString('en-US'))} تومان`;
};

export const parseTomanInput = (raw: string): number => {
  const normalized = toEnglishDigits(raw).replace(/[^\d]/g, '');
  return normalized ? parseInt(normalized, 10) : 0;
};

export const rialToToman = (rial: number | string | undefined): number => {
  const n = Number(rial);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n / 10);
};

export const resolveServiceTypeId = (center: TariffCenter): number => {
  if (String(center.id) !== ONLINE_VISIT_CENTER_ID) return 1;
  const sid = Number(center.service_type_id);
  return Number.isFinite(sid) && sid > 0 ? sid : 8;
};

export const getUserCenterId = (center: TariffCenter): string | number => center.user_center_id ?? center.id;

export const isLegacyOnlineVisit = (center: TariffCenter, services: DrService[]): boolean => {
  if (String(center.id) !== ONLINE_VISIT_CENTER_ID) return false;
  if (resolveServiceTypeId(center) !== 8) return true;
  if (services.length > 0) {
    const firstType = services[0].service_type_id;
    if (firstType != null && Number(firstType) !== 8) return true;
  }
  return false;
};

export const isInPersonClinic = (center: TariffCenter): boolean => String(center.id) !== ONLINE_VISIT_CENTER_ID;

export const isPaymentActive = (active: string | number | undefined): boolean => active !== '0' && active !== 0;

export const resolveInitialPriceSelect = (
  depositToman: number,
  avgToman?: number | null,
  allowFree = false,
): { select: PriceSelectValue | ''; customInput: string } => {
  if (depositToman <= 0) {
    return allowFree ? { select: 0, customInput: '' } : { select: '', customInput: '' };
  }
  if (VISIT_PRICE_OPTIONS_TOMAN.includes(depositToman) || CLINIC_TARIFF_OPTIONS_TOMAN.includes(depositToman)) {
    return { select: depositToman, customInput: '' };
  }
  if (avgToman && depositToman === avgToman) return { select: 'avg', customInput: '' };
  return { select: 'custom', customInput: String(depositToman) };
};

/** مبلغ خدمت برای edit-cost / payments/settings — واحد ریال (`free_price`). */
export const resolvePreviousDepositRial = (initialFreePrice: number | undefined, paymentSettings: PaymentSettings | null): number => {
  if (initialFreePrice != null && Number(initialFreePrice) > 0) return Number(initialFreePrice);
  const settingsRial = Number(paymentSettings?.deposit_amount);
  return Number.isFinite(settingsRial) && settingsRial > 0 ? Math.round(settingsRial) : 0;
};

export const sanitizeServiceNameInput = (raw: string): string =>
  // eslint-disable-next-line no-control-regex
  raw.replace(/[\u0000-\u001F\u007F]/g, '').slice(0, MAX_SERVICE_NAME_LENGTH);

/** Centers of the drprofile response limited to what the tariffs page lists (online visit + type 1 clinics). */
export const normalizeTariffCenters = (centersData: any): TariffCenter[] => {
  const rawList = Array.isArray(centersData) ? centersData : centersData?.data || centersData?.centers || [];
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((c: any) => {
      const tid = c.type_id ?? c.typeId;
      const id = String(c.id);
      return (id === ONLINE_VISIT_CENTER_ID && tid === 3) || tid === 1;
    })
    .map((c: any) => ({
      ...c,
      name: c.name ?? c.title ?? '',
      address: c.address ?? '',
      type_id: c.type_id ?? c.typeId,
      service_type_id: c.service_type_id ?? c.serviceTypeId,
    }));
};

export const readCenterIdFromLocationSearch = (): string | null => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const value = (params.get('center_id') ?? params.get('centerId'))?.trim();
  return value || null;
};
