import { act, render } from '@testing-library/react';
import type { NextRouter } from 'next/router';
import { useRouter } from 'next/router';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import { ReactElement, StrictMode, useEffect, useState } from 'react';
import { useKeepAliveActive, useKeepAliveShown } from '@/common/hooks/useKeepAliveShown';
import KeepAlivePages, {
  createKeptRouter,
  deviceCanKeepAlive,
  KEEP_ALIVE_MAX_HIDDEN_MS,
  sameContent,
  snapshotRouter,
} from './KeepAlivePages';

const makeRouter = (pathname: string, asPath: string, query: Record<string, string> = {}) => {
  const handlers: Record<string, Array<() => void>> = {};
  return {
    pathname,
    route: pathname,
    asPath,
    query,
    isReady: true,
    push: jest.fn(),
    events: {
      on: (e: string, h: () => void) => (handlers[e] = [...(handlers[e] ?? []), h]),
      off: (e: string, h: () => void) => (handlers[e] = (handlers[e] ?? []).filter(x => x !== h)),
      emit: (e: string) => (handlers[e] ?? []).forEach(h => h()),
    },
  } as unknown as NextRouter & { events: { emit: (e: string) => void } };
};

let searchMounts = 0;
const seenAsPaths: string[] = [];
const SearchPage = () => {
  const router = useRouter();
  const [mountId] = useState(() => ++searchMounts);
  useEffect(() => {
    seenAsPaths.push(router.asPath);
  }, [router.asPath]);
  return <div data-testid="search">search#{mountId}</div>;
};
const ProfilePage = () => <div data-testid="profile">profile</div>;

const renderAt = (router: NextRouter, Page: () => ReactElement) => <KeepAlivePages router={router} renderPage={() => <Page />} />;

describe('KeepAlivePages', () => {
  beforeEach(() => {
    searchMounts = 0;
    seenAsPaths.length = 0;
  });

  it('keeps the search page mounted (hidden) across a visit to another page', () => {
    const search = makeRouter('/s/[[...params]]', '/s/tehran/');
    const { rerender, getByTestId, container } = render(renderAt(search, SearchPage));
    expect(getByTestId('search').textContent).toBe('search#1');

    const profile = makeRouter('/dr/[slug]', '/dr/x/');
    rerender(renderAt(profile, ProfilePage));
    expect(getByTestId('profile')).toBeTruthy();
    expect(container.querySelector('[data-keep-alive="hidden"]')).toBeTruthy();

    rerender(renderAt(search, SearchPage));
    expect(getByTestId('search').textContent).toBe('search#1'); // same instance, not remounted
    expect(searchMounts).toBe(1);
    expect(container.querySelector('[data-keep-alive="visible"]')).toBeTruthy();
  });

  it('hidden page sees its own frozen URL, not the next page', () => {
    const search = makeRouter('/s/[[...params]]', '/s/tehran/');
    const { rerender } = render(renderAt(search, SearchPage));
    rerender(renderAt(makeRouter('/dr/[slug]', '/dr/x/'), ProfilePage));
    expect(seenAsPaths).toEqual(['/s/tehran/']);
  });

  it('rebuilds the page fresh when it was hidden for too long', () => {
    jest.useFakeTimers();
    const search = makeRouter('/s/[[...params]]', '/s/tehran/');
    const { rerender, getByTestId } = render(renderAt(search, SearchPage));
    rerender(renderAt(makeRouter('/dr/[slug]', '/dr/x/'), ProfilePage));
    act(() => {
      jest.advanceTimersByTime(KEEP_ALIVE_MAX_HIDDEN_MS + 1000);
    });
    rerender(renderAt(search, SearchPage));
    expect(getByTestId('search').textContent).toBe('search#2');
    jest.useRealTimers();
  });

  it('non-keepable pages render normally without a kept slot', () => {
    const { container, getByTestId } = render(renderAt(makeRouter('/dr/[slug]', '/dr/x/'), ProfilePage));
    expect(getByTestId('profile')).toBeTruthy();
    expect(container.querySelector('[data-keep-alive]')).toBeNull();
  });
});

