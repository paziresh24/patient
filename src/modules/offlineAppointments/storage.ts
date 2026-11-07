/**
 * Offline copy of the patient's appointments, read by the static page public/app-offline.html.
 * Keep OFFLINE_APPOINTMENTS_KEY and the record shape in sync with that file.
 */
export const OFFLINE_APPOINTMENTS_KEY = 'p24-offline-appointments-v1';

export interface OfflineAppointment {
  id: string;
  trackingCode: string;
  /** Appointment time, unix seconds. */
  timestamp: number;
  /** Jalali date + time as the server formats it. */
  timeLabel: string;
  status: string;
  deleted: boolean;
  paymentStatus: string;
  doctorName: string;
  expertise: string;
  centerName: string;
  address: string;
  lat?: string;
  lng?: string;
  patientName: string;
  description: string;
  isOnline: boolean;
  /** Doctor's user id (key of the cached photo). */
  doctorUserId?: string;
  /** Doctor's photo as a data URL, so it shows with no internet. */
  avatar?: string;
}

export interface OfflineAppointmentsSnapshot {
  userId: string;
  /** Sync time, unix ms. */
  savedAt: number;
  appointments: OfflineAppointment[];
}

const text = (value: unknown) => (value == null ? '' : String(value).trim());

export const toOfflineAppointment = (book: any, expertise: string, photo?: { userId: string; avatar?: string }): OfflineAppointment => ({
  id: text(book?.book_id),
  trackingCode: text(book?.ref_id),
  timestamp: Number(book?.from) || 0,
  timeLabel: text(book?.book_time_string),
  status: text(book?.book_status),
  deleted: book?.delete === 1,
  paymentStatus: text(book?.payment_status),
  doctorName: `${text(book?.doctor_info?.name)} ${text(book?.doctor_info?.family)}`.trim(),
  expertise,
  centerName: text(book?.center?.name),
  address: text(book?.center?.address),
  lat: book?.center?.map?.lat != null ? text(book.center.map.lat) : undefined,
  lng: book?.center?.map?.lon != null ? text(book.center.map.lon) : undefined,
  patientName: `${text(book?.patient_info?.name)} ${text(book?.patient_info?.family)}`.trim(),
  description: text(book?.comment),
  isOnline: book?.center?.id === '5532',
  doctorUserId: photo?.userId,
  avatar: photo?.avatar,
});

export const saveOfflineAppointments = (snapshot: OfflineAppointmentsSnapshot) => {
  try {
    localStorage.setItem(OFFLINE_APPOINTMENTS_KEY, JSON.stringify(snapshot));
  } catch {
    // storage full or blocked — the offline page just shows what it had before
  }
};

export const readOfflineAppointments = (): OfflineAppointmentsSnapshot | null => {
  try {
    const raw = localStorage.getItem(OFFLINE_APPOINTMENTS_KEY);
    return raw ? (JSON.parse(raw) as OfflineAppointmentsSnapshot) : null;
  } catch {
    return null;
  }
};

/** Call on logout: the copy is personal data and must not outlive the session. */
export const clearOfflineAppointments = () => {
  try {
    localStorage.removeItem(OFFLINE_APPOINTMENTS_KEY);
  } catch {
    // ignore
  }
};
