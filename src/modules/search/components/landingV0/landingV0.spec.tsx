import { render, screen, waitFor } from '@testing-library/react';

const sendEvent = jest.fn();
let cookie: string | undefined = 'terminal-1';
let percent = '100';
let query: Record<string, unknown> = { params: ['tehran'] };
let landing = { isLanding: true, isLoading: false };

jest.mock('next/config', () => () => ({ publicRuntimeConfig: { get SEARCH_LANDING_V0_PERCENT() { return percent; } } }));
jest.mock('cookies-next', () => ({ getCookie: () => cookie }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));
jest.mock('@/common/utils/isPwa', () => ({ isPWA: () => false }));
jest.mock('@/common/utils/isNativeWebView', () => ({ isNativeWebView: () => false }));
jest.mock('@/modules/search/hooks/useSearch', () => ({ useSearch: () => landing }));
jest.mock('@/modules/search/hooks/useSearchRouter', () => ({ useSearchRouter: () => ({ query }) }));
jest.mock('@/modules/search/store/search', () => ({ useSearchStore: (pick: (s: unknown) => unknown) => pick({ city: { en_slug: 'tehran' } }) }));
jest.mock('next/link', () => ({ __esModule: true, default: ({ href, children, onClick, className }: any) => <a href={href} onClick={onClick} className={className}>{children}</a> }));

const load = () => require("./landingV0") as typeof import("./landingV0");
const _unused = () => {
  let mod: typeof import('./landingV0');
  jest.isolateModules(() => {
    mod = require('./landingV0');
  });
  return mod!;
};

beforeEach(() => {
  sendEvent.mockClear();
  cookie = 'terminal-1';
  percent = '100';
  query = { params: ['tehran'] };
  landing = { isLanding: true, isLoading: false };
});

describe('DR-56 landing v0 on the page', () => {
  it('shows the blocks to the v0 arm, online visit first, every link with its origin', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const links = screen.getAllByRole('link');
    expect(links[0].textContent).toContain('ویزیت آنلاین');
    links.forEach(link => {
      const url = new URL(link.getAttribute('href')!, 'https://www.paziresh24.com');
      expect(url.searchParams.get('ref')).toBe('search_landing');
      expect(url.searchParams.get('lb')).toBeTruthy();
    });
    const symptom = links.find(link => link.textContent === 'سرگیجه')!;
    expect(new URL(symptom.getAttribute('href')!, 'https://x').searchParams.get('text')).toBe('سرگیجه');
    expect(screen.getByText('خدمات پزشکی و درمانی')).toBeTruthy();
    await waitFor(() => expect(sendEvent).toHaveBeenCalledTimes(1));
    expect(sendEvent.mock.calls[0][0]).toMatchObject({ group: 'search_landing', type: 'landing_view', event: { variant: 'v0', template: 'presence_city', city: 'tehran' } });
  });

  it('shows nothing to the control arm but still counts its view', async () => {
    percent = '0';
    const { LandingV0Top } = load();
    const { container } = render(<LandingV0Top />);
    await waitFor(() => expect(sendEvent).toHaveBeenCalledTimes(1));
    expect(sendEvent.mock.calls[0][0].event.variant).toBe('control');
    expect(container.innerHTML).toBe('');
  });

  it('leaves out a visitor with no terminal yet, without any event', async () => {
    cookie = undefined;
    const { LandingV0Top } = load();
    const { container } = render(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it('keeps online links online and drops the services box for the consult landing', async () => {
    query = { params: ['tehran'], turn_type: 'consult' };
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    screen.getAllByRole('link').filter(l => l.textContent !== 'نوبت حضوری').forEach(link => {
      expect(new URL(link.getAttribute('href')!, 'https://x').searchParams.get('turn_type')).toBe('consult');
    });
    expect(screen.queryByText('خدمات پزشکی و درمانی')).toBeNull();
  });

  it('does nothing off the landing (a result list)', async () => {
    landing = { isLanding: false, isLoading: false };
    const { LandingV0Top } = load();
    const { container } = render(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
    expect(sendEvent).not.toHaveBeenCalled();
  });
});
