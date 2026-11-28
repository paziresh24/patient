/**
 * viewMode.ts is read during render of the app layout on every page (useDoctorHomeRedirect and
 * useDoctorHomeRedirectLoading). A browser with storage denied ("block site data", private mode, some
 * webviews) throws on `window.sessionStorage` itself, and until 2026-11-28 that throw was an error page for
 * the whole site for those visitors (Sentry 1017/1027/1022: about 1,000 page loads a day). These cases pin
 * that the switch degrades to "in memory for this visit" instead.
 */
import { DOCTOR_VIEW_MODE_STORAGE_KEY, isPatientViewModeStored, useDoctorViewModeStore } from './viewMode';

const originalSessionStorage = Object.getOwnPropertyDescriptor(window, 'sessionStorage');

const denySessionStorage = () => {
  Object.defineProperty(window, 'sessionStorage', {
    configurable: true,
    get: () => {
      throw new DOMException('Access is denied for this document', 'SecurityError');
    },
  });
};

describe('doctor view mode with sessionStorage available', () => {
  const store = useDoctorViewModeStore;

  beforeEach(() => {
    window.sessionStorage.clear();
    store.getState().setMode('doctor');
  });

  it('reads the stored patient switch', () => {
    window.sessionStorage.setItem(DOCTOR_VIEW_MODE_STORAGE_KEY, 'patient');

    expect(isPatientViewModeStored()).toBe(true);
    store.getState().hydrate();
    expect(store.getState().mode).toBe('patient');
  });

  it('treats anything else as doctor and persists a switch', () => {
    window.sessionStorage.setItem(DOCTOR_VIEW_MODE_STORAGE_KEY, 'something-else');

    expect(isPatientViewModeStored()).toBe(false);
    store.getState().setMode('patient');
    expect(window.sessionStorage.getItem(DOCTOR_VIEW_MODE_STORAGE_KEY)).toBe('patient');
  });
});

describe('doctor view mode when the browser denies sessionStorage', () => {
  const store = useDoctorViewModeStore;

  beforeAll(() => {
    denySessionStorage();
  });

  afterAll(() => {
    Object.defineProperty(window, 'sessionStorage', originalSessionStorage as PropertyDescriptor);
  });

  it('reads as doctor during render instead of throwing', () => {
    expect(isPatientViewModeStored()).toBe(false);
    expect(() => store.getState().hydrate()).not.toThrow();
    expect(store.getState().mode).toBe('doctor');
  });

  it('keeps a switch for the visit when the write is denied', () => {
    expect(() => store.getState().setMode('patient')).not.toThrow();
    expect(store.getState().mode).toBe('patient');
  });
});
