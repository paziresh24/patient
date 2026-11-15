import { reconcileOfflineDataOwner } from './cacheOwner';
import { OFFLINE_APPOINTMENTS_KEY, saveOfflineAppointments } from '@/modules/offlineAppointments/storage';

describe('reconcileOfflineDataOwner', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the data for the same user and records the owner', () => {
    saveOfflineAppointments({ userId: '1', savedAt: 1, appointments: [] });
    expect(reconcileOfflineDataOwner('1')).toBe(false);
    expect(reconcileOfflineDataOwner('1')).toBe(false);
    expect(localStorage.getItem(OFFLINE_APPOINTMENTS_KEY)).not.toBeNull();
  });

  it('drops everything when another user signs in', () => {
    reconcileOfflineDataOwner('1');
    saveOfflineAppointments({ userId: '1', savedAt: 1, appointments: [] });
    expect(reconcileOfflineDataOwner('2')).toBe(true);
    expect(localStorage.getItem(OFFLINE_APPOINTMENTS_KEY)).toBeNull();
  });

  it('ignores an unknown user', () => {
    expect(reconcileOfflineDataOwner(undefined)).toBe(false);
    expect(reconcileOfflineDataOwner('')).toBe(false);
  });
});
