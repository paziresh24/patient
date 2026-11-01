export const ONLINE_VISIT_CENTER_ID = '5532';
/** خدمت ویزیت آنلاین در user-center-services */
export const ONLINE_VISIT_SERVICE_TYPE_ID = 8;
export const GODARZ_USER_ID = '18459299';

export type PaymentStatus =
  | 'paid'
  | 'not_paid'
  | 'refunded'
  | 'refund_request'
  | 'not-need-to-pay'
  | 'pay_at_clinic'
  | string;

export interface BookListCenterMeta {
  platforms?: unknown[];
  [key: string]: unknown;
}

export interface BookListCenter {
  id: string;
  user_center_id?: string | number;
  external_id?: string | number;
  name: string;
  center_type?: number;
  type_id?: number;
  status?: number | string;
  is_active_booking?: boolean;
  has_bookable_services?: boolean;
  meta_data?: BookListCenterMeta;
  address?: string;
}

export interface HamdastWidget {
  placement: string | string[];
  [key: string]: unknown;
}

export interface BookPlatformSettings {
  can_delete?: boolean;
  can_set_status?: boolean;
  can_see_patientHistory?: boolean;
  can_record_prescription?: boolean;
  can_secure_call?: boolean;
  [key: string]: unknown;
}

export interface BookPlatform {
  name?: string;
  p_name?: string;
  icon?: string;
  settings?: BookPlatformSettings;
  [key: string]: unknown;
}

export interface AppointmentBook {
  id: string | number;
  from?: number;
  to?: number;
  created_at?: number;
  display_name?: string;
  national_code?: string;
  cell?: string;
  type?: 'online' | 'in_person' | string;
  platform?: string | BookPlatform;
  cost?: number;
  user_payment?: number;
  payment_status?: PaymentStatus;
  center_id?: string;
  user_center_id?: string | number;
  external_id?: string | number;
  description?: string;
  book_status?: string;
  [key: string]: unknown;
}

export interface OtherAccountsResponse {
  status?: string;
  data?: {
    count?: number;
    cells?: string[];
    cell?: string;
    cost?: number | string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface UserCenterService {
  can_booking?: number;
  service_type_id?: number | string;
  [key: string]: unknown;
}

export interface VisitChannel {
  type?: string;
  channel?: string;
  id?: string;
  name?: string;
  [key: string]: unknown;
}

export interface FreeTurn {
  from: number;
  to: number;
  center_id?: string | number;
  user_center_id?: string | number;
  [key: string]: unknown;
}

export interface Holiday {
  date: string | number;
  title?: string;
  [key: string]: unknown;
}

export interface ExternalPrescriptionLink {
  title: string;
  link: string;
  app?: string;
}

export type SelectedCenterValue = 'all' | string | number;
