import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Areas, LandingRows, TrustLine } from './landingRows';
import { blockPosition, landingBlocks, TRUST_ACTIVE } from './landingContent';
import { __resetDoctorCardLiveFlag, __resetDoctorCardV2Flag } from '@/modules/search/components/productCard/doctorCardV2/config';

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
let bookmarks: any[] = [];
const bookmarkCalls = jest.fn();
jest.mock('@/common/apis/services/bookmarks/getBookmarksList', () => ({
  getBookmarksList: async () => {
    bookmarkCalls();
    return { data: { result: bookmarks } };
  },
}));
jest.mock('@/modules/patient/views/bookmarksList', () => ({
  BookmarkDoctorInfo: ({ item }: any) => <span>{`${item.name} ${item.family}`}</span>,
}));
jest.mock('@/common/utils/onlineVisitPriceWithVat', () => ({ useOnlineVisitPriceWithVat: () => false }));
jest.mock('@/modules/corporate/rollout', () => ({ useCorporateMember: () => null }));
jest.mock('@/modules/corporate/livePrices', () => ({ corporateCardPrice: (label: unknown) => label }));
jest.mock('@/modules/search/components/productCard/onlineVisitPrice', () => ({
  onlineVisitPriceLabel: (item: any) =>
    item?.consult_services?.[0]?.free_price ? `ویزیت آنلاین: ${item.consult_services[0].free_price}` : '',
}));
jest.mock('.plasmic/ProductCard', () => ({
  __esModule: true,
  default: (p: any) => (
    <a
      href={p.url?.destination}
      data-badges={(p.badges ?? []).map((b: any) => b.title).join('|')}
      data-actions={(p.actionButtons ?? []).map((b: any) => `${b.title}${b.outline ? '(outline)' : ''}`).join('|')}
      data-price={p.price ?? ''}
      data-address={p.address ?? ''}
      data-design={p.cardDesign ?? ''}
      data-slug={p.slug ?? ''}
    >
      {p.title}
    </a>
  ),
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
  default: ({ isOpen, children }: any) => (isOpen ? <div>{children}</div> : null),
}));
const routerPush = jest.fn();
jest.mock('next/router', () => ({ useRouter: () => ({ push: routerPush }) }));
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, onClick, className }: any) => (
    <a href={href} onClick={onClick} className={className}>
      {children}
    </a>
  ),
}));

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
  if (route === 'tehran/doctor')
    return page([doc('g1', 'پزشک عمومی', ['قبلاً نوبت گرفته‌اید'], { display_address: 'تهران,تهران، ونک' }), doc('x9', 'متخصص قلب')]);
  if (route === 'tehran' && query.text === 'پزشک عمومی')
    return page([
      // the text search also brings specialists (Mashhad 2026-10-29: «متخصص کودکان» among «پزشک عمومی»)
      doc('k1', 'متخصص کودکان', ['منتخب پذیرش24']),
      doc('g1', 'پزشک عمومی', ['منتخب پذیرش24']),
      doc('g2', 'پزشک عمومی', ['منتخب پذیرش24', 'خوش برخورد'], {
        // the no-text route sends both filled, booking first (live Tehran 2026-10-29)
        actions: [
          { title: 'نوبت‌دهی', url: '/dr/g2/', outline: false },
          { title: 'ویزیت آنلاین', url: '/factor/v2/g2', outline: false },
        ],
        consult_services: [{ free_price: '1500000' }],
      }),
      doc('g3', 'پزشک عمومی', ['منتخب پذیرش24']),
      doc('g4', 'پزشک عمومی'),
    ]);
  if (route === 'tehran' && query.text === 'روانشناس')
    return page([
      doc('s1', 'کارشناس گفتاردرمانی, کارشناس روانشناسی', ['منتخب پذیرش24']),
      doc('p1', 'کارشناس ارشد روانشناسی', ['منتخب پذیرش24']),
      doc('p2', 'کارشناس مشاوره'),
    ]);
  if (route === 'tehran' && query.result_type)
    return page([
      // the API opens with an office of a few thousand visits (Mashhad, 2026-10-29) and lists the platform's own pages
      { id: 'o1', title: 'مطب دکتر یک', url: '/center/o1/', view: '3K' },
      { id: 'c2', title: 'کلینیک دو', url: '/center/c2/', view: '120K' },
      { id: 'p24', title: 'پشتیبانی پذیرش24', url: '/center/p24/', view: '900K' },
      { id: 'c1', title: 'بیمارستان یک', url: '/center/c1/', display_address: 'تهران، ونک', view: '1204K' },
    ]);
  if (route === 'tehran') return page([doc('g2', 'پزشک عمومی'), doc('q1', 'پزشک عمومی'), doc('q2', 'پزشک عمومی'), doc('q3', 'متخصص قلب')]);
  if (route === 'tehran/cardiovascular')
    return page([], {
      filters: [
        {
          name: 'area',
          items: [
            { title: 'ونک', value: 'vanak', count: 12, href: '/s/tehran/cardiovascular/vanak/?limit=1&ref=search_landing' },
            { title: 'بد', value: 'BAD SLUG', count: 1 },
          ],
        },
      ],
    });
  if (route === 'tehran/dermatology')
    return page([], {
      filters: [
        {
          name: 'area',
          items: [
            { title: 'ونک', value: 'vanak', count: 3 },
            { title: 'تجریش', value: 'tajrish', count: 20 },
          ],
        },
      ],
    });
  return page([]);
};

beforeEach(() => {
  user = { isLogin: true, info: { id: 'u1' } };
  bookmarks = [];
  bookmarkCalls.mockClear();
  window.sessionStorage.clear();
  calls.length = 0;
  sendEvent.mockClear();
  responder = defaultResponder;
});

