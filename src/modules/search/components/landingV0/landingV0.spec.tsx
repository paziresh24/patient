import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const sendEvent = jest.fn();
let cookie: string | undefined = 'terminal-1';
let percent = '100';
let query: Record<string, unknown> = { params: ['tehran'] };
let landing = { isLanding: true, isLoading: false };

jest.mock('next/config', () => () => ({ publicRuntimeConfig: { get SEARCH_LANDING_V0_PERCENT() { return percent; } } }));
let previewCookie: string | undefined;
let partner = '';
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: (pick: (s: unknown) => unknown) => pick({ customize: { partnerKey: partner } }) }));
jest.mock('cookies-next', () => ({ getCookie: (name: string) => (name === 'dr56_preview' ? previewCookie : cookie) }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));
jest.mock('@/common/utils/isPwa', () => ({ isPWA: () => false }));
jest.mock('@/common/utils/isNativeWebView', () => ({ isNativeWebView: () => false }));
jest.mock('@/modules/search/hooks/useSearch', () => ({ useSearch: () => ({ ...landing, searchCity: { name: 'تهران' }, result: [] }) }));
jest.mock('@/modules/search/hooks/useSearchRouter', () => ({ useSearchRouter: () => ({ query }) }));
jest.mock('@/modules/search/store/search', () => ({ useSearchStore: (pick: (s: unknown) => unknown) => pick({ city: { en_slug: 'tehran' } }) }));
jest.mock('./landingRows', () => ({ LandingRows: () => <div data-testid="landing-rows" /> }));
const push = jest.fn();
jest.mock('next/router', () => ({ useRouter: () => ({ push }) }));
jest.mock('next/link', () => ({ __esModule: true, default: ({ href, children, onClick, className }: any) => <a href={href} onClick={onClick} className={className}>{children}</a> }));

const load = () => require('./landingV0') as typeof import('./landingV0');
const params = (link: HTMLElement) => new URL(link.getAttribute('href')!, 'https://www.paziresh24.com').searchParams;

