import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { blockPosition, landingBlocks, LANDING_CITIES } from './landingContent';
import { landingTemplate } from './landingVariant';

/**
 * DR-56 v1.9 (owner 2026-10-31: «میخوام ساخته بشه»): the nationwide landings. `/s/` (and `/s/ir/`) without turn_type
 * is `general_ir`, `/s/ir/?turn_type=consult` is `consult_ir`; a visitor with a saved city never gets them (the page
 * sends them on to their city).
 */

const sendEvent = jest.fn();
let query: Record<string, unknown> = {};
let landing = { isLanding: false, isLoading: false };
let cookies: Record<string, string | undefined> = {};
let storeCity: Record<string, unknown> = { id: '-1', en_slug: 'ir', name: 'همه شهرها', is_aroundme: false };
let geoLocation: unknown;
const rowsProps: any[] = [];

jest.mock('next/config', () => () => ({ publicRuntimeConfig: { SEARCH_LANDING_V0_PERCENT: '100' } }));
jest.mock('@/common/hooks/useCustomize', () => ({
  __esModule: true,
  default: (pick: (s: unknown) => unknown) => pick({ customize: { partnerKey: '' } }),
}));
jest.mock('cookies-next', () => ({ getCookie: (name: string) => cookies[name] }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));
jest.mock('@/common/utils/isPwa', () => ({ isPWA: () => false }));
jest.mock('@/common/utils/isNativeWebView', () => ({ isNativeWebView: () => false }));
jest.mock('@/common/apis/services/config/baseInfo', () => ({
  useGetBaseInfo: () => ({
    data: {
      data: {
        result: {
          city: [
            { name: 'تهران', en_slug: 'tehran' },
            { name: 'اردکان', en_slug: 'ardakan' },
            { name: 'آب بر', en_slug: 'abbar' },
            { name: 'اردستان', en_slug: 'ardestān' },
          ],
        },
      },
    },
  }),
}));
// The city table names the city «تهران» (searchCity): it must never reach a nationwide title.
jest.mock('@/modules/search/hooks/useSearch', () => ({
  useSearch: () => ({
    ...landing,
    searchCity: { name: 'تهران' },
    result: [{ type: 'group_expertise', title: 'استخوان و مفاصل', url: '/s/ir/orthopedics/?turn_type=consult', count: 143 }],
  }),
}));
jest.mock('@/modules/search/hooks/useSearchRouter', () => ({ useSearchRouter: () => ({ query }) }));
jest.mock('@/modules/search/store/search', () => ({
  useSearchStore: (pick: (s: unknown) => unknown) => pick({ city: storeCity, geoLocation, setCity: jest.fn(), setGeoLocation: jest.fn() }),
}));
jest.mock('@/common/hooks/useModal', () => {
  const { useState } = jest.requireActual('react');
  return {
    __esModule: true,
    default: function useModal() {
      const [isOpen, setOpen] = useState(false);
      return { handleOpen: () => setOpen(true), handleClose: () => setOpen(false), modalProps: { isOpen, onClose: () => setOpen(false) } };
    },
  };
});
jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, children }: any) => (isOpen ? <div data-testid="sheet">{children}</div> : null),
}));
jest.mock('./landingRows', () => ({
  TrustLine: ({ isConsult }: any) => <div data-testid="landing-trust" data-kind={isConsult ? 'online' : 'active'} />,
  LandingRows: (props: any) => {
    rowsProps.push(props);
    return <div data-testid="landing-rows">{props.services}</div>;
  },
}));
const push = jest.fn();
jest.mock('next/router', () => ({ useRouter: () => ({ push, events: { on: jest.fn(), off: jest.fn() } }) }));
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, onClick, className }: any) => (
    <a href={href} onClick={onClick} className={className}>
      {children}
    </a>
  ),
}));

const load = () => require('./landingV0') as typeof import('./landingV0');
const url = (link: Element) => new URL(link.getAttribute('href')!, 'https://www.paziresh24.com');
const views = () => sendEvent.mock.calls.map(c => c[0]).filter(e => e.type === 'landing_view');
const orderOf = (root: HTMLElement) =>
  Array.from(root.querySelectorAll('[data-testid]'))
    .map(el => el.getAttribute('data-testid'))
    .filter(id => ['landing-trust', 'landing-cities', 'landing-symptoms', 'landing-specialties', 'landing-rows'].includes(String(id)));
