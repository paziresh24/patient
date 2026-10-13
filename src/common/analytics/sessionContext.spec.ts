export {};

type H = (...a: any[]) => void;

const setReferrer = (value: string) => Object.defineProperty(document, 'referrer', { value, configurable: true });

/** Fresh module state = a new document (hard navigation / reload); sessionStorage is the tab's. */
const loadModule = () => {
  let mod!: typeof import('./sessionContext');
  jest.isolateModules(() => {
    mod = require('./sessionContext');
  });
  const handlers: Record<string, H[]> = {};
  const events = { on: (e: string, h: H) => (handlers[e] = [...(handlers[e] ?? []), h]) };
  const emit = (e: string, ...a: any[]) => (handlers[e] ?? []).forEach(h => h(...a));
  mod.trackNavigation(events);
  /** One client navigation as Next emits it. */
  const navigate = (to: string) => {
    emit('routeChangeStart', to, { shallow: false });
    window.history.pushState(null, '', to);
    emit('routeChangeComplete', to, { shallow: false });
  };
  return { mod, emit, navigate };
};

beforeEach(() => {
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/s/tehran/');
  setReferrer('https://www.google.com/');
});
afterEach(() => jest.restoreAllMocks());

describe('getNavigationContext', () => {
  it('first page of a visit: hard, no prev_path, entry = this page and its referrer', () => {
    const { mod } = loadModule();
    expect(mod.getNavigationContext()).toMatchObject({
      nav_type: 'hard',
      prev_path: '',
      entry_referrer: 'https://www.google.com/',
      landing_path: '/s/tehran/',
    });
    expect(JSON.parse(window.sessionStorage.getItem(mod.SESSION_ENTRY_KEY)!)).toMatchObject({
      landing_path: '/s/tehran/',
    });
  });

  it('Google → list → doctor: the doctor page is client, from the list, while the entry stays Google + list', () => {
    const { mod, navigate } = loadModule();
    mod.getNavigationContext(); // the list's search_view
    navigate('/dr/x/?utm=1#reviews');
    expect(mod.getNavigationContext()).toMatchObject({
      nav_type: 'client',
      prev_path: '/s/tehran/',
      entry_referrer: 'https://www.google.com/',
      landing_path: '/s/tehran/',
    });
  });

  it('doctor → booking → Back: prev_path follows each client navigation', () => {
    const { mod, navigate } = loadModule();
    navigate('/dr/x/');
    navigate('/booking/x/');
    expect(mod.getNavigationContext()).toMatchObject({ nav_type: 'client', prev_path: '/dr/x/' });
    navigate('/dr/x/');
    expect(mod.getNavigationContext()).toMatchObject({ nav_type: 'client', prev_path: '/booking/x/' });
  });

  it('is already client while the new page renders (before routeChangeComplete)', () => {
    const { mod, emit } = loadModule();
    emit('routeChangeStart', '/dr/x/', {});
    expect(mod.getNavigationContext()).toMatchObject({ nav_type: 'client', prev_path: '/s/tehran/' });
  });

  it('a cancelled or failed navigation is undone', () => {
    const { mod, emit } = loadModule();
    emit('routeChangeStart', '/dr/x/', {});
    emit('routeChangeError', new Error('cancelled'), '/dr/x/', {});
    expect(mod.getNavigationContext()).toMatchObject({ nav_type: 'hard', prev_path: '' });
  });

  it('entry is captured once per tab: a later hard navigation in the same tab keeps it', () => {
    loadModule().mod.getNavigationContext();
    window.history.replaceState(null, '', '/dr/y/');
    setReferrer('https://www.paziresh24.com/s/tehran/');
    const { mod } = loadModule();
    expect(mod.getNavigationContext()).toMatchObject({
      nav_type: 'hard',
      entry_referrer: 'https://www.google.com/',
      landing_path: '/s/tehran/',
    });
  });

  it('a new tab (empty sessionStorage) is a new entry', () => {
    loadModule().mod.getNavigationContext();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/dr/y/');
    setReferrer('');
    expect(loadModule().mod.getNavigationContext()).toMatchObject({ entry_referrer: '', landing_path: '/dr/y/' });
  });

  it('works without sessionStorage (blocked storage)', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const { mod, navigate } = loadModule();
    mod.getNavigationContext();
    navigate('/dr/x/');
    expect(mod.getNavigationContext()).toMatchObject({
      nav_type: 'client',
      entry_referrer: 'https://www.google.com/',
      landing_path: '/s/tehran/',
    });
  });

  it('load_type comes from PerformanceNavigationTiming', () => {
    const original = performance.getEntriesByType;
    (performance as any).getEntriesByType = () => [{ type: 'reload' }];
    try {
      expect(loadModule().mod.getNavigationContext()).toMatchObject({ load_type: 'reload' });
    } finally {
      (performance as any).getEntriesByType = original;
    }
  });
});

describe('Splunk events carry the context', () => {
  const sentEvent = async (index: 'doctor-profile' | 'search' | 'booking') => {
    window.matchMedia = (() => ({ matches: false })) as any;
    const fetchMock = jest.fn().mockResolvedValue({ text: () => Promise.resolve('') });
    (global as any).fetch = fetchMock;
    let splunk!: typeof import('@/common/services/splunk');
    jest.isolateModules(() => {
      splunk = require('@/common/services/splunk');
    });
    await splunk.splunkInstance(index).sendEvent({ group: 'g', type: 't', event: { data: { referrer: document.referrer } } });
    return JSON.parse(fetchMock.mock.calls[0][1].body).event;
  };

  it.each(['doctor-profile', 'search', 'booking'] as const)('%s', async index => {
    const event = await sentEvent(index);
    expect(event).toMatchObject({
      event_group: 'g',
      nav_type: 'hard',
      prev_path: '',
      entry_referrer: 'https://www.google.com/',
      landing_path: '/s/tehran/',
      data: { referrer: 'https://www.google.com/' },
    });
    expect(event.entry_at).toEqual(expect.any(String));
  });
});