beforeEach(() => {
  sendEvent.mockClear();
  cookie = 'terminal-1';
  previewCookie = undefined;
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

  it('never sends text with the hospitals filter (that result_type takes the search off the semantic route)', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const hospitals = screen.getAllByRole('link').find(link => link.textContent === 'بیمارستان‌ها')!;
    expect(params(hospitals).get('result_type')).toBe('فقط کلینیک‌ها و بیمارستان‌ها');
    expect(params(hospitals).has('text')).toBe(false);
  });

  it('sends «نوبت حضوری» on the online landing to the in-person page, not to consult', async () => {
    query = { params: ['tehran'], turn_type: 'consult' };
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const presence = screen.getAllByRole('link').find(link => link.textContent === 'نوبت حضوری')!;
    expect(params(presence).has('turn_type')).toBe(false);
  });

  it('sends landing_view once per landing, again when the landing changes', async () => {
    const { LandingV0Top } = load();
    const { rerender } = render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    rerender(<LandingV0Top />);
    fireEvent.click(screen.getByText(/بیشتر/));
    await new Promise(r => setTimeout(r, 20));
    expect(sendEvent.mock.calls.filter(c => c[0].type === 'landing_view')).toHaveLength(1);
    query = { params: ['tehran'], turn_type: 'consult' };
    rerender(<LandingV0Top />);
    await waitFor(() => expect(sendEvent.mock.calls.filter(c => c[0].type === 'landing_view')).toHaveLength(2));
    expect(sendEvent.mock.calls.filter(c => c[0].type === 'landing_view')[1][0].event.template).toBe('consult_city');
  });

  it('does not send a second landing_view when the same landing reloads', async () => {
    const { LandingV0Top } = load();
    const { rerender } = render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    landing = { isLanding: true, isLoading: true };
    rerender(<LandingV0Top />);
    landing = { isLanding: true, isLoading: false };
    rerender(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    await new Promise(r => setTimeout(r, 20));
    expect(sendEvent.mock.calls.filter(c => c[0].type === 'landing_view')).toHaveLength(1);
  });

  it('has no button that points back to the landing it is on', async () => {
    for (const q of [{ params: ['tehran'] }, { params: ['tehran'], turn_type: 'consult' }]) {
      query = q;
      const { LandingV0Top } = load();
      const { unmount } = render(<LandingV0Top />);
      await screen.findByTestId('landing-v0');
      const self = new URLSearchParams(q.turn_type ? { turn_type: q.turn_type } : {}).toString();
      screen.getAllByRole('link').forEach(link => {
        const url = new URL(link.getAttribute('href')!, 'https://x');
        ['ref', 'lb', 'lp'].forEach(k => url.searchParams.delete(k));
        expect(url.pathname === '/s/tehran/' && url.searchParams.toString() === self).toBe(false);
      });
      unmount();
    }
  });

  it('stays off the all-Iran online landing even when the visitor has a saved city', async () => {
    query = { turn_type: 'consult' };
    const { LandingV0Top } = load();
    const { container } = render(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it('tells which arm and landing every click came from', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    fireEvent.click(screen.getAllByRole('link').find(link => link.textContent === 'سرگیجه')!);
    const click = sendEvent.mock.calls.find(c => c[0].type === 'landing_item_click')![0].event;
    expect(click).toMatchObject({ variant: 'v0', template: 'presence_city', city: 'tehran', block_id: 'symptom', item_id: 'سرگیجه' });
  });

  it('logs a services click under the same block as its impression, with the tab apart', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    fireEvent.click(screen.getAllByRole('link').find(link => params(link).get('lb')?.startsWith('services_'))!);
    const click = sendEvent.mock.calls.find(c => c[0].type === 'landing_item_click')![0].event;
    expect(click.block_id).toBe('services');
    expect(typeof click.tab).toBe('string');
  });

  it('gives the doctor sign-up link its origin and position too', async () => {
    const { LandingV0Bottom } = load();
    render(<LandingV0Bottom />);
    const link = await screen.findByRole('link');
    expect(params(link).get('ref')).toBe('search_landing');
    expect(params(link).get('lb')).toBe('doctor_signup');
    expect(params(link).get('lp')).toBe('1');
  });

  it('shows the landing to the preview cookie at 0%, with events tagged preview', async () => {
    percent = '0';
    cookie = undefined;
    previewCookie = '1';
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    await waitFor(() => expect(sendEvent).toHaveBeenCalled());
    expect(sendEvent.mock.calls[0][0].event.variant).toBe('preview');
  });

  it('does nothing off the landing (a result list)', async () => {
    landing = { isLanding: false, isLoading: false };
    const { LandingV0Top } = load();
    const { container } = render(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
    expect(sendEvent).not.toHaveBeenCalled();
  });
  it('keeps the reserved room only for a visitor who gets the blocks (opens it after a client-side visit, closes it otherwise)', async () => {
    const { LandingV0Top } = load();
    document.documentElement.removeAttribute('data-dr56');
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    expect(document.documentElement.hasAttribute('data-dr56')).toBe(true);

    percent = '0';
    render(<LandingV0Top />);
    await waitFor(() => expect(document.documentElement.hasAttribute('data-dr56')).toBe(false));
  });
  it('«نزدیک من» asks for the location and opens the city list around it, with its origin', async () => {
    push.mockClear();
    const getCurrentPosition = jest.fn((ok: any, _fail?: unknown, _options?: unknown) => ok({ coords: { latitude: 35.75, longitude: 51.41 } }));
    Object.defineProperty(window.navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
    window.history.pushState({}, '', '/s/tehran/');
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    fireEvent.click(screen.getByText('نزدیک من'));
    expect(push).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({ timeout: 10000 });
    const url = new URL(push.mock.calls[0][0], 'https://www.paziresh24.com');
    expect(url.pathname).toBe('/s/tehran/');
    expect(url.searchParams.get('lat')).toBe('35.75');
    expect(url.searchParams.get('lon')).toBe('51.41');
    expect(url.searchParams.get('ref')).toBe('search_landing');
    expect(url.searchParams.get('lb')).toBe('quick_actions');
  });

  it('«نزدیک من» refused: stays on the page and records the refusal', async () => {
    push.mockClear();
    const getCurrentPosition = jest.fn((_ok: any, fail: any) => fail({ code: 1 }));
    Object.defineProperty(window.navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    fireEvent.click(screen.getByText('نزدیک من'));
    expect(push).not.toHaveBeenCalled();
    const geo = sendEvent.mock.calls.map(c => c[0]).filter(e => e.type === 'landing_geo');
    expect(geo.map(e => e.event.outcome)).toEqual(['denied']);
    // the refusal is not a second click
    expect(sendEvent.mock.calls.filter(c => c[0].type === 'landing_item_click')).toHaveLength(1);
  });

  it('«نزدیک من»: a late answer never pulls a visitor back who has already left the landing', async () => {
    push.mockClear();
    let answer: any;
    const getCurrentPosition = jest.fn((ok: any) => (answer = ok));
    Object.defineProperty(window.navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
    window.history.pushState({}, '', '/s/tehran/');
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    fireEvent.click(screen.getByText('نزدیک من'));
    fireEvent.click(screen.getByText('نزدیک من'));
    expect(getCurrentPosition).toHaveBeenCalledTimes(1); // one request at a time
    window.history.pushState({}, '', '/dr/someone/');
    answer({ coords: { latitude: 35.7, longitude: 51.4 } });
    expect(push).not.toHaveBeenCalled();
    window.history.pushState({}, '', '/');
  });

  it('stays off a partner’s own site (white-label search is limited to that centre)', async () => {
    partner = 'some-hospital';
    const { LandingV0Top } = load();
    const { container } = render(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
    expect(sendEvent).not.toHaveBeenCalled();
    partner = '';
  });

  it('is not on the online landing (location does not change an online visit)', async () => {
    query = { params: ['tehran'], turn_type: 'consult' };
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    expect(screen.queryByText('نزدیک من')).toBeNull();
  });
});
