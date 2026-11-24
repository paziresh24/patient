import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const state: any = {
  props: {},
  pieces: {},
  seed: { display_name: 'الف ب', image: 'https://pic.paziresh24.com/api/image/1' },
  complete: false,
  fatal: null,
};
jest.mock('@/modules/profile/hooks/useProgressiveProfile', () => ({ useProgressiveProfile: () => state }));
jest.mock('.plasmic/plasmic/paziresh_24_profile/PlasmicProfileHead', () => ({ PlasmicProfileHead: () => null }));
jest.mock('.plasmic/plasmic/ravi_r_r/PlasmicRateAndCommentCount', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/components/layouts/layoutWithHeaderAndFooter', () => ({ LayoutWithHeaderAndFooter: () => null }));
jest.mock('@/common/components/layouts/seo', () => ({ __esModule: true, default: () => null }));
jest.mock('uuid', () => ({ v4: () => 'u' }));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: { slug: 's' }, asPath: '/dr/s', events: { on() {}, off() {} } }),
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('next/dynamic', () => () => () => null);
jest.mock('next/head', () => ({ __esModule: true, default: () => null }));
jest.mock('next/script', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/growthbook/client', () => ({
  isEnabledGrowthbook: false, growthbook: null }));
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
jest.mock('@/common/fragment/fragment2', () => ({
  Fragment2: ({ name, args }: any) => (name === 'ProfileHead' ? <h1>{args?.displayName}</h1> : null),
}));
jest.mock('../../../../.plasmic/plasmic/ravi_r_r/PlasmicGlobalContextsProvider', () => ({
  __esModule: true,
  default: ({ children }: any) => <>{children}</>,
}));
jest.mock('../../../../.plasmic/plasmic/paziresh_24_profile/PlasmicGlobalContextsProvider', () => ({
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

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DoctorProfile shouldFetchOnClient slug="s" information={null} />
    </QueryClientProvider>,
  );

describe('doctor profile client-fetch shell (progressive)', () => {
  afterEach(() => {
    state.fatal = null;
    state.seed = { display_name: 'الف ب', image: 'https://pic.paziresh24.com/api/image/1' };
  });

  it('no full-page spinner; header shows the seed name; pending sections are skeletons', () => {
    const { container } = renderPage();
    expect(screen.getByText('الف ب')).toBeInTheDocument();
    expect(container.querySelector('[data-section-id="head"] [aria-busy="true"]')).toBeNull();
    expect(container.querySelectorAll('[data-section-id] [aria-busy="true"]').length).toBe(3);
    expect(screen.queryByText('نوبت')).toBeNull();
    expect(container.querySelector('.animate-spin')).toBeNull();
  });

  it('without a seed the header is a skeleton too', () => {
    state.seed = null;
    const { container } = renderPage();
    expect(container.querySelector('[data-section-id="head"] [aria-busy="true"]')).not.toBeNull();
  });

  it('does not send analytics while pieces are pending', () => {
    renderPage();
    expect(pageViewEvent).not.toHaveBeenCalled();
    expect(sendDoctorProfileEvent).not.toHaveBeenCalledWith('profile_render_result', expect.anything(), expect.anything());
  });

  it('fatal 404 → ErrorPage', () => {
    state.fatal = { statusCode: 404 };
    renderPage();
    expect(screen.getByText('error-page 404')).toBeInTheDocument();
  });
});
