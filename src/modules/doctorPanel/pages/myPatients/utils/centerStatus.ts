import { NATIVE_SUPPORT_PATH } from '@/modules/hami/supportLink';
import { nativePanelHref } from '../../../constants';
import fa from '../messages.fa.json';
import { t } from '../messages';
import { ONLINE_VISIT_CENTER_ID } from '../types';
import type { BookListCenter } from '../types';
import { resolveCenterKey } from './deepLink';

/** Port of nelson's features/doctor-centers-booking-status (config + utils + dropdown items). */

export const SUPPORT_URL = NATIVE_SUPPORT_PATH;
export const DOCTOR_REGISTER_URL = 'https://dr-register.paziresh24.com/';
export const ONLINE_VISIT_ACTIVATION_REDIRECT_URL = 'https://providers.paziresh24.com/app/activation-page/consult/cost';

const PHYSICAL_CLINIC_TYPE_ID = 1;
const ONLINE_VISIT_TYPE_ID = 3;
const ACTIVE_CENTER_STATUS = 1;
const ACTIVE_SERVER_ID = 1;

export interface BookingStatus {
  has_any_service: boolean;
  has_active_service: boolean;
  has_workhour: boolean;
  disable_booking: boolean;
  active_booking: boolean;
  has_service_type_8?: boolean;
  is_service_type_8_active?: boolean;
}

export interface CenterWithBookingStatus extends BookListCenter {
  booking_status: BookingStatus;
  server_id?: number;
}

type CardVariant =
  | 'healthy'
  | 'clinic_no_service'
  | 'clinic_no_workhour'
  | 'clinic_support'
  | 'clinic_disabled'
  | 'online_missing_type8'
  | 'online_quick_activation'
  | 'online_no_workhour'
  | 'online_combo_workhour';

type CardActionKind = 'workhour_link' | 'support_link' | 'online_toggle' | 'combo_workhour_activation';
type CardAction = { kind: CardActionKind; href?: string; labelKey: string };
type ResolvedCard = { variant: CardVariant; messageKey: string | null; action: CardAction | null };

const typeIdOf = (center: { type_id?: number; center_type?: number }) => Number(center.type_id ?? center.center_type ?? 0);

export const isBookListOnlineVisitCenter = (center: { id: string | number }) => String(center.id) === ONLINE_VISIT_CENTER_ID;

export function resolveOnlineVisitTypeId(center: { id: string | number; type_id?: number; center_type?: number }): number {
  const typeId = typeIdOf(center);
  return String(center.id) === ONLINE_VISIT_CENTER_ID && typeId === 0 ? ONLINE_VISIT_TYPE_ID : typeId;
}

type StatusFields = { id: string | number; type_id?: number; center_type?: number; status?: number | string; server_id?: number };

export const isGlobalOnlineVisitCenter = (center: StatusFields): boolean =>
  String(center.id) === ONLINE_VISIT_CENTER_ID &&
  typeIdOf(center) === ONLINE_VISIT_TYPE_ID &&
  Number(center.status ?? 0) === ACTIVE_CENTER_STATUS &&
  Number(center.server_id ?? ACTIVE_SERVER_ID) === ACTIVE_SERVER_ID;

export const isGlobalPhysicalClinicCenter = (center: Omit<StatusFields, 'id'>): boolean =>
  typeIdOf(center) === PHYSICAL_CLINIC_TYPE_ID &&
  Number(center.status ?? 0) === ACTIVE_CENTER_STATUS &&
  Number(center.server_id ?? ACTIVE_SERVER_ID) === ACTIVE_SERVER_ID;

/** workhour / services of a center live in the native panel pages now (nelson: providers `/workhour?center_id=`) */
export const buildWorkhourDeepLink = (centerId: string | number) => nativePanelHref('workhours', { center_id: String(centerId) });
export const buildServicesDeepLink = (centerId: string | number) => nativePanelHref('service', { center_id: String(centerId) });