const rowNames = (id: string) =>
  within(screen.getByTestId(`landing-row-${id}`))
    .queryAllByTestId('landing-row-card')
    .map(c => c.textContent);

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
    responder = (route, q) => (route === 'tehran' && q.text === 'پزشک عمومی' ? page([]) : defaultResponder(route, q));
    renderRows();
    const first = await screen.findByTestId('landing-rows-first');
    await waitFor(() => expect(within(first).queryByTestId('landing-row-recommended_psychologist')).not.toBeNull());
  });

  it('draws nothing in the reserved room until it is known whether the visitor is signed in', async () => {
    user = { isLogin: false, pending: true, info: {} };
    renderRows();
    await waitFor(() => expect(calls.some(c => c.route === 'tehran' && c.query.text === 'پزشک عمومی')).toBe(true));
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

  it('shows «منتخب بیماران»: one doctor per most wanted specialty, drawn from its first three, cards without badges', async () => {
    const { presenceSpecialties } = jest.requireActual('./landingContent');
    const mains = presenceSpecialties.filter((sp: { slug?: string }) => sp.slug).slice(0, 8);
    // each specialty has its own top three: s<i>a, s<i>b, s<i>c
    responder = (route, q) => {
      const at = mains.findIndex((sp: { text: string }) => sp.text === q.text);
      return route === 'tehran' && q.limit === '3' && at >= 0
        ? page(['a', 'b', 'c'].map(x => doc(`s${at}${x}`, 'متخصص', ['خوش برخورد'])))
        : defaultResponder(route, q);
    };
    window.sessionStorage.clear();
    const random = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    renderRows();
    await waitFor(() => expect(rowNames('patients_pick')).toHaveLength(8));
    random.mockRestore();
    // the middle one of each specialty's three
    expect(rowNames('patients_pick')).toEqual(mains.map((_: unknown, i: number) => `دکتر s${i}b`));
    const row = screen.getByTestId('landing-row-patients_pick');
    expect(row.textContent).toContain('منتخب بیماران');
    expect(screen.getByText('دکتر s0b').getAttribute('data-badges')).toBe('');
    // small requests (three doctors), and the three hidden quality rows are never asked for
    expect(calls.filter(c => c.query.limit === '3')).toHaveLength(8);
    expect(calls.some(c => c.query.good_behave_doctor || c.query.popular_doctor || c.query.less_waiting_time_doctor)).toBe(false);
    // the draw is kept for the tab: Back finds the same doctors
    cleanup();
    const other = jest.spyOn(Math, 'random').mockReturnValue(0);
    renderRows();
    await waitFor(() => expect(rowNames('patients_pick')).toHaveLength(8));
    other.mockRestore();
    expect(rowNames('patients_pick')).toEqual(mains.map((_: unknown, i: number) => `دکتر s${i}b`));
  });

  it('asks for «منتخب بیماران» only when the row is about to be seen', async () => {
    (window as any).IntersectionObserver = class {
      observe() {}
      disconnect() {}
    };
    try {
      renderRows();
      await screen.findByTestId('landing-row-recommended_gp');
      expect(calls.some(c => c.query.limit === '3')).toBe(false);
    } finally {
      delete (window as any).IntersectionObserver;
    }
  });

  it('lists hospitals and sends every request and link with the landing origin', async () => {
    renderRows();
    await screen.findByTestId('landing-row-hospitals');
    expect(screen.getByText('بیمارستان یک').closest('a')!.getAttribute('href')).toBe('/center/c1/');
    expect(calls.every(c => c.query.ref === 'search_landing')).toBe(true);
    // the most visited real hospitals and clinics first: no office, no platform page
    const names = within(screen.getByTestId('landing-row-hospitals'))
      .getAllByRole('link')
      .map(a => a.textContent)
      .filter(t => !t!.includes('مشاهده'));
    expect(names.map(n => n!.replace(/تهران، ونک$/, ''))).toEqual(['بیمارستان یک', 'کلینیک دو']);
    screen.getAllByText('مشاهده همه').forEach(a => {
      const url = new URL(a.closest('a')!.getAttribute('href')!, 'https://x');
      expect(url.searchParams.get('ref')).toBe('search_landing');
      expect(url.searchParams.get('lb')).toBeTruthy();
    });
  });

  it('neighbourhoods first, then only the specialties that really have doctors there (no 404 pairs, no bad slug)', async () => {
    renderRows();
    const row = await screen.findByTestId('landing-row-areas');
    // neighbourhoods by doctors over the largest specialties (ونک 12+3, تجریش 20), never a bad slug
    await waitFor(() => expect(within(row).queryByText('تجریش')).not.toBeNull());
    const chips = Array.from(row.querySelectorAll('[data-testid="landing-scroller"] > *')).map(c => c.textContent);
    expect(chips).toEqual(['تجریش', 'ونک']);
    fireEvent.click(within(row).getByText('ونک'));
    const list = await screen.findByTestId('landing-areas-list');
    await within(list).findByText('قلب و عروق');
    const links = within(list).getAllByRole('link');
    expect(links.map(l => new URL(l.getAttribute('href')!, 'https://x').pathname)).toEqual([
      '/s/tehran/cardiovascular/vanak/',
      '/s/tehran/dermatology/vanak/',
    ]);
    expect(new URL(links[0].getAttribute('href')!, 'https://x').searchParams.get('ref')).toBe('search_landing');
    // a neighbourhood only one specialty has lists only that one
    fireEvent.click(within(row).getByText('تجریش'));
    await waitFor(() => expect(within(screen.getByTestId('landing-areas-list')).getAllByRole('link')).toHaveLength(1));
  });

  it('a GP row shows GPs only, and a row that fell back to the plain title keeps the «منتخب» badge', async () => {
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    expect(rowNames('recommended_gp')).not.toContain('دکتر k1');
    // the visitor's own g1 leaves two «منتخب» (< 3): the plain row, where g2 still says «منتخب»
    expect(screen.getByTestId('landing-row-recommended_gp').textContent).toContain('پزشکان عمومی تهران');
    expect(screen.getByText('دکتر g2').getAttribute('data-badges')).toContain('منتخب');
  });

  it('asks for the neighbourhoods only when their box is about to be seen', async () => {
    let fire: (() => void) | undefined;
    (window as any).IntersectionObserver = class {
      constructor(private cb: (e: { isIntersecting: boolean }[]) => void) {}
      observe(node: Element) {
        if ((node as HTMLElement).dataset.testid === 'landing-areas-pending') fire = () => this.cb([{ isIntersecting: true }]);
      }
      disconnect() {}
    };
    renderRows();
    const pending = await screen.findByTestId('landing-areas-pending');
    // its room is kept from the start (a skeleton under its title), so the box never pushes in on screen
    expect(within(pending).getByText('پزشک در محله شما')).toBeTruthy();
    await new Promise(r => setTimeout(r, 30));
    expect(calls.some(c => c.route === 'tehran/cardiovascular')).toBe(false);
    act(() => fire!());
    await screen.findByTestId('landing-row-areas');
    expect(calls.some(c => c.route === 'tehran/cardiovascular')).toBe(true);
    delete (window as any).IntersectionObserver;
  });

  it('leaves no blank room under the symptoms when no row has a doctor', async () => {
    responder = (route, q) => (route.startsWith('tehran') && !q.result_type ? page([]) : defaultResponder(route, q));
    user = { isLogin: false, info: {} };
    renderRows();
    await waitFor(() => expect(screen.queryAllByTestId('landing-row-pending')).toHaveLength(0));
    expect(screen.getByTestId('landing-rows-first').className).not.toContain('min-h');
  });

  it('shows a loading skeleton in a row while it loads, and no box at all when its answer is empty', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>(r => (release = r));
    responder = (route, q) => {
      if (route === 'tehran' && q.text === 'پزشک عمومی') return gate.then(() => defaultResponder(route, q));
      if (route === 'tehran' && q.limit === '3') return page([]);
      if (route === 'tehran' && q.result_type) return page([]);
      return defaultResponder(route, q);
    };
    user = { isLogin: false, info: {} };
    renderRows();
    expect(within(screen.getByTestId('landing-rows-first')).getByTestId('landing-row-pending')).toBeTruthy();
    release();
    await screen.findByTestId('landing-row-recommended_gp');
    await waitFor(() => expect(screen.queryAllByTestId('landing-row-pending')).toHaveLength(0));
    // the patients' choice and the hospitals answered with nothing: their boxes are not drawn
    await waitFor(() => expect(screen.queryByTestId('landing-row-patients_pick')).toBeNull());
    expect(screen.queryByTestId('landing-row-hospitals')).toBeNull();
    expect(screen.queryByTestId('landing-box-pending')).toBeNull();
  });

  it('online visit first and filled, the booking hollow as «دریافت نوبت», the online price, no badge the title says', async () => {
    user = { isLogin: false, info: {} };
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    const g2 = screen.getByText('دکتر g2');
    expect(g2.getAttribute('data-actions')).toBe('ویزیت آنلاین|دریافت نوبت(outline)');
    expect(g2.getAttribute('data-price')).toBe('ویزیت آنلاین: 1500000');
    expect(g2.getAttribute('data-badges')).toBe('خوش برخورد');
    expect(screen.getByTestId('landing-row-recommended_gp').textContent).toContain('پزشکان عمومی منتخب تهران');
  });

  it('shows every card button hollow to the hollow-button group, the order unchanged', async () => {
    user = { isLogin: false, info: {} };
    renderRows({ ctx: { ...ctx, cta: 'outline' } });
    await screen.findByTestId('landing-row-recommended_gp');
    expect(screen.getByText('دکتر g2').getAttribute('data-actions')).toBe('ویزیت آنلاین(outline)|دریافت نوبت(outline)');
    // and every event of that visitor says which style it saw
    fireEvent.click(screen.getByText('دکتر g2'));
    const click = sendEvent.mock.calls.map(c => c[0]).find(e => e.type === 'landing_item_click');
    expect(click.event.cta).toBe('outline');
  });

  it('design 2 of the new card only in a browser that opened our preview link; everyone else gets today’s card untouched', async () => {
    user = { isLogin: false, info: {} };
    const withSlug = (route: string, query: Record<string, string>) => {
      const res = defaultResponder(route, query);
      res.search?.result?.forEach((d: any) => d.url?.startsWith?.('/dr/') && (d.slug = d.id));
      return res;
    };
    responder = withSlug;
    window.localStorage.clear();
    __resetDoctorCardV2Flag();
    __resetDoctorCardLiveFlag();
    const off = renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    const g2Off = screen.getByText('دکتر g2');
    expect(g2Off.getAttribute('data-design')).toBe('');
    expect(g2Off.getAttribute('data-slug')).toBe('');
    expect(g2Off.getAttribute('data-actions')).toBe('ویزیت آنلاین|دریافت نوبت(outline)');
    off.unmount();

    window.history.replaceState({}, '', window.location.pathname + '?doctor_card_live=2'); // the link counts only while in the URL (2026-11-23)
    __resetDoctorCardLiveFlag();
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    await waitFor(() => expect(screen.getByText('دکتر g2').getAttribute('data-design')).toBe('stack'));
    const g2 = screen.getByText('دکتر g2');
    expect(g2.getAttribute('data-slug')).toBe('g2');
    // the search list's own buttons, in its order (the new card decides how to show them)
    expect(g2.getAttribute('data-actions')).toBe('نوبت‌دهی|ویزیت آنلاین');
    window.localStorage.clear();
    __resetDoctorCardLiveFlag();
  });

  it('keeps the page as it is for everyone; our design draws the neighbourhoods at the top of the page, not among the rows (2026-11-17)', async () => {
    const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    window.localStorage.clear();
    __resetDoctorCardLiveFlag();
    const off = renderRows();
    const offAreas = await screen.findByTestId('landing-row-areas');
    const offHospitals = await screen.findByTestId('landing-row-hospitals');
    // everyone: hospitals, then neighbourhoods (today's order), and no «نمایش … مرکز دیگر»
    expect(before(offHospitals, offAreas)).toBe(true);
    expect(screen.queryByTestId('landing-hospitals-more')).toBeNull();
    off.unmount();

    window.history.replaceState({}, '', window.location.pathname + '?doctor_card_live=2'); // the link counts only while in the URL (2026-11-23)
    __resetDoctorCardLiveFlag();
    try {
      renderRows();
      const onHospitals = await screen.findByTestId('landing-row-hospitals');
      // our design: the neighbourhoods are drawn by the page's top (landingV0), never again among the rows
      expect(screen.queryByTestId('landing-row-areas')).toBeNull();
      // hospitals (owner 2026-11-17): no «مشاهده همه» beside the title; on a phone the foot link only after «نمایش … مرکز دیگر»,
      // never both buttons at once
      const header = onHospitals.querySelector('h2')!.closest('.items-start') as HTMLElement;
      expect(within(header).queryByText('مشاهده همه')).toBeNull();
      const foot = () => within(onHospitals).getByText('مشاهده همه').closest('a')!;
      const more = screen.queryByTestId('landing-hospitals-more');
      if (more) {
        expect(foot().className).toMatch(/(^|\s)hidden(\s|$)/);
        fireEvent.click(more);
        expect(screen.queryByTestId('landing-hospitals-more')).toBeNull();
      }
      expect(foot().className).not.toMatch(/(^|\s)hidden(\s|$)/);
    } finally {
      window.localStorage.clear();
      __resetDoctorCardLiveFlag();
    }
  });

  it('says where the visitor’s own doctors are, and only there', async () => {
    renderRows();
    await waitFor(() => expect(rowNames('your_doctors')).toEqual(['دکتر g1']));
    expect(screen.getByText('دکتر g1').getAttribute('data-address')).toBe('تهران، ونک');
    await screen.findByTestId('landing-row-recommended_gp');
    expect(screen.getByText('دکتر g2').getAttribute('data-address')).toBe('');
    // every card is a column with its buttons at the bottom, so a row's buttons stand on one line
    expect(screen.getByText('دکتر g2').closest('[data-testid="landing-row-card"]')!.className).toContain(
      '[&_[class*=actionButtonsContainer]]:mt-auto',
    );
  });

  it('draws «منتخب بیماران» after the doctor rows, a random specialty row near the bottom, and wide gaps between rows', async () => {
    // the random specialty brings a doctor no row above has shown
    responder = (route, q) =>
      route === 'tehran' && q.limit === '20' && q.text && !['پزشک عمومی', 'روانشناس'].includes(q.text)
        ? page([doc('r1', 'جراح')])
        : defaultResponder(route, q);
    renderRows();
    await screen.findByTestId('landing-row-random_specialty');
    const wanted = [
      'landing-rows-first',
      'landing-row-recommended_psychologist',
      'landing-row-patients_pick',
      'landing-row-random_specialty',
      'landing-row-categories',
    ];
    const order = Array.from(screen.getByTestId('landing-rows').querySelectorAll('[data-testid]'))
      .map(e => e.getAttribute('data-testid'))
      .filter(id => wanted.includes(id!));
    expect(order).toEqual(wanted);
    expect(screen.getByTestId('landing-rows').className).toContain('space-y-9');
  });

  it('draws one of the most wanted specialties at random, never a doctor shown above it', async () => {
    const { presenceSpecialties } = jest.requireActual('./landingContent');
    const random = jest.spyOn(Math, 'random').mockReturnValue(0.999);
    const last = presenceSpecialties[presenceSpecialties.length - 1];
    responder = (route, q) =>
      route === 'tehran' && q.text === last.text ? page([doc('q1', 'جراح'), doc('z1', 'جراح')]) : defaultResponder(route, q);
    renderRows();
    const row = await screen.findByTestId('landing-row-random_specialty');
    random.mockRestore();
    expect(row.textContent).toContain(`پیشنهاد امروز: ${last.label} در تهران`);
    // q1 is already in a row above: the random row keeps only the new doctor
    await waitFor(() => expect(rowNames('random_specialty')).toEqual(['دکتر z1']));
    // the draw is kept for the tab: the rows remount on Back and find the same specialty
    const other = jest.spyOn(Math, 'random').mockReturnValue(0);
    cleanup();
    renderRows();
    expect((await screen.findByTestId('landing-row-random_specialty')).textContent).toContain(last.label);
    other.mockRestore();
  });

  it('online never draws a surgeon for the random row; in person every specialty can be drawn (owner, 2026-10-31)', async () => {
    const { consultSpecialties, presenceSpecialties } = jest.requireActual('./landingContent');
    const surgeons = ['جراح دندان عقل', 'جراح عمومی', 'جراح مغز و اعصاب', 'جراح پلاستیک', 'جراح کولون و رکتوم'];
    const labelOf = (list: { label: string; text: string }[], text: string | null) => list.find(sp => sp.text === text)?.label;
    const drawn = (consult: boolean) => {
      const labels = new Set<string>();
      for (let i = 0; i < 50; i++) {
        window.sessionStorage.clear();
        const random = jest.spyOn(Math, 'random').mockReturnValue(i / 50);
        const { unmount } = renderRows(consult ? { isConsult: true, ctx: { ...ctx, template: 'consult_city' } } : {});
        random.mockRestore();
        const text = window.sessionStorage.getItem(`dr56_random:tehran:${consult}`);
        labels.add(String(labelOf(consult ? consultSpecialties : presenceSpecialties, text)));
        unmount();
      }
      return Array.from(labels);
    };
    const online = drawn(true);
    expect(online.filter(label => surgeons.includes(label))).toEqual([]);
    expect(online).toEqual(expect.arrayContaining(['زنان و زایمان', 'ارتوپد شانه', 'گفتاردرمانی کودکان']));
    expect(drawn(false)).toEqual(expect.arrayContaining(surgeons));
  });

  it("sends the random row's «مشاهده همه» to the specialty's own page when it has one", async () => {
    const { presenceSpecialties } = jest.requireActual('./landingContent');
    const seeAll = async () => {
      const row = await screen.findByTestId('landing-row-random_specialty');
      return new URL(within(row).getByText('مشاهده همه').closest('a')!.getAttribute('href')!, 'https://x');
    };
    // each drawn specialty brings a doctor no row above has shown, so the row is drawn
    const texts = [presenceSpecialties[0].text, presenceSpecialties[presenceSpecialties.length - 1].text];
    responder = (route, q) =>
      route === 'tehran' && q.limit === '20' && texts.includes(String(q.text)) ? page([doc('z1', 'جراح')]) : defaultResponder(route, q);
    window.sessionStorage.clear();
    const first = jest.spyOn(Math, 'random').mockReturnValue(0);
    renderRows();
    const withPage = await seeAll();
    first.mockRestore();
    expect(withPage.pathname).toBe(`/s/tehran/exp-${presenceSpecialties[0].slug}/`);
    expect(withPage.searchParams.has('text')).toBe(false);
    expect(withPage.searchParams.get('lb')).toBe('random_specialty');
    cleanup();
    window.sessionStorage.clear();
    // the last one (colorectal surgery) has no page of its own in most cities: a text search, as before
    const last = jest.spyOn(Math, 'random').mockReturnValue(0.999);
    renderRows();
    const textOnly = await seeAll();
    last.mockRestore();
    expect(textOnly.pathname).toBe('/s/tehran/');
    expect(textOnly.searchParams.get('text')).toBe(presenceSpecialties[presenceSpecialties.length - 1].text);
  });

  it('our neighbourhood line (desktop, owner 2026-11-23): «مشاهده همه» is quiet, and gone on desktop when every neighbourhood is already on the line', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Areas categories={categories} cityName="تهران" position={1} ctx={ctx} preview />
      </QueryClientProvider>,
    );
    const row = await screen.findByTestId('landing-row-areas');
    await waitFor(() => expect(within(row).queryByText('تجریش')).not.toBeNull());
    const seeAll = within(row).getByTestId('landing-areas-see-all');
    // the phone keeps it exactly as before
    expect(seeAll.className).toContain('text-sm font-medium');
    expect(seeAll.className).toContain('text-primary');
    // desktop: quiet grey, and hidden here (two neighbourhoods, both already on the line)
    expect(seeAll.className).toContain('md:text-slate-500');
    expect(seeAll.className).toContain('md:hidden');
  });

  it('opens every neighbourhood under «مشاهده همه», and a tap there opens that neighbourhood', async () => {
    renderRows();
    const row = await screen.findByTestId('landing-row-areas');
    await waitFor(() => expect(within(row).queryByText('تجریش')).not.toBeNull());
    fireEvent.click(within(row).getByTestId('landing-see-all'));
    const all = screen.getByTestId('landing-row-areas-all');
    expect(
      within(all)
        .getAllByRole('button')
        .map(b => b.textContent),
    ).toEqual(['تجریش', 'ونک']);
    fireEvent.click(within(all).getByText('ونک'));
    // on a phone the list's own closing is a history step: it must not cancel the opening (review 2026-10-30)
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await screen.findByTestId('landing-areas-list');
    const click = sendEvent.mock.calls.map(c => c[0]).find(e => e.type === 'landing_item_click' && e.event.block_id === 'areas');
    expect(click.event).toMatchObject({ item_id: 'vanak', via: 'all' });
  });

  it('drops the neighbourhood sheet when the visitor goes Back before it opens', async () => {
    renderRows();
    const row = await screen.findByTestId('landing-row-areas');
    await waitFor(() => expect(within(row).queryByText('تجریش')).not.toBeNull());
    fireEvent.click(within(row).getByTestId('landing-see-all'));
    fireEvent.click(within(screen.getByTestId('landing-row-areas-all')).getByText('ونک'));
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate')); // the list closing
      window.dispatchEvent(new PopStateEvent('popstate')); // the visitor's own Back
    });
    await new Promise(r => setTimeout(r, 500));
    expect(screen.queryByTestId('landing-areas-list')).toBeNull();
  });

  it('lists the visitor’s bookmarked doctors low on the page, and nothing without any or signed out', async () => {
    bookmarks = [
      { id: 'b1', name: 'علی', family: 'رضایی', doctor_url: '/dr/ali/' },
      { id: 'b2', name: 'بی', family: 'لینک' },
    ];
    const { unmount } = renderRows();
    const box = await screen.findByTestId('landing-row-bookmarks');
    expect(within(box).getByText('علی رضایی').closest('a')!.getAttribute('href')).toBe('/dr/ali/');
    expect(within(box).queryByText('بی لینک')).toBeNull();
    unmount();
    bookmarks = [];
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByTestId('landing-row-bookmarks')).toBeNull();
    user = { isLogin: false, info: {} };
    bookmarkCalls.mockClear();
    renderRows();
    await new Promise(r => setTimeout(r, 20));
    expect(bookmarkCalls).not.toHaveBeenCalled();
  });

  it('online: asks the GPs by the general-practitioner page, not the text «پزشک عمومی» (which returns surgeons)', async () => {
    renderRows({ isConsult: true, ctx: { ...ctx, template: 'consult_city' } });
    await waitFor(() => expect(calls.some(c => c.route === 'tehran/general-practitioner' && c.query.turn_type === 'consult')).toBe(true));
    expect(calls.some(c => c.query.turn_type === 'consult' && c.query.text === 'پزشک عمومی')).toBe(false);
  });

  it('asks the specialty rows by text (the semantic route), not by the specialty path', async () => {
    renderRows();
    await screen.findByTestId('landing-row-recommended_gp');
    expect(calls.some(c => c.route.endsWith('/general-practitioner') || c.route.endsWith('/psychology'))).toBe(false);
    expect(
      calls
        .filter(c => c.query.text)
        .map(c => c.query.text)
        .sort(),
    ).toEqual(expect.arrayContaining(['روانشناس', 'پزشک عمومی']));
    const all = new URL(
      within(screen.getByTestId('landing-row-recommended_psychologist')).getByText('مشاهده همه').closest('a')!.getAttribute('href')!,
      'https://x',
    );
    expect(all.pathname).toBe('/s/tehran/');
    expect(all.searchParams.get('text')).toBe('روانشناس');
  });

  it('shows the visitor’s doctors in this city first, then their doctors elsewhere', async () => {
    responder = (route, q) =>
      route === 'ir/doctor'
        ? page([doc('e1', 'متخصص قلب', ['قبلاً نوبت گرفته‌اید']), doc('g1', 'پزشک عمومی', ['قبلاً نوبت گرفته‌اید'])])
        : defaultResponder(route, q);
    renderRows();
    await screen.findByTestId('landing-row-your_doctors');
    await waitFor(() => expect(rowNames('your_doctors')).toEqual(['دکتر g1', 'دکتر e1']));
  });

  it('shows the specialty groups as icon tiles in a strip, all of them under «مشاهده همه»', async () => {
    const many = [
      { title: 'قلب و عروق تهران', url: '/s/tehran/cardiovascular/', count: 200 },
      ...Array.from({ length: 14 }, (_, i) => ({ title: `گروه ${i} تهران`, url: `/s/tehran/g${i}/`, count: 100 - i })),
    ];
    renderRows({ categories: many });
    const box = await screen.findByTestId('landing-row-categories');
    const strip = within(box).getAllByRole('link');
    expect(strip).toHaveLength(12);
    // the curated icon where the group has one, the first letter where it has none
    expect(strip[0].querySelector('img')!.getAttribute('src')).toBe('/specialties/cardiovascular.webp');
    expect(strip[1].querySelector('img')).toBeNull();
    expect(within(box).getByText('گروه 0')).toBeTruthy();
    fireEvent.click(within(box).getByTestId('landing-see-all'));
    expect(within(screen.getByTestId('landing-row-categories-all')).getAllByRole('link')).toHaveLength(15);
    expect(sendEvent.mock.calls.some(c => c[0].type === 'landing_expand' && c[0].event.block_id === 'categories')).toBe(true);
  });

  it('our design: «گروه‌های تخصصی» → «مشاهده همه» has a search (owner 2026-11-17)', async () => {
    window.history.replaceState({}, '', window.location.pathname + '?doctor_card_live=2'); // the link counts only while in the URL (2026-11-23)
    __resetDoctorCardLiveFlag();
    try {
      const many = [
        { title: 'قلب و عروق تهران', url: '/s/tehran/cardiovascular/', count: 200 },
        ...Array.from({ length: 14 }, (_, i) => ({ title: `گروه ${i} تهران`, url: `/s/tehran/g${i}/`, count: 100 - i })),
      ];
      renderRows({ categories: many });
      const box = await screen.findByTestId('landing-row-categories');
      fireEvent.click(within(box).getByTestId('landing-see-all'));
      const field = await screen.findByTestId('landing-sheet-search');
      expect(within(screen.getByTestId('landing-row-categories-all')).getAllByRole('link')).toHaveLength(15);
      fireEvent.change(field.querySelector('input') ?? field, { target: { value: 'قلب' } });
      await waitFor(() => expect(within(screen.getByTestId('landing-row-categories-all')).getAllByRole('link')).toHaveLength(1));
    } finally {
      window.localStorage.clear();
      __resetDoctorCardLiveFlag();
    }
  });

  it('our design: bookmarks show four; four or five are shown whole, more show four and «مشاهده همه» (owner 2026-11-17; text 2026-11-22)', () => {
    const { bookmarksShown } = jest.requireActual('./landingRows');
    expect([1, 3, 4, 5].map(n => bookmarksShown(n, false))).toEqual([1, 3, 4, 5]);
    expect(bookmarksShown(6, false)).toBe(4);
    expect(bookmarksShown(30, false)).toBe(4);
    expect(bookmarksShown(6, true)).toBe(6);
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
    // positions: quick 1, trust 2, symptom 3, specialties 4, the three service boxes 5-7, yours 8, the first row 9
    expect(byBlock.recommended_gp).toEqual([9]);
    expect(byBlock.patients_pick).toEqual([11]);
  });
});

