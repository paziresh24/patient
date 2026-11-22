jest.mock('next/router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, children }: any) => (isOpen ? <div role="dialog">{children}</div> : null),
}));
jest.mock('@/common/utils/newAppShell', () => ({ isNewAppShell: () => true }));
const mockStart = jest.fn();
jest.mock('../useDoctorWait', () => ({
  sendWaitEvent: jest.fn(),
  useDoctorWait: () => ({ isWaiting: false, isLoading: false, busy: false, start: mockStart, stop: jest.fn() }),
}));
const mockSearch = jest.fn();
const mockBookable: Record<string, 'in' | 'online' | 'none'> = {};
jest.mock('@/common/apis/services/booking/samanDoctorAvailabilityStatus', () => ({
  samanDoctorAvailabilityStatus: async (slug: string) => ({
    in_person_availability: { booking_available: mockBookable[slug] === 'in' },
    online_visit_availability: { booking_available: mockBookable[slug] === 'online' },
    centers: [],
  }),
}));
jest.mock('@/common/apis/services/search/search', () => ({ useSearch: (params: any, opts: any) => mockSearch(params, opts) }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { peekPendingWait, savePendingWait } from '../pending';
import AppWaitSheet from './appWaitSheet';

const render = (ui: any) => rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const local = { route: 'یزد/internal', query: { turn_type: 'non-consult' } };
const online = { route: 'yazd', query: { turn_type: 'consult' } };
const hit = (title: string, action: string, top: string) => ({
  url: `/dr/${encodeURIComponent(title)}/`,
  title,
  display_expertise: 'متخصص بیماریهای داخلی',
  actions: [{ title: action, top_title: `<span>${top}</span>` }],
});
const results = (route: string, hits: any[]) => (params: any) =>
  params.route === route ? { isFetched: true, data: { search: { result: hits } } } : { isFetched: true, data: { search: { result: [] } } };

describe('the app sheet for a doctor left by the website', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    savePendingWait({ slug: 'دکتر-سهیل-فاتح', name: 'سهیل فاتح', city: 'یزد', similar: [local, online] });
  });

  it('suggests same-city same-specialty doctors with in-person turns first, only those Saman confirms', async () => {
    Object.assign(mockBookable, { 'علی کریمی': 'in', 'رضا قدیمی': 'none' });
    mockSearch.mockImplementation(
      results(local.route, [hit('رضا قدیمی', 'نوبت‌دهی', 'اولین نوبت: امروز 6 عصر'), hit('علی کریمی', 'نوبت‌دهی', 'اولین نوبت: امروز 7 عصر')]),
    );
    render(<AppWaitSheet />);
    expect(await screen.findByText('دکتر علی کریمی')).toBeInTheDocument();
    expect(screen.getByText('پزشکان هم‌تخصص در یزد')).toBeInTheDocument();
    // search said it had a turn, Saman says it has none: not shown
    expect(screen.queryByText('دکتر رضا قدیمی')).not.toBeInTheDocument();
    expect(screen.getByText('اولین نوبت: امروز 7 عصر')).toBeInTheDocument();
  });

  it('never suggests online-visit doctors (in-person visits only)', async () => {
    Object.assign(mockBookable, { 'مریم نادری': 'online' });
    mockSearch.mockImplementation(results(local.route, [hit('مریم نادری', 'نوبت‌دهی', 'اولین نوبت: امروز 5 عصر')]));
    render(<AppWaitSheet />);
    // once Saman has answered (no in-person turn), the section goes away without showing the doctor
    await waitFor(() => expect(screen.queryByText('یا زودتر نوبت بگیرید')).not.toBeInTheDocument());
    expect(screen.queryByText('دکتر مریم نادری')).not.toBeInTheDocument();
  });

  it('steps aside for sign-in, then shows that the wait is on', async () => {
    mockSearch.mockImplementation(results('none', []));
    let finish: (ok: boolean) => void = () => {};
    mockStart.mockImplementation(({ onLogin }) => {
      onLogin(true);
      return new Promise<boolean>(resolve => (finish = ok => (onLogin(false), resolve(ok))));
    });
    render(<AppWaitSheet />);
    fireEvent.click(screen.getByText('خبرم کنید'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await act(async () => finish(true));
    expect(screen.getByText('وقتی دکتر سهیل فاتح نوبت داد، خبرتان می‌کنیم')).toBeInTheDocument();
  });
});

describe('one showing per ask', () => {
  it('forgets the doctor as soon as the sheet shows', () => {
    mockSearch.mockImplementation(results('none', []));
    savePendingWait({ slug: 'دکتر-سهیل-فاتح', name: 'سهیل فاتح', similar: [] });
    render(<AppWaitSheet />);
    expect(screen.getByText('هر وقت نوبت داد، خبرتان کنیم؟')).toBeInTheDocument();
    expect(peekPendingWait()).toBeNull();
  });
});

describe('opened from the site to start the wait itself', () => {
  it('does not also show the saved-doctor sheet on a ?wait=1 page', () => {
    mockSearch.mockImplementation(results('none', []));
    savePendingWait({ slug: 'دکتر-سهیل-فاتح', name: 'سهیل فاتح', similar: [] });
    window.history.replaceState({}, '', '/dr/x/?wait=1');
    render(<AppWaitSheet />);
    expect(screen.queryByText('هر وقت نوبت داد، خبرتان کنیم؟')).not.toBeInTheDocument();
    expect(peekPendingWait()).toBeNull();
    window.history.replaceState({}, '', '/');
  });
});