/** Every word of the page but the city box itself (whose job is to list the cities). */
const textWithoutCities = (root: HTMLElement) => {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[data-testid="landing-cities"]').forEach(el => el.remove());
  return copy.textContent ?? '';
};

beforeEach(() => {
  sendEvent.mockClear();
  push.mockClear();
  rowsProps.length = 0;
  query = {};
  landing = { isLanding: false, isLoading: false };
  cookies = { terminal_id: 'terminal-1' };
  storeCity = { id: '-1', en_slug: 'ir', name: 'همه شهرها', is_aroundme: false };
  geoLocation = undefined;
});

describe('DR-56 nationwide: which address is which landing', () => {
  it('all Iran without turn_type is the general landing, on /s/ and on /s/ir/ (the API calls neither a landing)', () => {
    expect(landingTemplate({ params: undefined, query: {}, isLanding: false })).toBe('general_ir');
    expect(landingTemplate({ params: [], query: {}, isLanding: false })).toBe('general_ir');
    expect(landingTemplate({ params: ['ir'], query: {}, isLanding: false })).toBe('general_ir');
    // the landing's own origin, the preview links and campaign tags change nothing
    expect(
      landingTemplate({
        params: undefined,
        query: { ref: 'search_landing', lb: 'x', lp: '1', dr56: '1', utm_source: 'g' },
        isLanding: false,
      }),
    ).toBe('general_ir');
  });

  it('all Iran online is the online landing when the API says it is one', () => {
    expect(landingTemplate({ params: ['ir'], query: { turn_type: 'consult' }, isLanding: true })).toBe('consult_ir');
    expect(landingTemplate({ params: undefined, query: { turn_type: 'consult' }, isLanding: true })).toBe('consult_ir');
    expect(landingTemplate({ params: undefined, query: { turn_type: 'consult', sortBy: 'x' }, isLanding: false })).toBeNull();
  });

  it('a list of all Iran (text, sort, filter, location) is not a landing', () => {
    ['text', 'sortBy', 'result_type', 'lat', 'freeturn', 'page'].forEach(key =>
      expect([key, landingTemplate({ params: undefined, query: { [key]: '1' }, isLanding: false })]).toEqual([key, null]),
    );
  });

  it('a saved city (or «اطراف من») never gets the nationwide landing, a city landing is unchanged', () => {
    expect(landingTemplate({ params: undefined, query: {}, isLanding: false, savedCity: true })).toBeNull();
    expect(landingTemplate({ params: undefined, query: { turn_type: 'consult' }, isLanding: true, savedCity: true })).toBeNull();
    expect(landingTemplate({ params: ['tehran'], query: {}, isLanding: true, savedCity: true })).toBe('presence_city');
    expect(landingTemplate({ params: ['tehran'], query: { turn_type: 'consult' }, isLanding: true })).toBe('consult_city');
    expect(landingTemplate({ params: ['tehran'], query: {}, isLanding: false })).toBeNull();
    expect(landingTemplate({ params: ['tehran', 'dermatology'], query: {}, isLanding: false })).toBeNull();
  });

  it('the general landing offers no hospitals, neighbourhoods, services or in-person city rows, and a city box', () => {
    const blocks = landingBlocks(false, true);
    ['hospitals', 'areas', 'services_paraclinic', 'services_diagnostic', 'services_treatment', 'recommended_gp', 'categories'].forEach(id =>
      expect(blocks).not.toContain(id),
    );
    ['quality_good_behave', 'quality_popular', 'quality_least_wait'].forEach(id => expect(blocks).not.toContain(id));
    expect(blocks.slice(0, 5)).toEqual(['quick_actions', 'trust', 'cities', 'symptom', 'specialties']);
    expect(blocks).toEqual(
      expect.arrayContaining(['online_top', 'online_psychologist', 'online_gp', 'random_specialty', 'bookmarks', 'doctor_signup']),
    );
    expect(blockPosition(false, 'cities', true)).toBe(3);
    // all Iran online offers what a city's online landing offers
    expect(landingBlocks(true, true)).toEqual(landingBlocks(true));
    // and the city landings are unchanged
    expect(landingBlocks(false)).toContain('hospitals');
    expect(landingBlocks(false)).not.toContain('cities');
  });
});