function resolvePhysicalCenter(center: CenterWithBookingStatus, status: BookingStatus): ResolvedCard {
  if (status.active_booking) return { variant: 'healthy', messageKey: null, action: null };
  if (!status.has_any_service) {
    return {
      variant: 'clinic_no_service',
      messageKey: 'clinicNoService',
      action: { kind: 'workhour_link', href: buildServicesDeepLink(center.id), labelKey: 'clinicNoServiceCta' },
    };
  }
  if (status.has_active_service && !status.has_workhour) {
    return {
      variant: 'clinic_no_workhour',
      messageKey: 'clinicNoWorkhour',
      action: { kind: 'workhour_link', href: buildWorkhourDeepLink(center.id), labelKey: 'clinicWorkhourCta' },
    };
  }
  if (status.has_any_service && !status.has_active_service) {
    return { variant: 'clinic_support', messageKey: 'clinicSupport', action: { kind: 'support_link', href: SUPPORT_URL, labelKey: 'supportCta' } };
  }
  if (status.disable_booking) {
    return { variant: 'clinic_disabled', messageKey: 'clinicDisabled', action: { kind: 'support_link', href: SUPPORT_URL, labelKey: 'supportCta' } };
  }
  return { variant: 'healthy', messageKey: null, action: null };
}

function resolveOnlineCenter(center: CenterWithBookingStatus, status: BookingStatus): ResolvedCard {
  if (status.has_service_type_8 === false) {
    return {
      variant: 'online_missing_type8',
      messageKey: 'onlineMissingType8',
      action: { kind: 'support_link', href: SUPPORT_URL, labelKey: 'supportCta' },
    };
  }
  if (status.active_booking) return { variant: 'healthy', messageKey: null, action: null };
  if (status.has_service_type_8 === true && status.is_service_type_8_active === false && status.has_workhour) {
    return {
      variant: 'online_quick_activation',
      messageKey: 'onlineInactive',
      action: { kind: 'online_toggle', labelKey: 'onlineQuickActivationCta' },
    };
  }
  if (status.is_service_type_8_active === true && !status.has_workhour) {
    return {
      variant: 'online_no_workhour',
      messageKey: 'onlineNoWorkhour',
      action: { kind: 'workhour_link', href: buildWorkhourDeepLink(center.id), labelKey: 'onlineWorkhourCta' },
    };
  }
  if (status.is_service_type_8_active === false && !status.has_workhour) {
    return {
      variant: 'online_combo_workhour',
      messageKey: 'onlineNoWorkhour',
      action: { kind: 'combo_workhour_activation', href: buildWorkhourDeepLink(center.id), labelKey: 'onlineWorkhourCta' },
    };
  }
  return { variant: 'healthy', messageKey: null, action: null };
}

function resolveDoctorCenterCard(center: CenterWithBookingStatus): ResolvedCard {
  const status = center.booking_status;
  if (isBookListOnlineVisitCenter(center)) return resolveOnlineCenter(center, status);
  if (typeIdOf(center) === PHYSICAL_CLINIC_TYPE_ID) return resolvePhysicalCenter(center, status);
  return { variant: 'healthy', messageKey: null, action: null };
}

// ---- center picker rows -------------------------------------------------------------------------

export type CenterRowAction = {
  label: string;
  tone: 'primary' | 'secondary';
  /** workhour / services / support / register links */
  href?: string;
  /** native app route (same tab) vs external */
  sameTab?: boolean;
  /** quick online activation (guard aware) — false = stay on the page */
  kind?: 'online_toggle' | 'combo';
};

export type CenterRowItem = {
  id: string;
  kind: 'all' | 'center' | 'virtual';
  label: string;
  hint?: string;
  selectable: boolean;
  selectValue?: string | number;
  isSelected?: boolean;
  isOnline?: boolean;
  action?: CenterRowAction;
};

const messageHint = (key: string): string => (fa.centerStatus.messages as Record<string, string>)[key] ?? '';

