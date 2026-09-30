import { markNavigationPreviewShown, ROUTE_FADE_MAX_WAIT_MS, routeFadeDirection, startRouteFade } from './routeFade';

describe('routeFadeDirection', () => {
  it('search → profile is forward, profile → search is back', () => {
    expect(routeFadeDirection('/s/tehran/cardiovascular/', '/dr/%D8%AF%DA%A9%D8%AA%D8%B1-%D8%A7/')).toBe('forward');
    expect(routeFadeDirection('/s/', '/dr/x/?centerTarget=1')).toBe('forward');
    expect(routeFadeDirection('/dr/x/', '/s/tehran/')).toBe('back');
  });
  it('anything else gets no fade', () => {
    expect(routeFadeDirection('/s/tehran/', '/s/tehran/cardiovascular/')).toBeNull(); // search → search
    expect(routeFadeDirection('/dr/x/', '/dr/y/')).toBeNull();
    expect(routeFadeDirection('/', '/s/')).toBeNull();
    expect(routeFadeDirection('/dr/x/', '/booking/x/')).toBeNull();
    expect(routeFadeDirection('/search-help', '/dr/x/')).toBeNull();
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

  it('Back to search: crossfades, and the new screen is the one after routeChangeComplete', async () => {
    window.history.replaceState(null, '', '/dr/x/');
    const stop = startRouteFade(router);
    emit('routeChangeStart', '/s/tehran/', { shallow: false });
    await flush();
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    const updated = startViewTransition.mock.calls[0][0]();
    let settled = false;
    updated.then(() => (settled = true));
    await flush();
    expect(settled).toBe(false); // old screen held until the new page committed
    emit('routeChangeComplete', '/s/tehran/');
    await flush();
    expect(settled).toBe(true);
    stop();
  });

  it(`never holds the old screen longer than ${ROUTE_FADE_MAX_WAIT_MS}ms`, async () => {
    window.history.replaceState(null, '', '/dr/x/');
    startRouteFade(router);
    emit('routeChangeStart', '/s/tehran/', {});
    await flush();
    let settled = false;
    startViewTransition.mock.calls[0][0]().then(() => (settled = true));
    jest.advanceTimersByTime(ROUTE_FADE_MAX_WAIT_MS);
    await flush();
    expect(settled).toBe(true);
  });

  it('search → profile with the navigation preview: no View Transition (the preview fades in itself)', async () => {
    startRouteFade(router);
    emit('routeChangeStart', '/dr/x/', {});
    markNavigationPreviewShown(); // the preview's own routeChangeStart listener
    await flush();
    expect(startViewTransition).not.toHaveBeenCalled();
    // a revisited profile (no preview) still crossfades
    emit('routeChangeStart', '/dr/y/', {});
    await flush();
    expect(startViewTransition).toHaveBeenCalledTimes(1);
  });

  it('no fade on desktop, with reduced motion, for shallow changes, or on other routes', async () => {
    startRouteFade(router);
    mobile = false;
    emit('routeChangeStart', '/dr/x/', {});
    mobile = true;
    reduced = true;
    emit('routeChangeStart', '/dr/x/', {});
    reduced = false;
    emit('routeChangeStart', '/dr/x/', { shallow: true });
    emit('routeChangeStart', '/booking/x/', {});
    await flush();
    expect(startViewTransition).not.toHaveBeenCalled();
  });

  it('Back: the address already shows the search page at routeChangeStart; the page on screen decides', async () => {
    window.history.replaceState(null, '', '/dr/x/');
    startRouteFade(router);
    window.history.replaceState(null, '', '/s/tehran/'); // popstate moved the address first
    window.dispatchEvent(new PopStateEvent('popstate'));
    emit('routeChangeStart', '/s/tehran/', {});
    await flush();
    expect(startViewTransition).toHaveBeenCalledTimes(1);
  });

  it('follows completed navigations: profile reached by a forward fade, then Back fades too', async () => {
    startRouteFade(router);
    emit('routeChangeStart', '/dr/x/', {});
    await flush();
    window.history.replaceState(null, '', '/dr/x/');
    emit('routeChangeComplete', '/dr/x/');
    window.history.replaceState(null, '', '/s/tehran/');
    emit('routeChangeStart', '/s/tehran/', {});
    await flush();
    expect(startViewTransition).toHaveBeenCalledTimes(2);
  });

  it('no fade for Back on iOS (Safari animates its own swipe-back)', async () => {
    const ua = jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
    window.history.replaceState(null, '', '/dr/x/');
    startRouteFade(router);
    window.dispatchEvent(new PopStateEvent('popstate'));
    emit('routeChangeStart', '/s/tehran/', {});
    await flush();
    expect(startViewTransition).not.toHaveBeenCalled();
    ua.mockRestore();
  });

  it('browsers without View Transitions: nothing happens', async () => {
    delete (document as any).startViewTransition;
    startRouteFade(router);
    expect(() => emit('routeChangeStart', '/dr/x/', {})).not.toThrow();
    await flush();
  });
});
