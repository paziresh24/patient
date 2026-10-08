var mockPreviewBooking: any = null; // eslint-disable-line no-var
var mockHeadCommit: (() => void) | undefined; // eslint-disable-line no-var
var mockHeadRender = jest.fn(); // eslint-disable-line no-var
jest.mock('@/modules/profile/functions/preloadProfileAsideCode', () => ({
  preloadProfileAsideCode: jest.fn(() => Promise.resolve()),
  loadedPreviewBooking: () => mockPreviewBooking,
}));
// The real header (Plasmic) is covered by the profile page tests; here only what the preview feeds it.
jest.mock('@/modules/profile/components/ProfileHead', () => ({
  ProfileHead: (p: any) => {
    mockHeadRender();
    jest.requireActual('react').useLayoutEffect(() => { mockHeadCommit?.(); }, []);
    return (
    <div>
      <span>{p.displayName}</span>
      <span>{(p.serviceList ?? []).map((c: any) => (typeof c === 'string' ? c : c?.title ?? c?.name ?? '')).join(' ')}</span>
      <img src={p.imageUrl} alt="" />
    </div>
    );
  },
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
var mockPrefetchBookingPieces = jest.fn(); // eslint-disable-line no-var
jest.mock('@/modules/profile/hooks/useProgressiveProfile', () => ({
  ...jest.requireActual('@/modules/profile/hooks/useProgressiveProfile'),
  prefetchBookingPieces: (...a: any[]) => mockPrefetchBookingPieces(...a),
}));
import { act, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';

const handlers: Record<string, ((url: string) => void)[]> = {};
jest.mock('next/router', () => ({
  useRouter: () => ({
    events: {
      on: (e: string, h: any) => (handlers[e] = [...(handlers[e] ?? []), h]),
      off: (e: string, h: any) => (handlers[e] = (handlers[e] ?? []).filter(x => x !== h)),
    },
  }),
}));

// eslint-disable-next-line import/first
import { ProfileNavigationPreview, profileSlugFromUrl } from './ProfileNavigationPreview';

const emit = (e: string, url: string) => act(() => handlers[e]?.forEach(h => h(url)));

const setup = (prep?: (qc: QueryClient) => void) => {
  mockPrefetchBookingPieces.mockReset();
  window.matchMedia = ((q: string) => ({ matches: false, media: q })) as any;
  const qc = new QueryClient();
  qc.setQueryData(['search', {}], {
    search: {
      result: [{ type: 'doctor', slug: 'دکتر-الف', display_name: 'الف ب', image: 'https://pic.paziresh24.com/api/image/7', display_expertise: 'قلب|عروق', keyword_tags_user_priority_1: ['عروق'] }],
    },
  });
  prep?.(qc);
  const utils = render(
    <QueryClientProvider client={qc}>
      <a href="/dr/دکتر-الف/">کارت</a>
      <ProfileNavigationPreview />
    </QueryClientProvider>,
  );
  return { ...utils, qc };
};

describe('ProfileNavigationPreview', () => {
  it('a failed code preload keeps the skeleton without retrying on cache updates', async () => {
    mockPreviewBooking = null;
    const preload = jest.requireMock('@/modules/profile/functions/preloadProfileAsideCode').preloadProfileAsideCode;
    preload.mockClear();
    const { container, getByText, qc } = setup();
    act(() => getByText('کارت').click());
    emit('routeChangeStart', encodeURI('/dr/دکتر-الف/'));
    await act(async () => { await Promise.resolve(); });
    const calls = preload.mock.calls.length;
    act(() => qc.setQueryData(['profilePiece', 'centers', 'دکتر-الف', null, 'دکتر-الف'], [{ id: 'new' }]));
    await act(async () => { await Promise.resolve(); });
    expect(preload).toHaveBeenCalledTimes(calls);
    expect(calls).toBeLessThanOrEqual(2);
    expect(container.querySelector('[data-profile-preview]')).not.toBeNull();
  });
  it('extracts the slug from a profile URL', () => {
    expect(profileSlugFromUrl('/dr/abc/?x=1')).toBe('abc');
    expect(profileSlugFromUrl('/center/abc')).toBeNull();
  });

  it('a tap on a doctor card paints the seeded profile head at once, and goes away on completion', () => {
    const { container, getByText } = setup();
    act(() => getByText('کارت').click());
    emit('routeChangeStart', encodeURI('/dr/دکتر-الف/'));
    const preview = container.querySelector('[data-profile-preview]')!;
    expect(preview).not.toBeNull();
    expect(preview.getAttribute('aria-hidden')).toBe('true');
    expect(preview.textContent).toContain('الف ب');
    expect(preview.textContent).toContain('عروق');
    expect(preview.querySelector('img')?.getAttribute('src')).toBe('https://pic.paziresh24.com/api/image/7');
    expect(preview.querySelector('[aria-busy]')).toBeNull();
    emit('routeChangeComplete', '/dr/x/');
    expect(container.querySelector('[data-profile-preview]')).toBeNull();
  });

  it('a tap starts the booking card requests with the decoded slug; Back/Forward does not', () => {
    const { getByText } = setup();
    emit('routeChangeStart', encodeURI('/dr/دکتر-الف/'));
    expect(mockPrefetchBookingPieces).not.toHaveBeenCalled();
    act(() => getByText('کارت').click());
    emit('routeChangeStart', encodeURI('/dr/دکتر-الف/'));
    expect(mockPrefetchBookingPieces).toHaveBeenCalledTimes(1);
    expect(mockPrefetchBookingPieces.mock.calls[0][1]).toBe('دکتر-الف');
  });

  it('prefetched booking pieces alone do not count as a visit: the preview still shows', () => {
    // centers left in the cache by an earlier, abandoned tap
    const { container, getByText } = setup(qc => qc.setQueryData(['profilePiece', 'centers', 'دکتر-الف', null, 'دکتر-الف'], []));
    act(() => getByText('کارت').click());
    emit('routeChangeStart', encodeURI('/dr/دکتر-الف/'));
    expect(container.querySelector('[data-profile-preview]')).not.toBeNull();
  });

  describe('booking card', () => {
    const tapPreview = (container: HTMLElement, getByText: any) => {
      act(() => getByText('کارت').click());
      emit('routeChangeStart', encodeURI('/dr/دکتر-الف/'));
      return container.querySelector('[data-profile-preview]')!;
    };
    afterEach(() => {
      mockPreviewBooking = null;
      mockHeadCommit = undefined;
    });

    it('reconciles a last booking response arriving between render and passive subscription', () => {
      let qc!: QueryClient;
      mockPreviewBooking = {
        buildPreviewBookingSection: (client: QueryClient) => client.getQueryData(['profilePiece', 'centers', 'دکتر-الف', null, 'دکتر-الف']) ? { sectionId: 'booking' } : null,
        PreviewBooking: () => <div data-testid="real-booking" />,
      };
      const { container, getByText } = setup(client => { qc = client; });
      mockHeadCommit = () => qc.setQueryData(['profilePiece', 'centers', 'دکتر-الف', null, 'دکتر-الف'], [{ id: 'c1' }]);
      tapPreview(container, getByText);
      expect(container.querySelector('[data-testid="real-booking"]')).not.toBeNull();
    });

    it('does not rebuild the card for unrelated pieces, partners, or status-only updates', () => {
      const build = jest.fn(() => ({ sectionId: 'booking' }));
      mockPreviewBooking = { buildPreviewBookingSection: build, PreviewBooking: () => <div data-testid="real-booking" /> };
      const { container, getByText, qc } = setup();
      tapPreview(container, getByText);
      build.mockClear();
      act(() => {
        qc.setQueryData(['profilePiece', 'name', 'دکتر-الف', null, 'دکتر-الف'], { name: 'new' });
        qc.setQueryData(['profilePiece', 'reviews', 'دکتر-الف', null, 'دکتر-الف'], {});
        qc.setQueryData(['profilePiece', 'centers', 'دکتر-الف', 'another-partner', 'دکتر-الف'], []);
        qc.setQueryData(['profilePiece', 'centers', 'دکتر-ب', null, 'دکتر-ب'], []);
        void qc.invalidateQueries(['profilePiece', 'centers', 'دکتر-الف', null, 'دکتر-الف']);
      });
      expect(build).not.toHaveBeenCalled();
    });

    it('updates for each actual booking assembly input, but not repeated identical data', () => {
      const build = jest.fn(() => ({ sectionId: 'booking' }));
      mockPreviewBooking = { buildPreviewBookingSection: build, PreviewBooking: () => <div /> };
      const { container, getByText, qc } = setup();
      tapPreview(container, getByText);
      mockHeadRender.mockClear();
      for (const key of [
        ['profilePiece', 'centers', 'دکتر-الف', null, 'دکتر-الف'],
        ['profilePiece', 'online', 'دکتر-الف', null, 'دکتر-الف'],
        ['profilePiece', 'waiting', 'دکتر-الف', null, 'دکتر-الف'],
        [ServerStateKeysEnum.SamanDoctorAvailabilityStatus, 'دکتر-الف'],
      ]) {
        build.mockClear();
        const data = { fresh: true };
        act(() => qc.setQueryData(key, data));
        expect(build).toHaveBeenCalledTimes(1);
        build.mockClear();
        act(() => qc.setQueryData(key, data));
        expect(build).not.toHaveBeenCalled();
      }
      expect(mockHeadRender).not.toHaveBeenCalled();
    });

    it('prefetched data and loaded code: the real card, built for the decoded slug — no skeleton', () => {
      const build = jest.fn((..._a: any[]) => ({ sectionId: 'booking' }));
      mockPreviewBooking = { buildPreviewBookingSection: build, PreviewBooking: () => <div data-testid="real-booking">کادر</div> };
      const { container, getByText } = setup();
      const preview = tapPreview(container, getByText);
      expect(preview.querySelector('[data-testid="real-booking"]')).not.toBeNull();
      expect(build.mock.calls[0][1]).toBe('دکتر-الف');
    });

    it('data not in the cache yet: the skeleton, then the card as soon as the data lands', () => {
      let ready = false;
      mockPreviewBooking = {
        buildPreviewBookingSection: () => (ready ? { sectionId: 'booking' } : null),
        PreviewBooking: () => <div data-testid="real-booking" />,
      };
      let qc!: QueryClient;
      const { container, getByText } = setup(c => (qc = c));
      const preview = tapPreview(container, getByText);
      expect(preview.querySelector('[data-testid="real-booking"]')).toBeNull();
      ready = true;
      act(() => qc.setQueryData(['profilePiece', 'centers', 'دکتر-الف', null, 'دکتر-الف'], [{ id: 'c1' }]));
      expect(container.querySelector('[data-testid="real-booking"]')).not.toBeNull();
    });

    it('a failing build keeps the skeleton instead of breaking the navigation', () => {
      mockPreviewBooking = {
        buildPreviewBookingSection: () => {
          throw new Error('x');
        },
        PreviewBooking: () => <div data-testid="real-booking" />,
      };
      const { container, getByText } = setup();
      const preview = tapPreview(container, getByText);
      expect(preview).not.toBeNull();
      expect(preview.querySelector('[data-testid="real-booking"]')).toBeNull();
    });
  });

  it('no preview for Back/Forward (no tap) or non-profile routes', () => {
    const { container, getByText } = setup();
    emit('routeChangeStart', '/dr/دکتر-الف/');
    expect(container.querySelector('[data-profile-preview]')).toBeNull();
    act(() => getByText('کارت').click());
    emit('routeChangeStart', '/booking/x/');
    expect(container.querySelector('[data-profile-preview]')).toBeNull();
  });
});
