import { isTabRoot, routeDirection, markNavigationPreviewShown, ROUTE_FADE_MAX_WAIT_MS, shouldRouteFade, startRouteFade } from './routeFade';

describe('shouldRouteFade', () => {
  it('another page fades', () => {
    expect(shouldRouteFade('/s/tehran/cardiovascular/', '/dr/%D8%AF%DA%A9%D8%AA%D8%B1-%D8%A7/')).toBe(true);
    expect(shouldRouteFade('/dr/x/', '/s/tehran/')).toBe(true);
    expect(shouldRouteFade('/', '/s/')).toBe(true);
    expect(shouldRouteFade('/dr/x/', '/booking/x/?centerId=1')).toBe(true);
    expect(shouldRouteFade('/s/tehran/', '/s/tehran/cardiovascular/')).toBe(true); // another specialty page
  });
  it('the same page (query, hash, trailing slash, encoding) does not', () => {
    expect(shouldRouteFade('/s/tehran/', '/s/tehran/?freeturn=1')).toBe(false);
    expect(shouldRouteFade('/dr/x/', '/dr/x#reviews')).toBe(false);
    expect(shouldRouteFade('/dr/%D8%A7/', '/dr/ا')).toBe(false);
  });
});

describe('startRouteFade', () => {
  type H = (...a: any[]) => void;
  let handlers: Record<string, H[]>;
  const router = {
    events: {
      on: (e: string, h: H) => (handlers[e] = [...(handlers[e] ?? []), h]),
      off: (e: string, h: H) => (handlers[e] = (handlers[e] ?? []).filter(x => x !== h)),
    },
  };
  const emit = (e: string, ...a: any[]) => (handlers[e] ?? []).forEach(h => h(...a));
  const flush = () => Promise.resolve();
  /** One client navigation as Next emits it (the address changes after beforeHistoryChange). */
  const navigate = (to: string, props: { shallow?: boolean } = {}, beforeRender?: () => void) => {
    emit('routeChangeStart', to, props);
    beforeRender?.();
    emit('beforeHistoryChange', to, props);
    window.history.replaceState(null, '', to);
  };
  let startViewTransition: jest.Mock;
  let mobile = true;
  let reduced = false;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    handlers = {};
    mobile = true;
    reduced = false;
    startViewTransition = jest.fn();
    (document as any).startViewTransition = startViewTransition;
    window.matchMedia = ((q: string) => ({
      matches: q.includes('reduce') ? reduced : q.includes('min-width: 1024px') ? !mobile : false,
      media: q,
    })) as any;
    window.history.replaceState(null, '', '/s/tehran/');
  });
  afterEach(() => {
    jest.useRealTimers();
    delete (document as any).startViewTransition;
  });

  it('starts right before the new page renders, and the new screen is the one after routeChangeComplete', async () => {
    const stop = startRouteFade(router);
    emit('routeChangeStart', '/', {});
    expect(startViewTransition).not.toHaveBeenCalled(); // not while the new page's data loads
    emit('beforeHistoryChange', '/', {});
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    let settled = false;
    startViewTransition.mock.calls[0][0]().then(() => (settled = true));
    await flush();
    expect(settled).toBe(false);
    emit('routeChangeComplete', '/');
    await flush();
    expect(settled).toBe(true);
    stop();
  });

  it(`never holds the old screen longer than ${ROUTE_FADE_MAX_WAIT_MS}ms`, async () => {
    startRouteFade(router);
    navigate('/dr/x/');
    let settled = false;
    startViewTransition.mock.calls[0][0]().then(() => (settled = true));
    jest.advanceTimersByTime(ROUTE_FADE_MAX_WAIT_MS);
    await flush();
    expect(settled).toBe(true);
  });

  it('Back: decided from the page on screen, though the address already shows the destination', () => {
    window.history.replaceState(null, '', '/dr/x/');
    startRouteFade(router);
    window.history.replaceState(null, '', '/s/tehran/'); // popstate moved the address first
    window.dispatchEvent(new PopStateEvent('popstate'));
    navigate('/s/tehran/');
    expect(startViewTransition).toHaveBeenCalledTimes(1);
  });

  it('search → profile with the navigation preview: no View Transition (the preview fades in itself)', () => {
    startRouteFade(router);
    navigate('/dr/x/', {}, markNavigationPreviewShown);
    expect(startViewTransition).not.toHaveBeenCalled();
    emit('routeChangeComplete', '/dr/x/');
    navigate('/s/tehran/'); // and the next navigation fades again
    expect(startViewTransition).toHaveBeenCalledTimes(1);
  });

  it('no fade on desktop, with reduced motion, for shallow or same-page changes', () => {
    startRouteFade(router);
    mobile = false;
    navigate('/dr/x/');
    mobile = true;
    reduced = true;
    navigate('/dr/y/');
    reduced = false;
    navigate('/dr/z/', { shallow: true });
    emit('routeChangeComplete', '/dr/z/');
    navigate('/dr/z/?tab=reviews');
    expect(startViewTransition).not.toHaveBeenCalled();
  });

  it('no fade for Back on iOS (Safari animates its own swipe-back); forward on iOS still fades', () => {
    const ua = jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
    window.history.replaceState(null, '', '/dr/x/');
    startRouteFade(router);
    window.dispatchEvent(new PopStateEvent('popstate'));
    navigate('/s/tehran/');
    expect(startViewTransition).not.toHaveBeenCalled();
    emit('routeChangeComplete', '/s/tehran/');
    navigate('/dr/y/');
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    ua.mockRestore();
  });

  it('browsers without View Transitions: nothing happens', () => {
    delete (document as any).startViewTransition;
    startRouteFade(router);
    expect(() => navigate('/dr/x/')).not.toThrow();
  });
});

describe('routeDirection', () => {
  it('crossfades between bottom-nav tabs', () => {
    expect(routeDirection('/apphome', '/s/tehran', false)).toBe('tab');
    expect(routeDirection('/s', '/_/chats/', true)).toBe('tab');
  });
  it('pushes on drill-in and pops on Back', () => {
    expect(routeDirection('/apphome', '/s/tehran/cardiovascular/', false)).toBe('forward');
    expect(routeDirection('/s/tehran/cardiovascular', '/dr/x/', false)).toBe('forward');
    expect(routeDirection('/dr/x', '/s/tehran/cardiovascular/', true)).toBe('back');
    expect(isTabRoot('/s/tehran/cardiovascular')).toBe(false);
  });
});