describe('DR-56 nationwide general landing (/s/)', () => {
  it('shows the blocks on /s/ and /s/ir/, events tagged general_ir and city ir', async () => {
    for (const params of [undefined, ['ir']]) {
      sendEvent.mockClear();
      query = params ? { params } : {};
      const { LandingV0Top } = load();
      const { unmount } = render(<LandingV0Top />);
      await screen.findByTestId('landing-v0');
      await waitFor(() => expect(views()).toHaveLength(1));
      expect(views()[0].event).toMatchObject({ variant: 'v0', template: 'general_ir', city: 'ir' });
      expect(views()[0].event.blocks).toEqual(landingBlocks(false, true));
      unmount();
    }
  });

  it('online visit first, in person asks for the city, no hospitals button; trust line, then the cities, then symptoms', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    const top = await screen.findByTestId('landing-v0');
    const first = screen.getAllByRole('link')[0];
    expect(first.textContent).toContain('ویزیت آنلاین');
    expect(url(first).pathname).toBe('/s/');
    expect(url(first).searchParams.get('turn_type')).toBe('consult');
    expect(screen.queryByText('بیمارستان و کلینیک‌ها')).toBeNull();
    expect(screen.queryByText('نوبت امروز')).toBeNull();
    expect(orderOf(top)).toEqual(['landing-trust', 'landing-cities', 'landing-symptoms', 'landing-specialties', 'landing-rows']);
    // general: the nationwide figure of who is active, not the online count (owner, 2026-10-31)
    expect(screen.getByTestId('landing-trust').getAttribute('data-kind')).toBe('active');
    // no service boxes on all Iran
    expect(screen.queryByTestId('landing-services-paraclinic')).toBeNull();
  });

  it('«نوبت حضوری» opens the city list (largest capitals first, then every city), each to its own city landing', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    expect(screen.queryByTestId('landing-cities-all')).toBeNull();
    fireEvent.click(screen.getByTestId('landing-city-action'));
    const sheet = await screen.findByTestId('landing-cities-all');
    const chips = within(sheet).getAllByRole('link');
    expect(chips[0].textContent).toBe('تهران');
    expect(url(chips[0]).pathname).toBe('/s/tehran/');
    expect(url(chips[0]).searchParams.get('lb')).toBe('cities');
    // the capitals, then the other cities of the table, by name, each once
    expect(chips.map(c => c.textContent)).toEqual([...LANDING_CITIES.map(c => c.name), 'آب بر', 'اردستان', 'اردکان']);
    const click = sendEvent.mock.calls.map(c => c[0]).find(e => e.type === 'landing_item_click')!;
    expect(click.event).toMatchObject({ block_id: 'quick_actions', item_id: 'presence', template: 'general_ir' });
    // the box's own strip on the page links the same way
    const strip = within(screen.getByTestId('landing-cities'))
      .getAllByRole('link')
      .filter(a => !sheet.contains(a));
    expect(url(strip[0]).pathname).toBe('/s/tehran/');
  });

  it('links each specialty to its all-Iran page /s/ir/exp-<slug>/ (no turn_type), the rest by text on /s/', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const tiles = within(screen.getByTestId('landing-specialties')).getAllByRole('link');
    const ortho = tiles.find(t => t.textContent === 'ارتوپد')!;
    expect(url(ortho).pathname).toBe('/s/ir/exp-orthopedics/');
    expect(url(ortho).searchParams.get('turn_type')).toBeNull();
    const childEndo = tiles.find(t => t.textContent === 'غدد کودکان')!;
    expect(url(childEndo).pathname).toBe('/s/');
    expect(url(childEndo).searchParams.get('text')).toBe('دکتر غدد کودکان');
    const symptom = within(screen.getByTestId('landing-symptoms')).getAllByRole('link')[0];
    expect(url(symptom).pathname).toBe('/s/');
    expect(url(symptom).searchParams.get('turn_type')).toBeNull();
  });

  it('names no city: no «تهران», no «در …», and the rows get no city name and the all-Iran route', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    const top = await screen.findByTestId('landing-v0');
    expect(textWithoutCities(top)).not.toContain('تهران');
    expect(rowsProps[rowsProps.length - 1]).toMatchObject({ national: true, citySlug: 'ir', cityName: '', isConsult: false });
  });

  it('stays off for a visitor with a saved city (cookie or store) or «اطراف من», without any event', async () => {
    for (const setup of [
      () => (cookies = { ...cookies, 'new-city': '{"en_slug":"tehran"}' }),
      () => (storeCity = { id: '1', en_slug: 'tehran', name: 'تهران' }),
      () => (storeCity = { id: '-1', en_slug: 'ir', name: 'همه شهرها', is_aroundme: true }),
      () => (geoLocation = { lat: 35.7, lon: 51.4 }),
    ]) {
      cookies = { terminal_id: 'terminal-1' };
      storeCity = { id: '-1', en_slug: 'ir', name: 'همه شهرها', is_aroundme: false };
      geoLocation = undefined;
      sendEvent.mockClear();
      setup();
      const { LandingV0Top } = load();
      const { container, unmount } = render(<LandingV0Top />);
      await new Promise(r => setTimeout(r, 20));
      expect(container.innerHTML).toBe('');
      expect(sendEvent).not.toHaveBeenCalled();
      unmount();
    }
  });

  it('is not on an all-Iran list (a text search, a sort)', async () => {
    query = { text: 'دیسک کمر' };
    const { LandingV0Top } = load();
    const { container } = render(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
  });

  it('the sign-up banner is there too, tagged general_ir', async () => {
    const { LandingV0Bottom } = load();
    render(<LandingV0Bottom />);
    await screen.findByTestId('landing-doctor-signup');
    fireEvent.click(screen.getByText('همکاری با پذیرش۲۴'));
    const click = sendEvent.mock.calls.map(c => c[0]).find(e => e.type === 'landing_item_click')!;
    expect(click.event).toMatchObject({ template: 'general_ir', city: 'ir', block_id: 'doctor_signup' });
  });
});