describe('KeepAlivePages — pure render (StrictMode / concurrent)', () => {
  beforeEach(() => {
    searchMounts = 0;
    seenAsPaths.length = 0;
  });

  it('behaves the same under StrictMode double render', () => {
    const inStrict = (router: NextRouter, Page: () => ReactElement) => <StrictMode>{renderAt(router, Page)}</StrictMode>;
    const search = makeRouter('/s/[[...params]]', '/s/tehran/');
    const { rerender, getByTestId, container } = render(inStrict(search, SearchPage));
    const firstId = getByTestId('search').textContent;

    rerender(inStrict(makeRouter('/dr/[slug]', '/dr/x/'), ProfilePage));
    expect(container.querySelector('[data-keep-alive="hidden"]')).toBeTruthy();

    rerender(inStrict(search, SearchPage));
    expect(getByTestId('search').textContent).toBe(firstId); // same instance, not remounted
    expect(container.querySelector('[data-keep-alive="visible"]')).toBeTruthy();
  });
});

describe('KeepAlivePages — low-memory devices', () => {
  const setDeviceMemory = (gb: number | undefined) =>
    Object.defineProperty(navigator, 'deviceMemory', { value: gb, configurable: true });
  afterEach(() => setDeviceMemory(undefined));
  beforeEach(() => {
    searchMounts = 0;
  });

  it('does not keep the page when the device reports ≤ 2GB RAM (Back remounts, as before)', () => {
    setDeviceMemory(2);
    const search = makeRouter('/s/[[...params]]', '/s/tehran/');
    const { rerender, getByTestId, container } = render(renderAt(search, SearchPage));
    rerender(renderAt(makeRouter('/dr/[slug]', '/dr/x/'), ProfilePage));
    expect(container.querySelector('[data-keep-alive]')).toBeNull();
    rerender(renderAt(search, SearchPage));
    expect(getByTestId('search').textContent).toBe('search#2');
  });

  it('keeps the page when the device reports more RAM, or nothing', () => {
    expect(deviceCanKeepAlive()).toBe(true);
    setDeviceMemory(4);
    expect(deviceCanKeepAlive()).toBe(true);
    setDeviceMemory(1);
    expect(deviceCanKeepAlive()).toBe(false);
  });
});

