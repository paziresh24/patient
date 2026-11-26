import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiGatewayClient, raviApisClient } from '@/common/apis/client';
import { DoctorReviewsV2 } from './DoctorReviewsV2';
import { ANSWER_QUALITY_URL } from './SummaryCards';

jest.mock('@/common/apis/client', () => ({
  raviApisClient: { get: jest.fn(), post: jest.fn() },
  apiGatewayClient: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: any) => selector({ info: { id: '7', provider: { slug: 'dr-test', centers: [{ id: '5532', name: 'ویزیت آنلاین' }, { id: 'c2', name: 'مطب تهران' }, { id: 'c3', name: 'درمانگاه مهر' }] } } }),
}));
jest.mock('@/modules/doctorHome/apis/doctorRate', () => ({
  useDoctorRateStats: () => ({ data: { rating: 4.4, rateCount: 451 } }),
}));
jest.mock('react-hot-toast', () => ({ __esModule: true, default: { success: jest.fn(), error: jest.fn() } }));

const get = raviApisClient.get as jest.Mock;
const post = apiGatewayClient.post as jest.Mock;

const TOTAL = 25;
const row = (id: number, over: Record<string, unknown> = {}) => ({
  Id: id,
  description: `متن نظر ${id}`,
  created_at: '2026-11-20 08:20:00+00:00',
  quality_of_treatment: 5,
  doctor_encounter: 5,
  explanation_of_issue: 5,
  center_id: '5532',
  user_id: id,
  waiting_time: 0,
  ...over,
});
/** ids 100 down to 76, ten per page */
const page = (offset: number) => {
  const list = Array.from({ length: Math.max(0, Math.min(10, TOTAL - offset)) }, (_, i) => row(100 - offset - i, offset + i === 1 ? { waiting_time: 2 } : {}));
  return { data: { list, pageInfo: { totalRows: TOTAL, isLastPage: offset + 10 >= TOTAL } } };
};

const answeredIds = new Set(['100', '99', '98']);

beforeEach(() => {
  jest.clearAllMocks();
  get.mockImplementation(async (url: string, config?: any) => {
    if (url === '/ravi/v1/reviews') return page(config?.params?.offset ?? 0);
    if (url.startsWith('/ravi/v1/avg-waiting-time/')) {
      return { data: { list: [{ center_id: '5532', avg_waiting_time: 20 }, { center_id: 'c2', avg_waiting_time: 45 }, { center_id: 'c3', avg_waiting_time: 10 }] } };
    }
    if (url === '/ravi/v1/patient-name') return { data: { name: 'علی', family: `رضایی${config?.params?.user_id}` } };
    const replies = url.match(/feedbacks\/(\d+)\/replies/);
    if (replies) {
      const id = replies[1];
      return { data: { data: answeredIds.has(id) ? [{ id: `r${id}`, description: `پاسخ ${id}`, user_id: '7', reply_to_feedback_id: id, doctor_slug: 'dr-test', created_at: '2026-11-21 08:00:00+00:00' }] : [] } };
    }
    return { data: {} };
  });
  post.mockResolvedValue({ data: {} });
});

