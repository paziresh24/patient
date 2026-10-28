import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LandingRows } from './landingRows';

const sendEvent = jest.fn();
const calls: { route: string; query: Record<string, string> }[] = [];
let responder: (route: string, query: Record<string, string>) => any;

let user: { isLogin: boolean; pending?: boolean; info: { id?: string } } = { isLogin: true, info: { id: 'u1' } };
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (pick: (s: unknown) => unknown) => pick(user) }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));
jest.mock('@/common/apis/services/search/search', () => ({
  search: async ({ route, query }: { route: string; query: Record<string, string> }) => {
    calls.push({ route, query });
    return responder(route, query);
  },
}));
jest.mock('.plasmic/ProductCard', () => ({ __esModule: true, default: (p: any) => <a href={p.url?.href}>{p.title}</a> }));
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
jest.mock('@/common/components/atom/modal', () => ({ __esModule: true, default: ({ isOpen, children }: any) => (isOpen ? <div>{children}</div> : null) }));
jest.mock('next/link', () => ({ __esModule: true, default: ({ href, children, onClick, className }: any) => <a href={href} onClick={onClick} className={className}>{children}</a> }));

const doc = (id: string, exp: string, badges: string[] = [], extra: Record<string, unknown> = {}) => ({
  id,
  title: `دکتر ${id}`,
  display_expertise: exp,
  url: `/dr/${id}/`,
  badges: badges.map(title => ({ title })),
  ...extra,
});
const page = (result: any[], extra: Record<string, unknown> = {}) => ({ search: { result, total: result.length }, ...extra });

const ctx = { variant: 'v0' as const, template: 'presence_city', city: 'tehran' };
const categories = [
  { title: 'پوست و مو تهران', url: '/s/tehran/dermatology/', count: 900 },
  { title: 'قلب و عروق تهران', url: '/s/tehran/cardiovascular/', count: 1800 },
  { title: 'کرونا ویروس تهران', url: '/s/tehran/corona-virus/', count: 3228 },
];

const renderRows = (props: Partial<Parameters<typeof LandingRows>[0]> = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = () => (
    <QueryClientProvider client={client}>
      <LandingRows citySlug="tehran" cityName="تهران" isConsult={false} categories={categories} ctx={ctx} {...props} />
    </QueryClientProvider>
  );
  const rendered = render(ui());
  return { ...rendered, again: () => rendered.rerender(ui()) };
};

const defaultResponder = (route: string, query: Record<string, string>) => {
  if (route === 'tehran/doctor') return page([doc('g1', 'پزشک عمومی', ['قبلاً نوبت گرفته‌اید']), doc('x9', 'متخصص قلب')]);
  if (route === 'tehran/general-practitioner')
    return page([doc('g1', 'پزشک عمومی', ['منتخب پذیرش24']), doc('g2', 'پزشک عمومی', ['منتخب پذیرش24']), doc('g3', 'پزشک عمومی', ['منتخب پذیرش24']), doc('g4', 'پزشک عمومی')]);
  if (route === 'tehran/psychology')
    return page([doc('s1', 'کارشناس گفتاردرمانی, کارشناس روانشناسی', ['منتخب پذیرش24']), doc('p1', 'کارشناس ارشد روانشناسی', ['منتخب پذیرش24']), doc('p2', 'کارشناس مشاوره')]);
  if (route === 'tehran' && query.result_type) return page([{ id: 'c1', title: 'بیمارستان یک', url: '/center/c1/', display_address: 'تهران، ونک' }]);
  if (route === 'tehran') return page([doc('g2', 'پزشک عمومی'), doc('q1', 'پزشک عمومی'), doc('q2', 'پزشک عمومی'), doc('q3', 'متخصص قلب')]);
  if (route === 'tehran/cardiovascular')
    return page([], { filters: [{ name: 'area', items: [{ title: 'ونک', value: 'vanak', count: 12, href: '/s/tehran/cardiovascular/vanak/?limit=1&ref=search_landing' }, { title: 'بد', value: 'BAD SLUG', count: 1 }] }] });
  return page([]);
};

beforeEach(() => {
  user = { isLogin: true, info: { id: 'u1' } };
  calls.length = 0;
  sendEvent.mockClear();
  responder = defaultResponder;
});

const rowNames = (id: string) => within(screen.getByTestId(`landing-row-${id}`)).queryAllByTestId('landing-row-card').map(c => c.textContent);