describe('DR-56 nationwide online landing (/s/ir/?turn_type=consult)', () => {
  beforeEach(() => {
    query = { turn_type: 'consult' };
    landing = { isLanding: true, isLoading: false };
  });

  it('shows the online landing, tagged consult_ir and city ir, trust line first', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    const top = await screen.findByTestId('landing-v0');
    await waitFor(() => expect(views()).toHaveLength(1));
    expect(views()[0].event).toMatchObject({ variant: 'v0', template: 'consult_ir', city: 'ir', turn_type: 'consult' });
    expect(orderOf(top)).toEqual(['landing-trust', 'landing-symptoms', 'landing-specialties', 'landing-rows']);
    expect(screen.getByTestId('landing-trust').getAttribute('data-kind')).toBe('online');
    expect(screen.queryByTestId('landing-cities')).toBeNull();
  });

  it('names no city anywhere, and the rows are all Iran', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    const top = await screen.findByTestId('landing-v0');
    expect(top.textContent).not.toContain('تهران');
    expect(rowsProps[rowsProps.length - 1]).toMatchObject({ national: true, citySlug: 'ir', cityName: '', isConsult: true });
  });

  it('keeps every link online, specialties on /s/ir/exp-<slug>/?turn_type=consult', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const ortho = within(screen.getByTestId('landing-specialties'))
      .getAllByRole('link')
      .find(t => t.textContent === 'ارتوپد')!;
    expect(url(ortho).pathname).toBe('/s/ir/exp-orthopedics/');
    expect(url(ortho).searchParams.get('turn_type')).toBe('consult');
    within(screen.getByTestId('landing-symptoms'))
      .getAllByRole('link')
      .forEach(a => {
        expect(url(a).pathname).toBe('/s/');
        expect(url(a).searchParams.get('turn_type')).toBe('consult');
      });
  });

  it('«نوبت حضوری» asks for the city instead of opening the list of all Iran', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    expect(screen.getAllByRole('link').some(a => a.textContent?.includes('نوبت حضوری'))).toBe(false);
    fireEvent.click(screen.getByTestId('landing-city-action'));
    const sheet = await screen.findByTestId('landing-cities-all');
    const tehran = within(sheet).getAllByRole('link')[0];
    expect(url(tehran).pathname).toBe('/s/tehran/');
    expect(url(tehran).searchParams.get('turn_type')).toBeNull();
    fireEvent.click(tehran);
    const click = sendEvent.mock.calls
      .map(c => c[0])
      .filter(e => e.type === 'landing_item_click')
      .pop()!;
    expect(click.event).toMatchObject({ block_id: 'cities', item_id: 'tehran', via: 'quick_actions', template: 'consult_ir' });
  });

  it('stays off when the visitor has a saved city (the page sends them to their city’s online landing)', async () => {
    cookies = { ...cookies, 'new-city': '{"en_slug":"tehran"}' };
    const { LandingV0Top } = load();
    const { container } = render(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
    expect(sendEvent).not.toHaveBeenCalled();
  });
});