const renderTrust = (isConsult: boolean) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TrustLine isConsult={isConsult} ctx={{ ...ctx, template: isConsult ? 'consult_city' : 'presence_city' }} />
    </QueryClientProvider>,
  );
};

describe('DR-56 trust line (top, owner 2026-10-31)', () => {
  it('online: the platform-wide online count, one line, no city and no claim the product does not make', async () => {
    responder = (route, q) =>
      route === 'ir' ? { search: { result: [], total: q.turn_type === 'consult' ? 15080 : 334552 } } : defaultResponder(route, q);
    renderTrust(true);
    const line = await screen.findByTestId('landing-trust');
    // whole thousands, rounded down, in Persian digits (interim copy, owner 2026-10-31)
    await waitFor(() => expect(line.textContent).toBe('مشاوره بدون رفت‌وآمد با بیش از ۱۵ هزار پزشک و درمانگر'));
    expect(calls.some(c => c.route === 'ir' && c.query.turn_type === 'consult')).toBe(true);
  });

  it('online without a count (missing, 0, an error): no line at all, never a 0 or a placeholder', async () => {
    for (const reply of [
      () => ({ search: { result: [] } }),
      () => ({ search: { result: [], total: 0 } }),
      () => ({ search: { result: [], total: 999 } }),
    ]) {
      responder = reply;
      const { unmount } = renderTrust(true);
      await waitFor(() => expect(calls.some(c => c.route === 'ir')).toBe(true));
      await new Promise(r => setTimeout(r, 20));
      expect(screen.queryByTestId('landing-trust')).toBeNull();
      unmount();
      calls.length = 0;
    }
    responder = () => {
      throw new Error('down');
    };
    renderTrust(true);
    await waitFor(() => expect(calls.some(c => c.route === 'ir')).toBe(true));
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByTestId('landing-trust')).toBeNull();
  });

  it('keeps its one line of room while the count loads and after it fails (nothing moves either way)', async () => {
    let release: (v: unknown) => void = () => undefined;
    responder = () => new Promise(r => (release = r));
    const { unmount } = renderTrust(true);
    const room = await screen.findByTestId('landing-trust-room');
    expect(room.className).toContain('h-5');
    expect(screen.queryByTestId('landing-trust')).toBeNull();
    await act(async () => release({ search: { result: [], total: 15080 } }));
    await waitFor(() => expect(within(room).getByTestId('landing-trust').textContent).toContain('۱۵ هزار'));
    unmount();
    responder = () => {
      throw new Error('down');
    };
    renderTrust(true);
    await waitFor(() => expect(calls.some(c => c.route === 'ir')).toBe(true));
    await new Promise(r => setTimeout(r, 20));
    expect(screen.getByTestId('landing-trust-room').className).toContain('h-5');
    expect(screen.getByTestId('landing-trust-room').textContent).toBe('');
  });

  it('counts a trust impression only for a claim on screen, at place 1 of the online landing (no quick actions)', async () => {
    (window as any).IntersectionObserver = class {
      constructor(private cb: (e: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.cb([{ isIntersecting: true }]);
      }
      disconnect() {}
    };
    try {
      responder = () => ({ search: { result: [] } });
      const { unmount } = renderTrust(true);
      await screen.findByTestId('landing-trust-room');
      await new Promise(r => setTimeout(r, 1200));
      const trustImpressions = () =>
        sendEvent.mock.calls.map(c => c[0]).filter(e => e.type === 'landing_block_impression' && e.event.block_id === 'trust');
      expect(trustImpressions()).toHaveLength(0);
      unmount();
      responder = () => ({ search: { result: [], total: 15080 } });
      renderTrust(true);
      await screen.findByTestId('landing-trust');
      await new Promise(r => setTimeout(r, 1200));
      expect(trustImpressions().map(e => e.event.position)).toEqual([1]);
    } finally {
      delete (window as any).IntersectionObserver;
    }
  });

  it('in person and general: the nationwide figure of who is active, a constant in one line of room, no request', async () => {
    renderTrust(false);
    const line = await screen.findByTestId('landing-trust');
    expect(line.textContent).toBe(TRUST_ACTIVE);
    expect(TRUST_ACTIVE).toBe('بیش از ۲۵ هزار پزشک و ۴۹۷ بیمارستان و کلینیک فعال');
    expect(screen.getByTestId('landing-trust-room').className).toContain('h-5');
    await new Promise(r => setTimeout(r, 20));
    expect(calls.some(c => c.route === 'ir')).toBe(false);
  });

  it('in person the trust line is block 2, so every later block moves one place down', () => {
    expect(landingBlocks(false).slice(0, 3)).toEqual(['quick_actions', 'trust', 'symptom']);
    expect(blockPosition(false, 'trust')).toBe(2);
    // online landings have no quick actions (owner, 2026-11-06): the trust line is first
    expect(landingBlocks(true).slice(0, 2)).toEqual(['trust', 'symptom']);
    expect(blockPosition(true, 'trust')).toBe(1);
  });

  it('is no longer drawn at the bottom of the rows (one claim, once)', async () => {
    responder = (route, q) => (route === 'ir' ? { search: { result: [], total: 15080 } } : defaultResponder(route, q));
    renderRows({ isConsult: true, ctx: { ...ctx, template: 'consult_city' } });
    await screen.findByTestId('landing-row-online_top').catch(() => undefined);
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByTestId('landing-trust')).toBeNull();
  });
});