describe('DR-56 rows on the in-person landing', () => {
  it('shows the visitor their own doctors only from personal cards, first, and does not repeat them below', async () => {
    renderRows();
    await screen.findByTestId('landing-row-your_doctors');
    expect(rowNames('your_doctors')).toEqual(['دکتر g1']);
    await screen.findByTestId('landing-row-recommended_gp');
    // g1 is the visitor's own: two «منتخب» left (< 3), so the plain row, named after the city, with g4 too
    expect(screen.getByTestId('landing-row-recommended_gp').textContent).toContain('پزشکان عمومی تهران');
    expect(rowNames('recommended_gp')).toEqual(['دکتر g2', 'دکتر g3', 'دکتر g4']);
  });

  it('keeps «منتخب» when three are still left after the visitor’s own doctors', async () => {
    user = { isLogin: false, info: {} };
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    expect(screen.getByTestId('landing-row-recommended_gp').textContent).toContain('منتخب');
    expect(rowNames('recommended_gp')).toEqual(['دکتر g1', 'دکتر g2', 'دکتر g3']);
  });

  it('never asks for the personal list when signed out, and keys it by the user (a shared device)', async () => {
    user = { isLogin: false, info: {} };
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    expect(calls.some(c => c.route === 'tehran/doctor')).toBe(false);
    expect(screen.queryByTestId('landing-row-your_doctors')).toBeNull();
  });

  it('puts the first row that has cards in the reserved room (an empty first row leaves no blank gap)', async () => {
    user = { isLogin: false, info: {} };
    responder = (route, q) => (route === 'tehran/general-practitioner' ? page([]) : defaultResponder(route, q));
    renderRows();
    const first = await screen.findByTestId('landing-rows-first');
    await waitFor(() => expect(within(first).queryByTestId('landing-row-recommended_psychologist')).not.toBeNull());
  });

  it('draws nothing in the reserved room until it is known whether the visitor is signed in', async () => {
    user = { isLogin: false, pending: true, info: {} };
    renderRows();
    await waitFor(() => expect(calls.some(c => c.route === 'tehran/general-practitioner')).toBe(true));
    await new Promise(r => setTimeout(r, 50));
    expect(within(screen.getByTestId('landing-rows-first')).queryAllByTestId('landing-row-card')).toHaveLength(0);
  });

  it('keeps the drawn rows in place when a sign-in starts later and never finishes (One Tap, header login)', async () => {
    user = { isLogin: false, pending: false, info: {} };
    const { again } = renderRows();
    const row = await screen.findByTestId('landing-row-recommended_gp');
    user = { isLogin: false, pending: true, info: {} };
    again();
    expect(screen.getByTestId('landing-row-recommended_gp')).toBe(row);
    expect(within(screen.getByTestId('landing-rows-first')).queryAllByTestId('landing-row-card').length).toBeGreaterThan(0);
  });

  it('hides «پزشکان شما» from a visitor without history', async () => {
    responder = (route, q) => (route === 'tehran/doctor' ? page([doc('x1', 'متخصص قلب')]) : defaultResponder(route, q));
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    expect(screen.queryByTestId('landing-row-your_doctors')).toBeNull();
  });

  it('keeps only «منتخب» psychologists, never the speech therapist, and names a small city plainly when «منتخب» is too few', async () => {
    renderRows();
    await screen.findByTestId('landing-row-recommended_psychologist');
    // only one recommended psychologist (< 3): the plain row of psychologists, titled with the city
    const row = screen.getByTestId('landing-row-recommended_psychologist');
    expect(row.textContent).toContain('روانشناسان تهران');
    expect(row.textContent).not.toContain('منتخب');
    expect(rowNames('recommended_psychologist')).toEqual(['دکتر p1', 'دکتر p2']);
  });

  it('keeps one doctor per specialty in the patients’ choice row and switches its request with the tab', async () => {
    renderRows();
    await waitFor(() => expect(rowNames('quality').length).toBeGreaterThan(0));
    expect(rowNames('quality')).toEqual(['دکتر q1', 'دکتر q3']);
    fireEvent.click(screen.getByText('محبوب'));
    await waitFor(() => expect(calls.some(c => c.route === 'tehran' && c.query.popular_doctor === 'true')).toBe(true));
  });

  it('lists hospitals and sends every request and link with the landing origin', async () => {
    renderRows();
    await screen.findByTestId('landing-row-hospitals');
    expect(screen.getByText('بیمارستان یک').closest('a')!.getAttribute('href')).toBe('/center/c1/');
    expect(calls.every(c => c.query.ref === 'search_landing')).toBe(true);
    screen.getAllByText('همه').forEach(a => {
      const url = new URL(a.closest('a')!.getAttribute('href')!, 'https://x');
      expect(url.searchParams.get('ref')).toBe('search_landing');
      expect(url.searchParams.get('lb')).toBeTruthy();
    });
  });

  it('neighbourhoods: specialty first, then only the areas that specialty has (no 404 pairs, no bad slug)', async () => {
    renderRows();
    const row = await screen.findByTestId('landing-row-areas');
    // largest specialty first, without the city name (the page is the city's), and no «کرونا ویروس»
    const chips = Array.from(row.querySelectorAll('div.flex-wrap > *')).map(c => c.textContent);
    expect(chips).toEqual(['قلب و عروق', 'پوست و مو']);
    fireEvent.click(within(row).getByText('قلب و عروق'));
    const list = await screen.findByTestId('landing-areas-list');
    await within(list).findByText('ونک');
    const links = within(list).getAllByRole('link');
    expect(links).toHaveLength(1);
    const url = new URL(links[0].getAttribute('href')!, 'https://x');
    expect(url.pathname).toBe('/s/tehran/cardiovascular/vanak/');
    expect(url.searchParams.get('ref')).toBe('search_landing');
  });

  it('tags every click with the arm and the row', async () => {
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    fireEvent.click(screen.getByText('دکتر g2'));
    const ev = sendEvent.mock.calls.map(c => c[0]).find(e => e.type === 'landing_item_click')!;
    expect(ev.event).toMatchObject({ variant: 'v0', template: 'presence_city', item_type: 'doctor', item_id: 'g2', target_url: '/dr/g2/' });
  });

  it('gives every block one fixed position, whatever loads first', async () => {
    // every block is on screen at once: each must still send one impression, at its own fixed place
    (window as any).IntersectionObserver = class {
      constructor(private cb: (e: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.cb([{ isIntersecting: true }]);
      }
      disconnect() {}
    };
    renderRows();
    await screen.findByTestId('landing-row-areas');
    await new Promise(r => setTimeout(r, 1200));
    const impressions = sendEvent.mock.calls.map(c => c[0]).filter(e => e.type === 'landing_block_impression');
    const byBlock: Record<string, number[]> = {};
    impressions.forEach(e => (byBlock[e.event.block_id] = [...(byBlock[e.event.block_id] ?? []), e.event.position]));
    Object.values(byBlock).forEach(positions => expect(positions).toHaveLength(1));
    expect(byBlock.quality).toEqual([7]);
  });
});

describe('DR-56 trust strip', () => {
  it('claims only the platform-wide online count the API returns (a city total widens small cities)', async () => {
    responder = (route, q) => (route === 'ir' && q.turn_type === 'consult' ? { search: { result: [], total: 15080 } } : defaultResponder(route, q));
    renderRows();
    const strip = await screen.findByTestId('landing-trust');
    expect(strip.textContent).toBe('۱۵٬۰۸۰ پزشک و درمانگر با ویزیت آنلاین در پذیرش۲۴');
    expect(strip.textContent).not.toContain('تهران');
  });

  it('shows nothing when the count is missing (no made-up number)', async () => {
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    expect(screen.queryByTestId('landing-trust')).toBeNull();
  });
});

describe('DR-56 rows on the online landing', () => {
  it('asks every row for online visits and has no hospitals or neighbourhoods', async () => {
    responder = (route, q) => page([doc(`${route}-${q.sortBy ?? ''}`, 'پزشک عمومی'), doc(`${route}-2`, 'کارشناس ارشد روانشناسی')]);
    renderRows({ isConsult: true, ctx: { ...ctx, template: 'consult_city' } });
    await screen.findByTestId('landing-row-online_now');
    expect(calls.length).toBeGreaterThan(3);
    expect(calls.every(c => c.query.turn_type === 'consult')).toBe(true);
    expect(screen.queryByTestId('landing-row-hospitals')).toBeNull();
    expect(screen.queryByTestId('landing-row-areas')).toBeNull();
  });
});