function actionLabel(action: CardAction): string {
  switch (action.labelKey) {
    case 'clinicNoServiceCta':
      return t('center', 'actionDefineServices');
    case 'clinicWorkhourCta':
    case 'onlineWorkhourCta':
      return t('center', 'actionWorkhour');
    case 'supportCta':
      return t('center', 'actionSupport');
    case 'onlineQuickActivationCta':
      return t('center', 'actionActivate');
    default:
      return (fa.centerStatus.actions as Record<string, string>)[action.labelKey] ?? '';
  }
}

function mapCardAction(action: CardAction): CenterRowAction {
  const label = actionLabel(action);
  if (action.kind === 'online_toggle') return { label, tone: 'primary', kind: 'online_toggle' };
  if (action.kind === 'combo_workhour_activation') return { label, tone: 'secondary', kind: 'combo', href: action.href, sameTab: true };
  return { label, tone: 'secondary', href: action.href, sameTab: action.kind === 'workhour_link' };
}

export const centerLabel = (center: BookListCenter): string =>
  String(center.id) === ONLINE_VISIT_CENTER_ID ? t('common', 'onlineVisit') : center.name;

export function buildCenterRows(params: {
  centers: BookListCenter[];
  centersWithStatus?: CenterWithBookingStatus[];
  selectedCenter: string | number | 'all';
}): CenterRowItem[] {
  const { centers, centersWithStatus, selectedCenter } = params;
  const statusById = new Map<string, CenterWithBookingStatus>();
  for (const center of centersWithStatus ?? []) {
    statusById.set(String(center.id), center);
    const uc = center.user_center_id ?? center.external_id;
    if (uc != null && String(uc) !== '') statusById.set(String(uc), center);
  }

  const items: CenterRowItem[] = [];
  const hasAnyCenter = centers.length > 0;
  const hasGlobalOnline = centers.some(isGlobalOnlineVisitCenter);
  const hasGlobalPhysical = centers.some(isGlobalPhysicalClinicCenter);

  if (centers.length > 1) {
    items.push({
      id: 'all',
      kind: 'all',
      label: t('center', 'allAppointments'),
      selectable: true,
      selectValue: 'all',
      isSelected: selectedCenter === 'all',
    });
  }

  const seen = new Set<string>();
  for (const center of centers) {
    const centerId = String(center.id);
    if (seen.has(centerId)) continue;
    seen.add(centerId);

    const value = resolveCenterKey(center);
    const uc = center.user_center_id ?? center.external_id;
    const withStatus = statusById.get(centerId) ?? (uc != null ? statusById.get(String(uc)) : undefined);
    const resolved = withStatus?.booking_status ? resolveDoctorCenterCard(withStatus) : null;

    const item: CenterRowItem = {
      id: centerId,
      kind: 'center',
      label: centerLabel(center),
      selectable: true,
      selectValue: value,
      isSelected: String(selectedCenter) === String(value),
      isOnline: centerId === ONLINE_VISIT_CENTER_ID,
    };
    if (resolved?.action && resolved.variant !== 'healthy') {
      if (resolved.messageKey) item.hint = messageHint(resolved.messageKey);
      item.action = mapCardAction(resolved.action);
    }
    items.push(item);
  }

  if (hasAnyCenter && !hasGlobalOnline) {
    items.push({
      id: 'virtual-online-visit',
      kind: 'virtual',
      label: t('common', 'onlineVisit'),
      hint: t('center', 'virtualOnlineHint'),
      selectable: false,
      isOnline: true,
      action: { label: t('center', 'actionActivateOnline'), tone: 'primary', href: ONLINE_VISIT_ACTIVATION_REDIRECT_URL },
    });
  }
  if (hasAnyCenter && !hasGlobalPhysical) {
    items.push({
      id: 'virtual-office-booking',
      kind: 'virtual',
      label: t('center', 'activateOfficeInline'),
      hint: t('center', 'virtualOfficeHint'),
      selectable: false,
      action: { label: t('center', 'actionActivateOffice'), tone: 'primary', href: DOCTOR_REGISTER_URL },
    });
  }
  return items;
}

export const filterCenterRows = (items: CenterRowItem[], query: string): CenterRowItem[] => {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter(item => item.label.toLowerCase().includes(q) || (item.hint?.toLowerCase().includes(q) ?? false));
};
