// The real header (Plasmic) is covered by the profile page tests; here only what the preview feeds it.
jest.mock('@/modules/profile/components/ProfileHead', () => ({
  ProfileHead: (p: any) => (
    <div>
      <span>{p.displayName}</span>
      <span>{(p.serviceList ?? []).map((c: any) => (typeof c === 'string' ? c : c?.title ?? c?.name ?? '')).join(' ')}</span>
      <img src={p.imageUrl} alt="" />
    </div>
  ),
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
import { act, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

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

const setup = () => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q })) as any;
  const qc = new QueryClient();
  qc.setQueryData(['search', {}], {
    search: {
      result: [{ type: 'doctor', slug: 'دکتر-الف', display_name: 'الف ب', image: 'https://pic.paziresh24.com/api/image/7', display_expertise: 'قلب|عروق', keyword_tags_user_priority_1: ['عروق'] }],
    },
  });
  const utils = render(
    <QueryClientProvider client={qc}>
      <a href="/dr/دکتر-الف/">کارت</a>
      <ProfileNavigationPreview />
    </QueryClientProvider>,
  );
  return utils;
};

describe('ProfileNavigationPreview', () => {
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

  it('no preview for Back/Forward (no tap) or non-profile routes', () => {
    const { container, getByText } = setup();
    emit('routeChangeStart', '/dr/دکتر-الف/');
    expect(container.querySelector('[data-profile-preview]')).toBeNull();
    act(() => getByText('کارت').click());
    emit('routeChangeStart', '/booking/x/');
    expect(container.querySelector('[data-profile-preview]')).toBeNull();
  });
});
