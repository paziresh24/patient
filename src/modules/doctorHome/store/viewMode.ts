import { create } from 'zustand';

export type DoctorViewMode = 'doctor' | 'patient';

export const DOCTOR_VIEW_MODE_STORAGE_KEY = 'doctor-home-view-mode';

// These readers run during render of the app layout on every page (useDoctorHomeRedirect,
// useDoctorHomeRedirectLoading). A browser with storage blocked (private mode / "block site data" / webview)
// throws SecurityError on `sessionStorage` itself: until 2026-11-28 that was an error page for the whole site
// for those visitors (Sentry 1017/1027/1022, about 1,000 page loads a day). Storage only carries the switch
// across visits; without it the mode lives in this store for the visit. Same guard as doctorDeviceCache.
const readStored = (): string | null => {
  try {
    return typeof window === 'undefined' ? null : sessionStorage.getItem(DOCTOR_VIEW_MODE_STORAGE_KEY);
  } catch {
    // storage blocked: nothing stored, as far as this visit is concerned
    return null;
  }
};

const readStoredMode = (): DoctorViewMode => (readStored() === 'patient' ? 'patient' : 'doctor');

export const isPatientViewModeStored = (): boolean => readStored() === 'patient';

interface DoctorViewModeStore {
  mode: DoctorViewMode;
  setMode: (mode: DoctorViewMode) => void;
  hydrate: () => void;
}

export const useDoctorViewModeStore = create<DoctorViewModeStore>(set => ({
  mode: 'doctor',
  setMode: mode => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(DOCTOR_VIEW_MODE_STORAGE_KEY, mode);
      } catch {
        // storage blocked: the mode still holds in the store for this visit
      }
    }
    set({ mode });
  },
  hydrate: () => set({ mode: readStoredMode() }),
}));

export { hasDoctorIdentity, isDoctorUser } from '@/common/utils/doctorIdentity';