describe('DR-56 rows on the online landing', () => {
  it('asks every row for online visits and has no hospitals or neighbourhoods', async () => {
    // one set of doctors per request, so every row has its own
    responder = (route, q) => {
      const key = `${route}-${Object.keys(q).sort().join('-')}`;
      return page([doc(key, 'پزشک عمومی'), doc(`${key}-2`, 'کارشناس ارشد روانشناسی')]);
    };
    renderRows({ isConsult: true, ctx: { ...ctx, template: 'consult_city' } });
    await screen.findByTestId('landing-row-online_top');
    expect(calls.length).toBeGreaterThan(3);
    expect(calls.every(c => c.query.turn_type === 'consult')).toBe(true);
    expect(screen.queryByTestId('landing-row-hospitals')).toBeNull();
    expect(screen.queryByTestId('landing-row-areas')).toBeNull();
    // the online rows are the same in every city: no city in their titles
    await waitFor(() => expect(screen.getByTestId('landing-row-patients_pick').textContent).toContain('منتخب بیماران'));
    expect(screen.getByTestId('landing-rows').textContent).not.toContain('تهران');
  });
});

describe('DR-56 rows on the nationwide landings (v1.9)', () => {
  const national = { national: true, citySlug: 'ir', cityName: '', categories: [] };
  const perRequest = (route: string, q: Record<string, string>) => {
    const key = `${route}-${Object.keys(q).sort().join('-')}-${q.text ?? ''}`;
    return page([doc(key, 'پزشک عمومی'), doc(`${key}-2`, 'کارشناس ارشد روانشناسی'), doc(`${key}-3`, 'متخصص قلب')]);
  };

  it('general (/s/): online rows only, all asked on the all-Iran route, no hospitals, neighbourhoods, quality or groups', async () => {
    user = { isLogin: false, info: {} };
    responder = perRequest;
    renderRows({ ...national, ctx: { ...ctx, template: 'general_ir', city: 'ir' } });
    await screen.findByTestId('landing-row-online_top');
    await screen.findByTestId('landing-row-online_psychologist');
    expect(calls.length).toBeGreaterThan(2);
    expect(calls.every(c => c.route === 'ir' || c.route === 'ir/general-practitioner')).toBe(true);
    expect(calls.every(c => c.query.turn_type === 'consult')).toBe(true);
    expect(calls.some(c => c.query.result_type || c.query.good_behave_doctor || c.query.popular_doctor)).toBe(false);
    ['hospitals', 'areas', 'areas-pending', 'categories', 'quality_good_behave', 'recommended_gp'].forEach(id =>
      expect(screen.queryByTestId(`landing-row-${id}`)).toBeNull(),
    );
    expect(screen.queryByTestId('landing-areas-pending')).toBeNull();
    const text = screen.getByTestId('landing-rows').textContent ?? '';
    expect(text).not.toContain('تهران');
    expect(text).not.toMatch(/\sدر\s*$/m);
    expect(screen.getByTestId('landing-row-online_top').textContent).toContain('پرطرفدارترین پزشکان آنلاین');
    // «مشاهده همه» goes to the all-Iran list (/s/), online
    const all = within(screen.getByTestId('landing-row-online_top')).getByText('مشاهده همه').closest('a')!;
    const href = new URL(all.getAttribute('href')!, 'https://x');
    expect(href.pathname).toBe('/s/');
    expect(href.searchParams.get('turn_type')).toBe('consult');
    // the first online row is the site's popularity order, not the soonest free slot (DR-56 v2.1)
    expect(href.searchParams.get('sortBy')).toBe('clinic_doctor_popular');
  });

  it('general: the visitor’s own doctors come from the all-Iran personal list (no turn_type), asked once', async () => {
    responder = (route, q) =>
      route === 'ir/doctor'
        ? page([doc('mine', 'متخصص قلب', ['قبلاً نوبت گرفته‌اید'], { display_address: 'شیراز,شیراز، معالی آباد' })])
        : perRequest(route, q);
    renderRows({ ...national, ctx: { ...ctx, template: 'general_ir', city: 'ir' } });
    await waitFor(() => expect(rowNames('your_doctors')).toEqual(['دکتر mine']));
    const personal = calls.filter(c => c.route.endsWith('/doctor'));
    expect(personal).toHaveLength(1);
    expect(personal[0].route).toBe('ir/doctor');
    expect(personal[0].query.turn_type).toBeUndefined();
  });

  it('general: the random specialty row is online and links to the all-Iran specialty page', async () => {
    user = { isLogin: false, info: {} };
    window.sessionStorage.setItem('dr56_random:ir:true', 'ارتوپد');
    responder = perRequest;
    renderRows({ ...national, ctx: { ...ctx, template: 'general_ir', city: 'ir' } });
    await screen.findByTestId('landing-row-random_specialty');
    const row = screen.getByTestId('landing-row-random_specialty');
    expect(row.textContent).toContain('پیشنهاد امروز: ارتوپد آنلاین');
    const random = calls.find(c => c.query.text === 'ارتوپد')!;
    expect(random).toMatchObject({ route: 'ir', query: expect.objectContaining({ turn_type: 'consult' }) });
    const all = new URL(within(row).getByText('مشاهده همه').closest('a')!.getAttribute('href')!, 'https://x');
    expect(all.pathname).toBe('/s/ir/exp-orthopedics/');
    expect(all.searchParams.get('turn_type')).toBe('consult');
  });

  it('online (/s/ir/?turn_type=consult): the online rows of a city, all Iran, no city in any title, no hospitals', async () => {
    user = { isLogin: false, info: {} };
    responder = perRequest;
    renderRows({ ...national, isConsult: true, ctx: { ...ctx, template: 'consult_ir', city: 'ir' } });
    await screen.findByTestId('landing-row-online_top');
    await waitFor(() => expect(screen.getByTestId('landing-row-patients_pick').textContent).toContain('منتخب بیماران'));
    expect(calls.every(c => (c.route === 'ir' || c.route === 'ir/general-practitioner') && c.query.turn_type === 'consult')).toBe(true);
    expect(screen.queryByTestId('landing-row-hospitals')).toBeNull();
    expect(screen.getByTestId('landing-rows').textContent).not.toContain('تهران');
    // the patients' choice has no «مشاهده همه» (one doctor of each specialty, no list of its own)
    expect(within(screen.getByTestId('landing-row-patients_pick')).queryByText('مشاهده همه')).toBeNull();
  });
});

// the preview link lives only in the URL: never leak it into the next test
afterEach(() => window.history.replaceState({}, '', window.location.pathname));
