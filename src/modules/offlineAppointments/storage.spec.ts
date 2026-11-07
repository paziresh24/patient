import {
  clearOfflineAppointments,
  OFFLINE_APPOINTMENTS_KEY,
  readOfflineAppointments,
  saveOfflineAppointments,
  toOfflineAppointment,
} from './storage';

describe('offline appointments storage', () => {
  beforeEach(() => localStorage.clear());

  it('maps a visits API book to a slim record', () => {
    const record = toOfflineAppointment(
      {
        book_id: 12,
        ref_id: 98765,
        from: 1790000000,
        book_time_string: '۱۴ آبان ۱۴۰۵ ساعت ۱۰:۳۰',
        book_status: 'not_visited',
        delete: 0,
        payment_status: 'paid',
        doctor_info: { name: 'علی', family: 'رضایی' },
        center: { id: '1', name: 'مطب', address: 'تهران', map: { lat: '35.7', lon: '51.4' } },
        patient_info: { name: 'سارا', family: 'احمدی', national_code: '0012345678', cell: '09120000000' },
      },
      'متخصص قلب',
    );
    expect(record).toMatchObject({
      id: '12',
      trackingCode: '98765',
      timestamp: 1790000000,
      deleted: false,
      doctorName: 'علی رضایی',
      expertise: 'متخصص قلب',
      lat: '35.7',
      lng: '51.4',
      patientName: 'سارا احمدی',
      isOnline: false,
    });
  });

  it('keeps the doctor photo next to the appointment', () => {
    const record = toOfflineAppointment({ book_id: 1 }, '', { userId: '77', avatar: 'data:image/jpeg;base64,AAA' });
    expect(record.doctorUserId).toBe('77');
    expect(record.avatar).toBe('data:image/jpeg;base64,AAA');
  });

  it('does not store the national code or phone number', () => {
    const record = toOfflineAppointment({ patient_info: { national_code: '0012345678', cell: '09120000000' } }, '');
    expect(JSON.stringify(record)).not.toContain('0012345678');
    expect(JSON.stringify(record)).not.toContain('09120000000');
  });

  it('saves, reads and clears the snapshot', () => {
    saveOfflineAppointments({ userId: '1', savedAt: 1, appointments: [] });
    expect(readOfflineAppointments()?.userId).toBe('1');
    clearOfflineAppointments();
    expect(localStorage.getItem(OFFLINE_APPOINTMENTS_KEY)).toBeNull();
  });
});
