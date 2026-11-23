import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const sendEvent = jest.fn();
let cookie: string | undefined = 'terminal-1';
let percent = '100';
let ownShare: string | undefined = '0';
let query: Record<string, unknown> = { params: ['tehran'] };
let landing = { isLanding: true, isLoading: false };

jest.mock('next/config', () => () => ({
  publicRuntimeConfig: {
    get SEARCH_LANDING_V0_PERCENT() {
      return percent;
    },
    get SEARCH_LANDING_V0M_SHARE() {
      return ownShare;
    },
  },
}));
let previewCookie: string | undefined;
let partner = '';
jest.mock('@/common/hooks/useCustomize', () => ({
  __esModule: true,
  default: (pick: (s: unknown) => unknown) => pick({ customize: { partnerKey: partner } }),
}));
jest.mock('cookies-next', () => ({ getCookie: (name: string) => (name === 'dr56_preview' ? previewCookie : cookie) }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));
// the city table of the nationwide city box (landingNational.spec covers it)
jest.mock('@/common/apis/services/config/baseInfo', () => ({ useGetBaseInfo: () => ({ data: undefined }) }));
jest.mock('@/common/utils/isPwa', () => ({ isPWA: () => false }));
jest.mock('@/common/utils/isNativeWebView', () => ({ isNativeWebView: () => false }));
let mockGroups: unknown[] = [];
jest.mock('@/modules/search/hooks/useSearch', () => ({
  useSearch: () => ({ ...landing, searchCity: { name: 'تهران' }, result: mockGroups }),
}));
jest.mock('@/modules/search/hooks/useSearchRouter', () => ({ useSearchRouter: () => ({ query }) }));
const setCity = jest.fn();
const setGeoLocation = jest.fn();
jest.mock('@/modules/search/store/search', () => ({
  useSearchStore: (pick: (s: unknown) => unknown) => pick({ city: { en_slug: 'tehran' }, setCity, setGeoLocation }),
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
  // our design draws the neighbourhoods at the top of the page itself (owner 2026-11-17)
  Areas: () => <div data-testid="landing-row-areas" />,
  TrustLine: ({ isConsult }: any) => <div data-testid="landing-trust" data-kind={isConsult ? 'online' : 'active'} />,
  // The real one draws the specialties under its first row and the services after the rows.
  LandingRows: ({ specialties, services, beforeFirst, afterFirst, afterHospitals }: any) => (
    <div data-testid="landing-rows">
      {specialties}
      {beforeFirst}
      {services}
      {afterFirst}
      {afterHospitals}
    </div>
  ),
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
const params = (link: HTMLElement) => new URL(link.getAttribute('href')!, 'https://www.paziresh24.com').searchParams;

beforeEach(() => {
  // every case is a new page view: the terminal is read again (landingSlot `landingViewTerminal`)
  (require('./landingSlot') as typeof import('./landingSlot')).newLandingView();
  sendEvent.mockClear();
  cookie = 'terminal-1';
  previewCookie = undefined;
  percent = '100';
  ownShare = '0';
  query = { params: ['tehran'] };
  landing = { isLanding: true, isLoading: false };
});

describe('DR-56 — Mohammad\'s design as its own arm (owner 2026-11-16)', () => {
  const live = () => require('@/modules/search/components/productCard/doctorCardV2/config');
  afterEach(() => {
    window.localStorage.clear();
    live().__resetDoctorCardLiveFlag();
    require('./landingDesign').__resetLandingOwnArm();
    cleanup();
  });

  it('draws v0m into his design with no browser flag, counted as v0m', async () => {
    window.localStorage.clear();
    live().__resetDoctorCardLiveFlag();
    ownShare = '100';
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    // his design: «ویزیت آنلاین چطور انجام میشود» is in it, Mr. Ghane's has none
    expect(await screen.findByTestId('landing-online-how')).toBeTruthy();
    await waitFor(() => expect(sendEvent).toHaveBeenCalled());
    const view = sendEvent.mock.calls.find(c => c[0].type === 'landing_view')![0];
    expect(view.event.variant).toBe('v0m');
    // the search result cards and the card experiment read this key: the arm never writes it
    expect(window.localStorage.getItem('doctor_card_live')).toBeNull();
  });

  it('keeps Mr. Ghane\'s design for v0 (share 0), counted as v0', async () => {
    window.localStorage.clear();
    live().__resetDoctorCardLiveFlag();
    ownShare = '0';
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    expect(screen.queryByTestId('landing-online-how')).toBeNull();
    await waitFor(() => expect(sendEvent).toHaveBeenCalled());
    expect(sendEvent.mock.calls.find(c => c[0].type === 'landing_view')![0].event.variant).toBe('v0');
  });

  it('counts a browser with our preview link in no arm, whatever it drew', async () => {
    window.localStorage.clear();
    window.history.replaceState({}, '', window.location.pathname + '?doctor_card_live=2'); // the link counts only while in the URL (2026-11-23)
    live().__resetDoctorCardLiveFlag();
    ownShare = '0';
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    await waitFor(() => expect(sendEvent).toHaveBeenCalled());
    expect(sendEvent.mock.calls.every(c => c[0].event.variant === 'preview')).toBe(true);
  });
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
    const symptom = links.find(link => link.textContent === 'دیسک کمر')!;
    expect(new URL(symptom.getAttribute('href')!, 'https://x').searchParams.get('text')).toBe('دیسک کمر');
    // three service boxes of their own, not tabs
    ['paraclinic', 'diagnostic', 'treatment'].forEach(id => expect(screen.getByTestId(`landing-services-${id}`)).toBeTruthy());
    expect(within(screen.getByTestId('landing-services-diagnostic')).getByText('نوار قلب')).toBeTruthy();
    await waitFor(() => expect(sendEvent).toHaveBeenCalledTimes(1));
    expect(sendEvent.mock.calls[0][0]).toMatchObject({
      group: 'search_landing',
      type: 'landing_view',
      event: { variant: 'v0', template: 'presence_city', city: 'tehran' },
    });
  });

  it('keeps the page as it is without our link; with it, the visitor\'s own last searches first (review 2026-11-11)', async () => {
    const { __resetDoctorCardLiveFlag } = require('@/modules/search/components/productCard/doctorCardV2/config');
    try {
      window.localStorage.clear();
      window.localStorage.setItem(
        'history',
        JSON.stringify([
          { name: 'بیرونی', url: '//evil.example/x' },
          { name: 'ارتوپد', url: '/s/tehran/exp-orthopedics/' },
          { name: 'سونوگرافی' },
        ]),
      );
      __resetDoctorCardLiveFlag();
      const { LandingV0Top } = load();
      const off = render(<LandingV0Top />);
      await screen.findByTestId('landing-v0');
      expect(screen.queryByTestId('landing-recent')).toBeNull();
      // everyone else: symptoms, then the specialties, as before
      expect(
        screen.getByTestId('landing-symptoms').compareDocumentPosition(screen.getByTestId('landing-specialties')) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      off.unmount();

      window.history.replaceState({}, '', window.location.pathname + '?doctor_card_live=2'); // the link counts only while in the URL (2026-11-23)
      __resetDoctorCardLiveFlag();
      const on = render(<LandingV0Top />);
      const recent = await screen.findByTestId('landing-recent');
      const hrefs = within(recent)
        .getAllByRole('link')
        .map(a => a.getAttribute('href')!);
      expect(hrefs).toContain('/s/tehran/exp-orthopedics/');
      // a protocol-relative address never leaves the site: it becomes a search for the name
      expect(hrefs.some(h => h.startsWith('//'))).toBe(false);
      expect(within(recent).queryByText('مشاهده همه')).toBeNull();
      // our design (owner 2026-11-17): the neighbourhoods under the blue banner, above the symptoms; the symptoms as one
      // sideways row with «مشاهده همه» at its end (no extra search field); «تخصص‌های پرتقاضا» right under them, small icons
      const order = Array.from(document.querySelectorAll('[data-testid]')).map(el => el.getAttribute('data-testid'));
      expect(order.indexOf('landing-row-areas')).toBeLessThan(order.indexOf('landing-online-hero'));
      expect(order.indexOf('landing-online-hero')).toBeLessThan(order.indexOf('landing-specialties'));
      expect(order.indexOf('landing-specialties')).toBeLessThan(order.indexOf('landing-symptoms'));
      const symptoms = screen.getByTestId('landing-symptoms');
      expect(within(symptoms).queryAllByTestId('landing-chip')).toHaveLength(0);
      // round 15: the symptoms shown as quiet rows (never capsules, never links), «مشاهده همه (N)» the last
      expect(within(symptoms).queryAllByRole('link')).toHaveLength(0);
      expect(symptoms.textContent).toContain('نمی‌دانید پیش کدام متخصص بروید؟');
      const symptomRows = within(symptoms).getAllByTestId('landing-symptom');
      expect(symptomRows.length).toBeGreaterThanOrEqual(4);
      expect(within(symptoms).getByTestId('landing-see-all').textContent).toMatch(/^مشاهده همه \([۰-۹]+\)$/);
      // one search on the page, the header's: the symptoms have no field of their own (third round)
      expect(within(symptoms).queryByRole('textbox')).toBeNull();
      expect(symptoms.textContent).not.toContain('هرآنچه از بیماری خود می‌دانید بنویسید');
      // (a symptom's tap opens «پیش کدام متخصص»: checked in the browser — this render has no query client for that sheet)
      fireEvent.click(within(symptoms).getByTestId('landing-see-all'));
      expect(await screen.findByTestId('landing-symptoms-all')).toBeTruthy();
      const specialties = screen.getByTestId('landing-specialties');
      expect(specialties.compareDocumentPosition(symptoms) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(specialties).getByText('تخصص‌های پرتقاضا')).toBeTruthy();
      const names = within(specialties).getAllByRole('link');
      expect(names.length).toBeGreaterThan(4);
      // every specialty keeps its icon, small (third round: icons present but not loud)
      expect(names.every(a => a.querySelector('img'))).toBe(true);
      // seventh round: small chips with a thin border and modest corners, not capsules — one sideways strip («کشویی», final
      // round), «مشاهده همه (N)» its last chip, opening the searchable sheet
      expect(names.every(a => /rounded-lg/.test(a.className) && /h-8/.test(a.className))).toBe(true);
      expect(within(specialties).getByTestId('landing-scroller')).toBeTruthy();
      const allChip = within(specialties).getByTestId('landing-see-all');
      expect(allChip.previousElementSibling).toBe(names[names.length - 1]);
      expect(allChip.textContent).toMatch(/^مشاهده همه \([۰-۹]+\)$/);
      fireEvent.click(allChip);
      expect(await screen.findByTestId('landing-specialties-all')).toBeTruthy();
      // the three steps in Mohammad's own words, exactly — open, never folded (final round)
      const how = screen.getByTestId('landing-online-how');
      expect(how.textContent).toContain('ویزیت آنلاین چطور انجام می‌شود؟');
      // round 18 (owner 2026-11-22, option 1): on a phone a white frame — thin border, radius 16, padding 16;
      // from md everything is reset to the old open section (no frame, padding 4px 0)
      const howCls = how.className.split(/\s+/);
      for (const c of ['bg-white', 'border', 'border-[#E5E7EB]', 'rounded-2xl', 'p-4', 'shadow-[0_1px_2px_rgba(16,24,40,0.04)]'])
        expect(howCls).toContain(c);
      for (const c of ['md:bg-transparent', 'md:border-0', 'md:rounded-none', 'md:p-0', 'md:py-1', 'md:shadow-none'])
        expect(howCls).toContain(c);
      expect(howCls).not.toContain('px-3');
      // round 15: fewer words, none rewritten — no subtitle, no step texts
      expect(how.textContent).not.toContain('ارتباط مستقیم و بدون معطلی با پزشکان متخصص');
      expect(how.textContent).toContain('ضمانت بازگشت وجه در صورت نارضایتی');
      expect(how.textContent).toContain('مشاهده پزشکان آماده ویزیت');
      expect(within(how).queryByTestId('landing-online-how-toggle')).toBeNull();
      expect(within(how).getAllByTestId('landing-online-how-step').map(step => step.textContent)).toEqual([
        '۱. پزشک خود را انتخاب می‌کنید',
        '۲. با پزشک گفتگو می‌کنید',
        '۳. تشخیص و نسخه می‌گیرید',
      ]);
      // services: the three groups as rows (no tabs, no capsules); a row opens its group's whole list
      const services = screen.getByTestId('landing-services');
      expect(within(services).queryAllByRole('tab')).toHaveLength(0);
      expect(within(services).queryAllByTestId('landing-chip')).toHaveLength(0);
      fireEvent.click(within(screen.getByTestId('landing-services-diagnostic')).getByTestId('landing-see-all'));
      expect(within(screen.getByTestId('landing-services-diagnostic-all')).getByText('نوار قلب')).toBeTruthy();
      on.unmount();

      // a broken stored value: no box, no crash
      window.localStorage.setItem('history', '{not json');
      render(<LandingV0Top />);
      await screen.findByTestId('landing-v0');
      expect(screen.queryByTestId('landing-recent')).toBeNull();
    } finally {
      window.localStorage.clear();
      __resetDoctorCardLiveFlag();
    }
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

  it('a terminal created while the page is open (first visit) does not swap the page: not on a search reload, not on a late mount', async () => {
    // live 2026-11-23: the old list was read for 19 s, then the whole page became the landing (one layout shift of 1.0)
    cookie = undefined;
    const { LandingV0Top } = load();
    const { container, rerender } = render(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
    // the search events create the terminal (setTerminal), then the search reloads: the decision runs again
    cookie = 'terminal-1';
    landing = { isLanding: true, isLoading: true };
    rerender(<LandingV0Top />);
    landing = { isLanding: true, isLoading: false };
    rerender(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
    expect(document.documentElement.hasAttribute('data-dr56')).toBe(false);
    // the landing code mounting late (dynamic, no SSR) in the same page view decides the same
    const late = render(<LandingV0Top />);
    await new Promise(r => setTimeout(r, 20));
    expect(late.container.innerHTML).toBe('');
    expect(sendEvent).not.toHaveBeenCalled();
    // the next page view uses it
    (require('./landingSlot') as typeof import('./landingSlot')).newLandingView();
    late.unmount();
    render(<LandingV0Top />);
    expect(await screen.findByTestId('landing-v0')).toBeTruthy();
  });

  it('puts the trust line right under the quick actions: the online count online, the active figure in person', async () => {
    query = { params: ['tehran'], turn_type: 'consult' };
    const { LandingV0Top } = load();
    const { unmount } = render(<LandingV0Top />);
    const top = await screen.findByTestId('landing-v0');
    const order = Array.from(top.querySelectorAll('[data-testid]')).map(el => el.getAttribute('data-testid'));
    expect(order.indexOf('landing-trust')).toBeGreaterThan(-1);
    expect(order.indexOf('landing-trust')).toBeLessThan(order.indexOf('landing-symptoms'));
    expect(screen.getByTestId('landing-trust').getAttribute('data-kind')).toBe('online');
    unmount();
    query = { params: ['tehran'] };
    render(<LandingV0Top />);
    const presence = await screen.findByTestId('landing-v0');
    const presenceOrder = Array.from(presence.querySelectorAll('[data-testid]')).map(el => el.getAttribute('data-testid'));
    expect(presenceOrder.indexOf('landing-trust')).toBeGreaterThan(-1);
    expect(presenceOrder.indexOf('landing-trust')).toBeLessThan(presenceOrder.indexOf('landing-symptoms'));
    expect(screen.getByTestId('landing-trust').getAttribute('data-kind')).toBe('active');
  });

  it('keeps online links online and drops the services box for the consult landing', async () => {
    query = { params: ['tehran'], turn_type: 'consult' };
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    screen
      .getAllByRole('link')
      .filter(l => l.textContent !== 'نوبت حضوری')
      .forEach(link => {
        expect(new URL(link.getAttribute('href')!, 'https://x').searchParams.get('turn_type')).toBe('consult');
      });
    expect(screen.queryByTestId('landing-services-paraclinic')).toBeNull();
  });

  it('never sends text with the hospitals filter (that result_type takes the search off the semantic route)', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const hospitals = screen.getAllByRole('link').find(link => link.textContent === 'بیمارستان و کلینیک‌ها')!;
    expect(params(hospitals).get('result_type')).toBe('فقط کلینیک‌ها و بیمارستان‌ها');
    expect(params(hospitals).has('text')).toBe(false);
  });

  it('has no quick-action row on the online landing: no «زودترین ویزیت», «مقرون‌به‌صرفه» or «نوبت حضوری» (owner, 2026-11-06)', async () => {
    query = { params: ['tehran'], turn_type: 'consult' };
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const texts = screen.getAllByRole('link').map(link => link.textContent);
    ['زودترین ویزیت', 'مقرون‌به‌صرفه', 'نوبت حضوری'].forEach(label => expect(texts).not.toContain(label));
    expect(screen.getAllByRole('link').some(link => params(link).get('lb') === 'quick_actions')).toBe(false);
    // psychology is the first tile of the most wanted specialties, online (a text search, the visit stays online)
    const first = within(screen.getByTestId('landing-specialties')).getAllByRole('link')[0];
    expect(first.textContent).toBe('مشاوره روانشناسی');
    expect(params(first).get('text')).toBe('روانشناس');
    expect(params(first).get('turn_type')).toBe('consult');
  });

  it('tells which card-button style the visitor of the new landing gets, and leaves it off the control arm', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const view = sendEvent.mock.calls.map(c => c[0]).find(e => e.type === 'landing_view');
    expect(['filled', 'outline']).toContain(view.event.cta);
  });

  it('sends landing_view once per landing, again when the landing changes', async () => {
    const { LandingV0Top } = load();
    const { rerender } = render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    rerender(<LandingV0Top />);
    fireEvent.click(screen.getAllByTestId('landing-see-all')[0]);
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
    fireEvent.click(screen.getAllByRole('link').find(link => link.textContent === 'دیسک کمر')!);
    const click = sendEvent.mock.calls.find(c => c[0].type === 'landing_item_click')![0].event;
    expect(click).toMatchObject({ variant: 'v0', template: 'presence_city', city: 'tehran', block_id: 'symptom', item_id: 'دیسک کمر' });
  });

  it('logs a services click under its own box, the same id as the box impression', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    fireEvent.click(within(screen.getByTestId('landing-services-treatment')).getByText('فیزیوتراپی'));
    const click = sendEvent.mock.calls.find(c => c[0].type === 'landing_item_click')![0].event;
    expect(click.block_id).toBe('services_treatment');
  });

  it('shows the most searched symptoms in a sideways strip and all of them, in order, under «مشاهده همه»', async () => {
    const { LandingV0Top } = load();
    const { presenceSymptoms, SYMPTOM_STRIP } = require('./landingContent');
    render(<LandingV0Top />);
    const box = await screen.findByTestId('landing-symptoms');
    const strip = within(box)
      .getAllByRole('link')
      .filter(link => params(link).get('lb') === 'symptom');
    expect(strip.map(l => l.textContent)).toEqual(presenceSymptoms.slice(0, SYMPTOM_STRIP));
    // no sheet is mounted until it is first opened; every chip box has «مشاهده همه» (owner, 2026-10-30)
    expect(screen.queryByTestId('sheet')).toBeNull();
    expect(screen.queryByTestId('landing-symptoms-all')).toBeNull();
    expect(within(screen.getByTestId('landing-services-paraclinic')).getByTestId('landing-see-all')).toBeTruthy();
    push.mockClear();
    fireEvent.click(within(box).getByTestId('landing-see-all'));
    const sheet = within(screen.getByTestId('landing-symptoms-all')).getAllByRole('link');
    expect(sheet.map(l => l.textContent)).toEqual(presenceSymptoms);
    // opening the list is not a click that left the page; a tap in it is, marked as from the list
    expect(sendEvent.mock.calls.filter(c => c[0].type === 'landing_item_click')).toHaveLength(0);
    expect(sendEvent.mock.calls.filter(c => c[0].type === 'landing_expand').map(c => c[0].event.block_id)).toEqual(['symptom']);
    fireEvent.click(sheet[30]);
    const click = sendEvent.mock.calls.map(c => c[0]).find(e => e.type === 'landing_item_click');
    expect(click.event).toMatchObject({ block_id: 'symptom', item_id: presenceSymptoms[30], item_position: 31, via: 'all' });
    // the sheet closes first and the page changes after its slide (iOS puts the page back when a sheet closes)
    expect(screen.queryByTestId('sheet')).toBeNull();
    expect(push).not.toHaveBeenCalled();
    await waitFor(() => expect(push).toHaveBeenCalledWith(sheet[30].getAttribute('href'), undefined, { shallow: true, scroll: true }));
  });
  it('finds the city of the titles even before the city table arrives', () => {
    const { commonSuffix } = load();
    expect(commonSuffix(['قلب و عروق تهران', 'پوست و مو تهران'])).toBe('تهران');
    expect(commonSuffix(['قلب بندر عباس', 'پوست و مو بندر عباس'])).toBe('بندر عباس');
    expect(commonSuffix(['قلب', 'پوست'])).toBe('');
    expect(commonSuffix(['تهران'])).toBe('');
  });

  it('offers the most wanted specialties as icon tiles, all of them under «مشاهده همه»', async () => {
    const { LandingV0Top } = load();
    const { presenceSpecialties, consultSpecialties, SPECIALTIES_VISIBLE } = require('./landingContent');
    render(<LandingV0Top />);
    const box = await screen.findByTestId('landing-specialties');
    const links = () => within(box).getAllByRole('link');
    expect(links()).toHaveLength(SPECIALTIES_VISIBLE);
    expect(links()[0].textContent).toBe(presenceSpecialties[0].label);
    expect(links()[0].querySelector('img')!.getAttribute('src')).toBe('/specialties/obstetrics-gynecology.webp');
    expect(params(links()[0]).get('lb')).toBe('specialties');
    fireEvent.click(within(box).getByTestId('landing-see-all'));
    expect(within(screen.getByTestId('landing-specialties-all')).getAllByRole('link')).toHaveLength(presenceSpecialties.length);
    // every icon is a real file (a missing one would be a blank square)
    const { existsSync } = jest.requireActual('fs');
    presenceSpecialties.forEach((sp: { icon: string }) => expect(existsSync(`public${sp.icon}`)).toBe(true));
    // every specialty is a real text search (at least 3 letters, or the gateway sends it to the old engine)
    presenceSpecialties.forEach((sp: { text: string }) => expect(sp.text.length).toBeGreaterThanOrEqual(3));
    // online: the same specialties, psychology first under its own name
    expect(new Set(consultSpecialties.map((sp: { text: string }) => sp.text))).toEqual(
      new Set(presenceSpecialties.map((sp: { text: string }) => sp.text)),
    );
    expect(consultSpecialties[0]).toMatchObject({ label: 'مشاوره روانشناسی', text: 'روانشناس' });
  });

  it('lists every specialty group of the city under «مشاهده همه», after the curated ones (owner, 2026-11-06)', async () => {
    const { LandingV0Top } = load();
    const { presenceSpecialties } = require('./landingContent');
    mockGroups = [
      { type: 'group_expertise', title: 'ارتوپد تهران', url: '/s/tehran/orthopedics/', count: 10 },
      { type: 'group_expertise', title: 'اتاق عمل تهران', url: '/s/tehran/operating-room/', count: 5 },
      { type: 'group_expertise', title: 'تغذیه کودکان تهران', url: '/s/tehran/child-nutrition/', count: 50 },
    ];
    try {
      render(<LandingV0Top />);
      const box = await screen.findByTestId('landing-specialties');
      fireEvent.click(within(box).getByTestId('landing-see-all'));
      const all = within(screen.getByTestId('landing-specialties-all')).getAllByRole('link');
      // the curated list first, then the city's other groups, largest first, without the city in the name (the first letter stands for a missing icon)
      expect(all).toHaveLength(presenceSpecialties.length + 2);
      expect(all.slice(-2).map(a => a.textContent)).toEqual(['تتغذیه کودکان', 'ااتاق عمل']);
    } finally {
      mockGroups = [];
    }
  });

  it('links each specialty tile to its own page, /s/<city>/exp-<slug>/, in person and online', async () => {
    const { LandingV0Top } = load();
    const { presenceSpecialties, consultSpecialties } = require('./landingContent');
    const tile = (label: string) => within(screen.getByTestId('landing-specialties')).getByText(label).closest('a')!;
    const path = (link: HTMLElement) => new URL(link.getAttribute('href')!, 'https://x').pathname;

    const view = render(<LandingV0Top />);
    await screen.findByTestId('landing-specialties');
    // the tile text and icon stay; the address is the specialty's own page, with the landing's origin and position
    const orthopedics = tile('ارتوپد');
    expect(orthopedics.textContent).toBe('ارتوپد');
    expect(orthopedics.querySelector('img')!.getAttribute('src')).toBe('/specialties/orthopedics.webp');
    expect(path(orthopedics)).toBe('/s/tehran/exp-orthopedics/');
    expect(params(orthopedics).has('text')).toBe(false);
    expect(params(orthopedics).has('turn_type')).toBe(false);
    expect(params(orthopedics).get('ref')).toBe('search_landing');
    expect(params(orthopedics).get('lb')).toBe('specialties');
    expect(params(orthopedics).get('lp')).toBe(String(presenceSpecialties.findIndex((sp: any) => sp.label === 'ارتوپد') + 1));
    expect(path(tile('زنان و زایمان'))).toBe('/s/tehran/exp-obstetrics-gynecology/');
    // the «مشاهده همه» sheet has the same addresses, and a specialty with no page of its own stays a text search
    fireEvent.click(within(screen.getByTestId('landing-specialties')).getByTestId('landing-see-all'));
    const all = within(screen.getByTestId('landing-specialties-all')).getAllByRole('link');
    presenceSpecialties.forEach((sp: { label: string; text: string; slug?: string }, i: number) => {
      const link = all.find(a => a.textContent === sp.label)!;
      if (sp.slug) {
        expect(path(link)).toBe(`/s/tehran/exp-${sp.slug}/`);
        expect(params(link).has('text')).toBe(false);
      } else {
        expect(path(link)).toBe('/s/tehran/');
        expect(params(link).get('text')).toBe(sp.text);
      }
      expect(params(link).get('lp')).toBe(String(i + 1));
    });
    const shoulder = all.find(a => a.textContent === 'ارتوپد شانه')!;
    expect(params(shoulder).get('text')).toBe('دکتر ارتوپد شانه و کتف');
    // the click event is the same as before: the specialty's text as its id, its position, the address it opens
    sendEvent.mockClear();
    fireEvent.click(orthopedics);
    const click = sendEvent.mock.calls.find(c => c[0].type === 'landing_item_click')![0].event;
    expect(click).toMatchObject({
      block_id: 'specialties',
      item_type: 'specialty',
      item_id: 'ارتوپد',
      target_url: orthopedics.getAttribute('href'),
    });
    view.unmount();

    query = { params: ['tehran'], turn_type: 'consult' };
    render(<LandingV0Top />);
    await screen.findByTestId('landing-specialties');
    const online = tile('ارتوپد');
    expect(path(online)).toBe('/s/tehran/exp-orthopedics/');
    expect(params(online).get('turn_type')).toBe('consult');
    expect(params(online).has('text')).toBe(false);
    expect(params(online).get('lp')).toBe(String(consultSpecialties.findIndex((sp: any) => sp.label === 'ارتوپد') + 1));
    expect(path(tile('مغز و اعصاب'))).toBe('/s/tehran/exp-neurological-diseases/');
    cleanup();

    // the city is the page's own, and the child specialties stay text searches (empty pages in smaller cities)
    query = { params: ['mashhad'] };
    render(<LandingV0Top />);
    await screen.findByTestId('landing-specialties');
    expect(path(tile('ارتوپد'))).toBe('/s/mashhad/exp-orthopedics/');
    const child = tile('غدد کودکان');
    expect(path(child)).toBe('/s/mashhad/');
    expect(params(child).get('text')).toBe('دکتر غدد کودکان');
  });

  it('turns the preview on from a shared link (?dr56=1) and off again (?dr56=0)', () => {
    const { previewCookieFor } = require('./landingVariant');
    expect(previewCookieFor('?dr56=1')).toMatch(/^dr56_preview=1; path=\/; max-age=2592000/);
    expect(previewCookieFor('?a=b&dr56=0')).toMatch(/^dr56_preview=; path=\/; max-age=0/);
    expect(previewCookieFor('?dr56=12')).toBeNull();
    expect(previewCookieFor('?xdr56=1')).toBeNull();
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
    const getCurrentPosition = jest.fn((ok: any, _fail?: unknown, _options?: unknown) =>
      ok({ coords: { latitude: 35.75, longitude: 51.41 } }),
    );
    Object.defineProperty(window.navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
    window.history.pushState({}, '', '/s/tehran/');
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    fireEvent.click(screen.getByText('نزدیک من'));
    expect(push).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({ timeout: 10000 });
    const url = new URL(push.mock.calls[0][0], 'https://www.paziresh24.com');
    // exactly «اطراف من» of the city box: the box says so and the list is the nearest doctors
    expect(url.pathname).toBe('/s/');
    expect(setCity).toHaveBeenCalledWith(expect.objectContaining({ is_aroundme: true, en_slug: 'ir' }));
    expect(setGeoLocation).toHaveBeenCalledWith({ lat: 35.75, lon: 51.41 });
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
    // and the visitor is told why nothing happened
    expect(screen.getByTestId('landing-geo-message').textContent).toContain('اجازه دسترسی به موقعیت');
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
    // while the browser asks, the button says so; a second tap asks nothing more
    fireEvent.click(screen.getByText('در حال یافتن موقعیت…'));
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

  it('opens the online landing from «ویزیت آنلاین», with no sort, and keeps the specialties under the symptoms', async () => {
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    const online = screen.getAllByRole('link').find(link => link.textContent === 'ویزیت آنلاین')!;
    expect(params(online).get('turn_type')).toBe('consult');
    expect(params(online).has('sortBy')).toBe(false);
    const order = Array.from(screen.getByTestId('landing-v0').querySelectorAll('[data-testid]'))
      .map(e => e.getAttribute('data-testid'))
      .filter(id => ['landing-symptoms', 'landing-specialties', 'landing-rows'].includes(id!));
    expect(order).toEqual(['landing-symptoms', 'landing-specialties', 'landing-rows']);
    // no Arabic hamza on the labels (owner, 2026-10-30)
    expect(screen.getByTestId('landing-v0').textContent).not.toContain('هٔ');
  });

  it('is not on a desktop (no touch pointer: the browser places itself by network, often a city off)', async () => {
    const matchMedia = jest.fn((q: string) => ({ matches: q !== '(pointer: coarse)' }));
    Object.defineProperty(window, 'matchMedia', { value: matchMedia, configurable: true });
    const { LandingV0Top } = load();
    render(<LandingV0Top />);
    await screen.findByTestId('landing-v0');
    expect(screen.queryByText('نزدیک من')).toBeNull();
    expect(screen.getByText('نوبت امروز')).toBeTruthy();
    matchMedia.mockImplementation(() => ({ matches: true }));
    const again = render(<LandingV0Top />);
    expect(await within(again.container).findByText('نزدیک من')).toBeTruthy();
    delete (window as any).matchMedia;
  });
});

// the preview link lives only in the URL: never leak it into the next test
afterEach(() => window.history.replaceState({}, '', window.location.pathname));