type Watcher = { node: Element; cb: (entries: any[]) => void };
let watchers: Watcher[] = [];
beforeAll(() => {
  (global as any).IntersectionObserver = class {
    private cb: Watcher['cb'];
    private nodes: Element[] = [];
    constructor(cb: Watcher['cb']) {
      this.cb = cb;
    }
    observe(node: Element) {
      this.nodes.push(node);
      watchers.push({ node, cb: this.cb });
    }
    disconnect() {
      watchers = watchers.filter(w => !this.nodes.includes(w.node));
    }
  };
});
beforeEach(() => {
  watchers = [];
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DoctorReviewsV2 slug="dr-test" doctorUserId="7" />
    </QueryClientProvider>,
  );

const cards = () => screen.queryAllByRole('article');
const reviewsCalls = () => get.mock.calls.filter(([url]) => url === '/ravi/v1/reviews').map(([, config]) => config.params.offset);
/** Scroll the observed review into view. */
const see = async (el: Element) => {
  const watcher = watchers.find(w => w.node === el);
  expect(watcher).toBeTruthy();
  await act(async () => watcher!.cb([{ isIntersecting: true, target: el }]));
};

describe('DoctorReviewsV2', () => {
  it('shows stats, the analysis link and the per-center waits (2 rows, the rest behind the chevron)', async () => {
    renderPage();
    expect(await screen.findByText('۴.۴')).toBeInTheDocument();
    expect(screen.getByText('۴۵۱')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'مشاهده تحلیل' })).toHaveAttribute('href', ANSWER_QUALITY_URL);

    const waits = await screen.findByRole('list', { name: 'مراکز' });
    expect(within(waits).getAllByRole('listitem')).toHaveLength(2);
    expect(within(waits).getByText('۴۵ دقیقه')).toHaveAttribute('data-long', 'true');
    expect(within(waits).getByText('۲۰ دقیقه')).toHaveAttribute('data-long', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'نمایش مراکز بیشتر' }));
    expect(within(screen.getByRole('list', { name: 'مراکز' })).getAllByRole('listitem')).toHaveLength(3);
    expect(get).toHaveBeenCalledWith('/ravi/v1/avg-waiting-time/doctors/dr-test', expect.anything());
  });

  it('first 10 reviews, 10 more only when the 8th is seen, no load-more button', async () => {
    renderPage();
    await waitFor(() => expect(cards()).toHaveLength(10));
    expect(screen.queryByText(/مشاهده بیشتر/)).not.toBeInTheDocument();
    expect(reviewsCalls()).toEqual([0]);

    await see(cards()[7]);
    await waitFor(() => expect(cards()).toHaveLength(20));
    expect(reviewsCalls()).toEqual([0, 10]);

    await see(cards()[17]);
    await waitFor(() => expect(cards()).toHaveLength(25));
    expect(reviewsCalls()).toEqual([0, 10, 20]);
  });

  it('shows the wait tag only above 30 minutes and the score details behind the chevron', async () => {
    renderPage();
    await waitFor(() => expect(cards()).toHaveLength(10));
    expect(screen.getAllByText('انتظار ۱ تا ۲ ساعت')).toHaveLength(1);
    expect(screen.queryByText('انتظار کمتر از نیم‌ساعت')).not.toBeInTheDocument();

    fireEvent.click(within(cards()[0]).getByRole('button', { name: 'نمایش جزئیات امتیاز' }));
    expect(within(cards()[0]).getByText('برخورد پزشک ۵/۵')).toBeInTheDocument();
    expect(within(cards()[0]).getByText('انتظار کمتر از نیم‌ساعت')).toBeInTheDocument();
  });

  it('draws the doctor reply inside the card and filters unanswered', async () => {
    renderPage();
    await waitFor(() => {
      expect(cards().length).toBeGreaterThan(0);
      expect(within(cards()[0]).getByTestId('reply-box')).toHaveTextContent('پاسخ 100');
    });
    const first = cards()[0];
    expect(within(first).queryByRole('button', { name: 'پاسخ' })).not.toBeInTheDocument();

    const unansweredBtn = screen.getByRole('button', { name: 'بدون پاسخ' });
    expect(unansweredBtn).toHaveTextContent(/^بدون پاسخ$/);
    fireEvent.click(unansweredBtn);
    await waitFor(() => expect(cards()).toHaveLength(7));
    cards().forEach(card => expect(within(card).queryByTestId('reply-box')).not.toBeInTheDocument());
  });

  it('visit type, low rating and with-text filters live in the icon menu', async () => {
    get.mockImplementation(async (url: string, config?: any) => {
      if (url === '/ravi/v1/reviews') {
        return { data: { list: [row(9), row(8, { center_id: '17' }), row(7, { description: '' }), row(6, { quality_of_treatment: 2, doctor_encounter: 2, explanation_of_issue: 2 })], pageInfo: { isLastPage: true } } };
      }
      if (url.includes('/replies')) return { data: { data: [] } };
      if (url === '/ravi/v1/patient-name') return { data: { name: 'ب', family: 'ی' } };
      return { data: { list: [] } };
    });
    renderPage();
    await waitFor(() => expect(cards()).toHaveLength(4));
    expect(screen.getAllByText('فقط درمانگر می‌بیند')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'فیلترهای بیشتر' }));
    fireEvent.click(screen.getByRole('button', { name: 'حضوری' }));
    expect(cards()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'حضوری' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /امتیاز پایین/ }));
    expect(cards()).toHaveLength(1);
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /امتیاز پایین/ }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /دارای متن/ }));
    expect(cards()).toHaveLength(3);
  });

  it('reply sheet: grey button until text is typed, then submits the reply to ravi', async () => {
    renderPage();
    await waitFor(() => expect(cards()).toHaveLength(10));
    const card = cards()[3];
    fireEvent.click(within(card).getByRole('button', { name: 'پاسخ' }));

    const textarea = await screen.findByPlaceholderText(/^پاسخ شما به علی/);
    const submit = screen.getByRole('button', { name: 'ثبت پاسخ' });
    expect(submit).toBeDisabled();
    fireEvent.change(textarea, { target: { value: '   ' } });
    expect(submit).toBeDisabled();
    fireEvent.change(textarea, { target: { value: 'ممنون از شما' } });
    expect(submit).toBeEnabled();

    fireEvent.click(submit);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/ravi/v1/feedbacks/reply?id=97', { feedback_id: '97', description: 'ممنون از شما' }, { withCredentials: true }));
  });

  it('report sheet posts the report to ravi', async () => {
    (raviApisClient.post as jest.Mock).mockResolvedValue({ data: { data: { status: 'ticketed', message: 'گزارش شما ثبت شد' } } });
    renderPage();
    await waitFor(() => expect(cards()).toHaveLength(10));
    fireEvent.click(within(cards()[0]).getByRole('button', { name: 'گزینه‌های بیشتر' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'گزارش' }));

    const textarea = await screen.findByPlaceholderText(/^گزارش شما درباره نظر علی/);
    const submit = screen.getByRole('button', { name: 'گزارش' });
    expect(submit).toBeDisabled();
    fireEvent.change(textarea, { target: { value: 'این نظر توهین‌آمیز است' } });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(raviApisClient.post).toHaveBeenCalledWith('/ravi/v1/feedbacks/report', { feedback_id: '100', report_text: 'این نظر توهین‌آمیز است' }, expect.anything()),
    );
  });

  it('editing an existing reply patches it; deleting asks first', async () => {
    renderPage();
    await waitFor(() => expect(within(cards()[0]).queryByTestId('reply-box')).toBeInTheDocument());
    const box = within(cards()[0]).getByTestId('reply-box');

    fireEvent.click(within(box).getByRole('button', { name: 'گزینه‌های پاسخ' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'ویرایش' }));
    const textarea = await screen.findByDisplayValue('پاسخ 100');
    fireEvent.change(textarea, { target: { value: 'پاسخ تازه' } });
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره ویرایش' }));
    await waitFor(() => expect(apiGatewayClient.patch).toHaveBeenCalledWith('/ravi/v2/feedbacks?id=r100', { description: 'پاسخ تازه' }, { withCredentials: true }));

    fireEvent.click(within(within(cards()[1]).getByTestId('reply-box')).getByRole('button', { name: 'گزینه‌های پاسخ' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'حذف' }));
    expect(apiGatewayClient.delete).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'حذف پاسخ' }));
    await waitFor(() => expect(apiGatewayClient.delete).toHaveBeenCalledWith('/ravi/v1/feedbacks/r99', { withCredentials: true }));
  });
});
