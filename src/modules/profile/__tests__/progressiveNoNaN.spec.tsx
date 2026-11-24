import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const state: any = {
  props: {},
  pieces: {},
  seed: { display_name: 'الف ب', image: 'https://pic.paziresh24.com/api/image/1', expertiseText: 'متخصص داخلی' },
  complete: false,
  fatal: null,
};
jest.mock('@/modules/profile/hooks/useProgressiveProfile', () => ({ useProgressiveProfile: () => state }));
jest.mock('.plasmic/plasmic/ravi_r_r/PlasmicRateAndCommentCount', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/components/layouts/layoutWithHeaderAndFooter', () => ({ LayoutWithHeaderAndFooter: () => null }));
jest.mock('@/common/components/layouts/seo', () => ({ __esModule: true, default: () => null }));
jest.mock('uuid', () => ({ v4: () => 'u' }));
// Save/share/more buttons need the login modal context; not what this test is about.
jest.mock('../../../../.plasmic/ProfileActions', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../../.plasmic/More', () => ({ __esModule: true, default: () => null }));
jest.mock('@/modules/login/context/loginModal', () => ({
  LoginModalProvider: ({ children }: any) => children,
  useLoginModalContext: () => ({ handleOpenLoginModal() {} }),
}));
jest.mock('nanoid', () => ({ nanoid: () => 'n', customAlphabet: () => () => 'n' }));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: { slug: 's' }, asPath: '/dr/s', events: { on() {}, off() {} } }),
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('next/dynamic', () => () => () => null);
jest.mock('next/head', () => ({ __esModule: true, default: () => null }));
jest.mock('next/script', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/growthbook/client', () => ({
  isEnabledGrowthbook: false,
  growthbook: { getFeatures: () => ({}), getAttributes: () => ({}), setAttributes() {}, ready: false },
}));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureIsOn: () => false,
  useFeatureValue: (_k: string, d: unknown) => d,
}));
jest.mock('@/modules/profile/functions/getProfileServerSideProps', () => ({ getProfileServerSideProps: jest.fn() }));
jest.mock('@/modules/profile/components/errorPage', () => ({
  __esModule: true,
  default: ({ statusCode }: any) => <div>error-page {statusCode}</div>,
}));
jest.mock('../../../../.plasmic/plasmic/ravi_r_r/PlasmicGlobalContextsProvider', () => ({
  __esModule: true,
  default: ({ children }: any) => <>{children}</>,
}));
const pageViewEvent = jest.fn();
jest.mock('@/modules/profile/events/pageView', () => ({ pageViewEvent: (...a: any[]) => pageViewEvent(...a) }));
const sendDoctorProfileEvent = jest.fn();
jest.mock('@/modules/profile/events/nightBatEvents', () => ({
  sendDoctorProfileEvent: (...a: any[]) => sendDoctorProfileEvent(...a),
}));
jest.mock('@/modules/profile/views/aside', () => ({
  preloadAsideChunks: () => Promise.resolve(),
  areAsideChunksLoaded: () => false,
  Aside: () => [
    { sectionId: 'booking', id: 'book-me', isShow: true, children: () => <div>نوبت</div> },
    { sectionId: 'reviews', id: 'reviews', isShow: true, children: () => <div>نظرات</div> },
  ],
}));
jest.mock('@/modules/profile/views/sections', () => ({
  sections: () => [{ sectionId: 'about', isShow: true, children: () => <div>درباره</div> }],
}));

// eslint-disable-next-line import/first
import DoctorProfile from '../../../pages/dr/[slug]';

beforeAll(() => {
  window.matchMedia = ((q: string) => ({
    matches: false,
    media: q,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    onchange: null,
    dispatchEvent: () => false,
  })) as any;
});

const BAD = /NaN|undefined|null|Infinity/;

describe('progressive profile with only a search seed', () => {
  it('renders the real header without NaN/undefined/null text and with placeholders for pending values', () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <DoctorProfile shouldFetchOnClient slug="s" information={null} />
      </QueryClientProvider>,
    );
    const main = container.querySelector('main')!;
    expect(main.textContent).toContain('الف ب');
    expect(main.textContent).toContain('متخصص داخلی');
    expect(main.textContent).not.toMatch(BAD);
    // seed image from the first frame, not the "noimage" fallback
    const avatar = main.querySelector('img[alt^="دکتر"]') as HTMLImageElement;
    expect(avatar.getAttribute('src')).toBe('https://pic.paziresh24.com/api/image/1');
  });

  it('without a seed: skeleton header, still no NaN/undefined/null', () => {
    state.seed = null;
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <DoctorProfile shouldFetchOnClient slug="s" information={null} />
      </QueryClientProvider>,
    );
    expect(container.querySelector('main')!.textContent).not.toMatch(BAD);
  });
});