describe('DR-56 nationwide city sheet (review 2026-10-31)', () => {
  it('never opens by itself when the landing is drawn again (online → general after the sheet was used)', async () => {
    query = { turn_type: 'consult' };
    landing = { isLanding: true, isLoading: false };
    const { LandingV0Top } = load();
    const r = render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    fireEvent.click(screen.getByTestId('landing-city-action'));
    const sheet = await screen.findByTestId('landing-cities-all');
    fireEvent.click(within(sheet).getAllByRole('link')[0]);
    await waitFor(() => expect(screen.queryByTestId('landing-cities-all')).toBeNull());
    // the visitor switches to in person: /s/
    query = {};
    landing = { isLanding: false, isLoading: true };
    r.rerender(<LandingV0Top />);
    landing = { isLanding: false, isLoading: false };
    r.rerender(<LandingV0Top />);
    await screen.findByTestId('landing-cities');
    await new Promise(res => setTimeout(res, 50));
    expect(screen.queryByTestId('landing-cities-all')).toBeNull();
  });

  it('on the general landing tells a city picked from «نوبت حضوری» from one picked under «مشاهده همه»', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const cityClicks = () =>
      sendEvent.mock.calls
        .map(c => c[0])
        .filter(e => e.type === 'landing_item_click' && e.event.block_id === 'cities')
        .map(e => e.event.via);
    fireEvent.click(screen.getByTestId('landing-city-action'));
    fireEvent.click(within(await screen.findByTestId('landing-cities-all')).getAllByRole('link')[1]);
    await waitFor(() => expect(screen.queryByTestId('landing-cities-all')).toBeNull());
    fireEvent.click(within(screen.getByTestId('landing-cities')).getByTestId('landing-see-all'));
    fireEvent.click(within(await screen.findByTestId('landing-cities-all')).getAllByRole('link')[2]);
    expect(cityClicks()).toEqual(['quick_actions', 'all']);
  });

  it('keeps Google’s own link tags neutral (an organic visit is still the landing)', () => {
    ['srsltid', 'gad_source', 'gbraid', 'wbraid', '_gl'].forEach(key =>
      expect([key, landingTemplate({ params: undefined, query: { [key]: 'x' }, isLanding: false })]).toEqual([key, 'general_ir']),
    );
  });

  it('lists a city whose site slug has a letter outside a–z (اردستان = ardestān), its link encoded', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    fireEvent.click(screen.getByTestId('landing-city-action'));
    const ardestan = within(await screen.findByTestId('landing-cities-all'))
      .getAllByRole('link')
      .find(a => a.textContent === 'اردستان')!;
    expect(ardestan.getAttribute('href')!.startsWith(`/s/${encodeURIComponent('ardestān')}/?`)).toBe(true);
  });
});