describe('createKeptRouter', () => {
  it('reads live values while visible, the snapshot while hidden; methods always live', () => {
    const live = makeRouter('/s/[[...params]]', '/s/a/', { params: 'a' } as any);
    const state = { live, snapshot: snapshotRouter(live) };
    const kept = createKeptRouter(state);
    expect(kept.asPath).toBe('/s/a/');

    // navigated to a non-kept route → hidden, derived from the live router itself
    (live as any).pathname = '/dr/[slug]';
    (live as any).asPath = '/dr/x/';
    (live as any).query = { slug: 'x' };
    expect(kept.asPath).toBe('/s/a/');
    expect(kept.query).toEqual({ params: 'a' });
    kept.push('/next');
    expect(live.push).toHaveBeenCalledWith('/next');

    (live as any).pathname = '/s/[[...params]]';
    (live as any).asPath = '/s/b/';
    expect(kept.asPath).toBe('/s/b/');
  });

  it('wraps the public router, so `{ query, ...router } = useRouter()` keeps push (search filters)', () => {
    // _app's props.router is Next's Router class instance: methods live on the prototype.
    class ClassRouter {
      pathname = '/s/[[...params]]';
      asPath = '/s/tehran/';
      route = '/s/[[...params]]';
      query = { params: ['tehran'] };
      events = { on: jest.fn(), off: jest.fn() };
      push() {}
    }
    const classRouter = new ClassRouter() as unknown as NextRouter;
    // useRouter() normally returns the public instance: same data, methods as own properties.
    const publicPush = jest.fn();
    const publicRouter = { ...new ClassRouter(), push: publicPush, replace: jest.fn() } as unknown as NextRouter;

    let rest: any;
    const Page = () => {
      const { query, ...others } = useRouter();
      rest = others;
      return <div>{String(!!query)}</div>;
    };
    render(
      <RouterContext.Provider value={publicRouter}>
        <KeepAlivePages router={classRouter} renderPage={() => <Page />} />
      </RouterContext.Provider>,
    );
    rest.push('/s/tehran/?good_behave_doctor=true');
    expect(publicPush).toHaveBeenCalledWith('/s/tehran/?good_behave_doctor=true');
  });

  it('sees the current query although Next re-creates the public router with copied values (filters stack)', () => {
    // Next: props.router = the Router singleton (always current); useRouter() = a public
    // instance re-created on every render with URL values copied in at that moment.
    const singleton = makeRouter('/s/[[...params]]', '/s/tehran/', { good_behave_doctor: 'true' } as any);
    const publicCopy = () => ({ ...singleton, query: { ...singleton.query }, push: singleton.push }) as unknown as NextRouter;
    let seen: any;
    const Page = () => {
      seen = useRouter().query;
      return null;
    };
    const tree = () => (
      <RouterContext.Provider value={publicCopy()}>
        <KeepAlivePages router={singleton} renderPage={() => <Page />} />
      </RouterContext.Provider>
    );
    const { rerender } = render(tree());
    (singleton as any).asPath = '/s/tehran/?good_behave_doctor=true&popular_doctor=true';
    (singleton as any).query = { good_behave_doctor: 'true', popular_doctor: 'true' };
    rerender(tree());
    expect(seen).toEqual({ good_behave_doctor: 'true', popular_doctor: 'true' });
  });

  it('looks like the real router to `in` checks (next/link uses `beforePopState in router`)', () => {
    const live = Object.assign(makeRouter('/s/[[...params]]', '/s/a/'), { beforePopState: jest.fn() });
    const kept = createKeptRouter({ live, snapshot: snapshotRouter(live) });
    expect('beforePopState' in kept).toBe(true);
    expect('push' in kept).toBe(true);
  });
});

describe('sameContent (context stabilization)', () => {
  const fn = () => undefined;

  it('treats a re-created but identical plain object as the same', () => {
    expect(sameContent({ auth: { isLogin: true, info: { id: 1 } }, act: fn }, { auth: { isLogin: true, info: { id: 1 } }, act: fn })).toBe(true);
  });

  it('detects real data changes', () => {
    expect(sameContent({ auth: { isLogin: false } }, { auth: { isLogin: true } })).toBe(false);
    expect(sameContent({ list: [1, 2] }, { list: [1, 2, 3] })).toBe(false);
  });

  it('compares functions and class instances by identity (never keeps a stale closure)', () => {
    expect(sameContent({ act: () => 1 }, { act: () => 1 })).toBe(false);
    class Store {}
    expect(sameContent({ s: new Store() }, { s: new Store() })).toBe(false);
  });

  it('ignores URL-following GrowthBook attributes (the kept page has its own URL)', () => {
    const a = { Growthbook: { attributes: { id: 't1', url: 'https://x/s/' } } };
    const b = { Growthbook: { attributes: { id: 't1', url: 'https://x/dr/y/' } } };
    expect(sameContent(a, b)).toBe(true);
    expect(sameContent(a, { Growthbook: { attributes: { id: 't2', url: 'https://x/s/' } } })).toBe(false);
  });
});

describe('useKeepAliveActive (unmount/remount parity for effects)', () => {
  it('stops an effect when the page is left and runs it again on Back — timers never fire on the next page', () => {
    jest.useFakeTimers();
    const fired: string[] = [];
    const TimedPage = () => {
      const active = useKeepAliveActive();
      useEffect(() => {
        if (!active) return undefined;
        const t = setTimeout(() => fired.push('event'), 6000);
        return () => clearTimeout(t);
      }, [active]);
      return <div>timed</div>;
    };
    const search = makeRouter('/s/[[...params]]', '/s/tehran/');
    const { rerender } = render(renderAt(search, TimedPage));
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    rerender(renderAt(makeRouter('/dr/[slug]', '/dr/x/'), ProfilePage));
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(fired).toEqual([]); // left before 6s: nothing fires on the profile

    rerender(renderAt(search, TimedPage));
    act(() => {
      jest.advanceTimersByTime(6000);
    });
    expect(fired).toEqual(['event']); // Back = fresh 6s, like a remount
    jest.useRealTimers();
  });
});

describe('useKeepAliveShown (analytics parity on Back)', () => {
  it('fires once per return to the kept page, never on first mount', () => {
    const onShown = jest.fn();
    const Page = () => {
      useKeepAliveShown(onShown);
      return <div data-testid="search">search</div>;
    };
    const search = makeRouter('/s/[[...params]]', '/s/tehran/');
    const profile = makeRouter('/dr/[slug]', '/dr/x/');
    const { rerender } = render(renderAt(search, Page));
    expect(onShown).not.toHaveBeenCalled();

    rerender(renderAt(profile, ProfilePage));
    expect(onShown).not.toHaveBeenCalled();
    rerender(renderAt(search, Page));
    expect(onShown).toHaveBeenCalledTimes(1);

    // a normal update while visible (e.g. filter) is not a "return"
    rerender(renderAt(search, Page));
    expect(onShown).toHaveBeenCalledTimes(1);

    rerender(renderAt(profile, ProfilePage));
    rerender(renderAt(search, Page));
    expect(onShown).toHaveBeenCalledTimes(2);
  });

  it('is a no-op outside a kept page', () => {
    const onShown = jest.fn();
    const Plain = () => {
      useKeepAliveShown(onShown);
      return null;
    };
    render(<Plain />);
    expect(onShown).not.toHaveBeenCalled();
  });
});

describe('KeepAlivePages — no wasted page renders', () => {
  it('reuses the page element while Component/pageProps/URL are unchanged', () => {
    let renders = 0;
    const Page = () => {
      renders++;
      return <div>search</div>;
    };
    const router = makeRouter('/s/[[...params]]', '/s/tehran/');
    const props = { a: 1 };
    const view = (p: object) => <KeepAlivePages router={router} pageInputs={[Page, p]} renderPage={() => <Page />} />;
    const { rerender } = render(view(props));
    expect(renders).toBe(1);
    rerender(view(props)); // _app re-rendered for its own reasons
    expect(renders).toBe(1);
    rerender(view({ a: 1 })); // new pageProps = real navigation/filter change
    expect(renders).toBe(2);
  });
});

describe('KeepAlivePages: scroll kept while a bottom sheet pins the page (iPhone, owner 2026-11-11)', () => {
  afterEach(() => {
    document.body.style.position = '';
    document.body.style.top = '';
  });

  it('leaving from inside a sheet (body fixed, scrollY 0) returns to where the list was, not the top', () => {
    const scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const search = makeRouter('/s/[[...params]]', '/s/tehran/');
    const { rerender } = render(renderAt(search, SearchPage));
    // vaul on iOS: the page is pinned at its offset and window.scrollY reads 0
    document.body.style.position = 'fixed';
    document.body.style.top = '-886px';
    act(() => search.events.emit('routeChangeStart'));
    document.body.style.position = '';
    document.body.style.top = '';
    rerender(renderAt(makeRouter('/booking/[slug]', '/booking/x/'), ProfilePage));
    rerender(renderAt(search, SearchPage));
    act(() => search.events.emit('routeChangeComplete'));
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 886 }));
    scrollTo.mockRestore();
  });

  it('a page that is not pinned: its own scrollY, as before', () => {
    const { pageScrollY } = require('./KeepAlivePages');
    Object.defineProperty(window, 'scrollY', { value: 420, configurable: true });
    expect(pageScrollY()).toBe(420);
    document.body.style.position = 'fixed';
    document.body.style.top = '-886px';
    expect(pageScrollY()).toBe(420); // scrollY is real (not 0): trust it
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    expect(pageScrollY()).toBe(886);
  });
});
