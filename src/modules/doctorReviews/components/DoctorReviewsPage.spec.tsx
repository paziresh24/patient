import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { raviApisClient } from '@/common/apis/client';
import { DoctorReviewsPage } from './DoctorReviewsPage';

jest.mock('@/common/apis/client', () => ({
  raviApisClient: { get: jest.fn(), post: jest.fn() },
  apiGatewayClient: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: any) => selector({ info: { id: '7', provider: { slug: 'dr-test' } } }),
}));
const replyHook = jest.fn();
jest.mock('@/modules/rate-and-review/components/RaviDoctorReplyForm', () => ({
  useRaviDoctorReply: (params: any) => replyHook(params),
}));
jest.mock('next/link', () => ({ __esModule: true, default: ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));

const get = raviApisClient.get as jest.Mock;
const post = raviApisClient.post as jest.Mock;

const review = (id: number, score: number, text: string) => ({
  Id: id,
  description: text,
  created_at: `2026-11-1${id}T10:00:00Z`,
  quality_of_treatment: score,
  doctor_encounter: score,
  explanation_of_issue: score,
  center_id: 5,
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DoctorReviewsPage />
    </QueryClientProvider>,
  );

const replyState = (overrides: Record<string, unknown> = {}) => ({
  isDoctor: true,
  isLoading: false,
  reply: null,
  showForm: false,
  draft: '',
  setDraft: jest.fn(),
  openForm: jest.fn(),
  closeForm: jest.fn(),
  handleSubmit: jest.fn(),
  handleDelete: jest.fn(async () => undefined),
  busy: false,
  isEditing: false,
  doctorUserId: '7',
  ...overrides,
});

beforeAll(() => {
  (global as any).IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };
});

beforeEach(() => {
  replyHook.mockReset();
  replyHook.mockImplementation(() => replyState());
  localStorage.clear();
  get.mockReset();
  post.mockReset();
  get.mockImplementation(async (url: string) => {
    if (url === '/ravi/v1/doctors/me') return { data: { slug: 'dr-test', user_id: 7 } };
    if (url === '/ravi/v1/reviews')
      return {
        data: {
          list: [
            review(1, 5, 'عالی بود'),
            review(2, 2, 'انتظار زیاد'),
            // the doctor (user 7) answered review 1; a patient's reply under review 2 does not count
            { Id: 50, reply_to_feedback_id: 1, user_id: 7, description: 'ممنون' },
            { Id: 51, reply_to_feedback_id: 2, user_id: 99, description: 'من هم موافقم' },
          ],
          pageInfo: { isLastPage: true },
        },
      };
    if (url === '/ravi/v1/doctors/me/answer-quality/available') return { data: false };
    if (url.startsWith('/ravi/v1/rate/doctor/')) return { data: { list: [{ quality_of_treatment: 4, doctor_encounter: 4, explanation_of_issue: 4 }], count_rates: 12 } };
    if (url.startsWith('/ravi/v1/avg-waiting-time/')) return { data: { list: [] } };
    if (url === '/ravi/v1/doctors/me/feedback-report') throw new Error('403');
    if (url === '/ravi/v1/summary-to-doc') return { data: { output: 'نکات مثبت:\n- مودب\nنکات منفی:\n- شلوغ' } };
    return { data: {} };
  });
});

describe('DoctorReviewsPage', () => {
  it('shows stats, what patients said (AI summary) and every review (private ones flagged)', async () => {
    renderPage();
    expect(await screen.findByText('عالی بود')).toBeInTheDocument();
    expect(screen.getByText('انتظار زیاد')).toBeInTheDocument();
    expect(screen.getByText('۱۲ نظر')).toBeInTheDocument();
    expect(screen.getAllByText('۴٫۰')).toHaveLength(1);
    expect(screen.queryByText('ممنون')).not.toBeInTheDocument();
    expect(screen.getAllByText('فقط شما می‌بینید')).toHaveLength(1);
    expect(await screen.findByText('مودب')).toBeInTheDocument();
    expect(screen.getByText('شلوغ')).toBeInTheDocument();
    expect(screen.getByText('بیماران گفته‌اند')).toBeInTheDocument();
  });

  it('negative filter keeps only low-rated reviews', async () => {
    renderPage();
    await screen.findByText('عالی بود');
    fireEvent.click(screen.getByRole('button', { name: 'امتیاز پایین' }));
    expect(screen.queryByText('عالی بود')).not.toBeInTheDocument();
    expect(screen.getByText('انتظار زیاد')).toBeInTheDocument();
  });

  it('«بی‌پاسخ» hides reviews the doctor already answered, but not ones only a patient replied to', async () => {
    replyHook.mockImplementation((params: any) =>
      replyState(params.feedbackId === '1' ? { reply: { id: '50', description: 'ممنون', userId: '7' } } : {}),
    );
    renderPage();
    await screen.findByText('عالی بود');
    fireEvent.click(screen.getByRole('button', { name: 'بی‌پاسخ' }));
    expect(screen.queryByText('عالی بود')).not.toBeInTheDocument();
    expect(screen.getByText('انتظار زیاد')).toBeInTheDocument();
  });

  it('«بی‌پاسخ» follows the card itself after a reply is deleted (list still has the old reply)', async () => {
    replyHook.mockImplementation(() => replyState());
    renderPage();
    await screen.findByText('عالی بود');
    fireEvent.click(screen.getByRole('button', { name: 'بی‌پاسخ' }));
    expect(await screen.findByText('عالی بود')).toBeInTheDocument();
  });

  it('keeps paging when a full page of rows includes replies', async () => {
    const page1 = Array.from({ length: 8 }, (_, i) => review(i + 1, 5, `نظر ${i + 1}`)).concat([
      { Id: 90, reply_to_feedback_id: 1, user_id: 7, description: 'ممنون' } as any,
      { Id: 91, reply_to_feedback_id: 2, user_id: 7, description: 'ممنون' } as any,
    ]);
    const base = get.getMockImplementation()!;
    get.mockImplementation(async (url: string, config?: any) => {
      if (url !== '/ravi/v1/reviews') return base(url, config);
      return config.params.offset === 0
        ? { data: { list: page1 } }
        : { data: { list: [review(9, 4, 'نظر قدیمی صفحه دوم')], pageInfo: { isLastPage: true } } };
    });
    renderPage();
    await screen.findByText('نظر 1');
    fireEvent.click(screen.getByRole('button', { name: 'امتیاز پایین' }));
    await waitFor(() => expect(get).toHaveBeenCalledWith('/ravi/v1/reviews', { params: { limit: 10, offset: 10 } }));
  });

  it('asks the reply hook for the doctor-owned reply only', async () => {
    renderPage();
    await screen.findByText('عالی بود');
    expect(replyHook).toHaveBeenCalledWith(expect.objectContaining({ doctorSlug: 'dr-test', doctorUserId: '7', ownedByDoctorOnly: true }));
  });

  it('shows the doctor reply and asks before taking it down', async () => {
    const state = replyState({ reply: { id: 'r1', description: 'پاسخ من به بیمار', userId: '7' } });
    replyHook.mockImplementation(() => state);
    renderPage();
    expect((await screen.findAllByText('پاسخ من به بیمار')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('پاسخ شما').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByLabelText('ویرایش یا حذف پاسخ')[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'حذف پاسخ' }));
    expect(state.handleDelete).not.toHaveBeenCalled();
    const confirm = await screen.findByRole('dialog', { name: 'این پاسخ حذف شود؟' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'حذف پاسخ' }));
    await waitFor(() => expect(state.handleDelete).toHaveBeenCalledTimes(1));
  });

  it('offers «پاسخ» on an unanswered review', async () => {
    const state = replyState();
    replyHook.mockImplementation(() => state);
    renderPage();
    await screen.findByText('عالی بود');
    fireEvent.click(screen.getAllByRole('button', { name: 'پاسخ' })[0]);
    expect(state.openForm).toHaveBeenCalled();
  });

  it('answer-quality box: tells how many questions went unanswered and quotes one, then opens the report', async () => {
    const base = get.getMockImplementation()!;
    get.mockImplementation(async (url: string, config?: any) => {
      if (url === '/ravi/v1/doctors/me/answer-quality/available') return { data: true };
      if (url === '/ravi/v1/doctors/me/answer-quality')
        return {
          data: {
            data: {
              doctor_slug: 'dr-test',
              history: [],
              current_month: { month: '2026-11-01', n_books: 31, n_books_with_unanswered: 2, n_unanswered: 5, total_queries: 87, answered_queries: 82, answered_rate: 93.5 },
              insight: { id: 80, patient_message: 'عمل درمان قطعی دارد؟', doctor_response: null, category: null, missed_topic: 'نتیجه عمل', at: '2026-11-16T19:50:17Z', visit: { visit_at: '2026-11-16T19:30:00Z', patient: 'ع. خانی' } },
            },
          },
        };
      return base(url, config);
    });
    renderPage();
    const link = await screen.findByRole('link', { name: 'گزارش پاسخ به سؤال‌های بیماران' });
    expect(link).toHaveAttribute('href', '/dashboard/reviews/answer-quality');
    expect(await screen.findByText('۵ سؤال بیمار بی‌جواب ماند')).toBeInTheDocument();
    expect(screen.getByText('عمل درمان قطعی دارد؟')).toBeInTheDocument();
    expect(screen.getByText('دیدن گفتگو')).toBeInTheDocument();
    fireEvent.click(link);
    expect(localStorage.getItem('ravi_aq_seen_month')).toBe(`${new Date().getFullYear()}-${new Date().getMonth() + 1}`);
  });

  it('answer-quality box stays hidden when ravi says false', async () => {
    renderPage();
    await screen.findByText('عالی بود');
    expect(screen.queryByText('پاسخ به سؤال‌های بیماران')).not.toBeInTheDocument();
  });

  it('report flow: AI answer, then escalate to support', async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith('/objection-assessment')) return { data: { data: { reply: 'نظر طبق قوانین است' } } };
      if (url.endsWith('/objection-escalation')) return { data: { data: { id: 321 } } };
      return { data: {} };
    });
    renderPage();
    await screen.findByText('انتظار زیاد');
    fireEvent.click(screen.getAllByLabelText('بیشتر')[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'گزارش نظر' }));
    fireEvent.change(screen.getByPlaceholderText('علت گزارش را بنویسید...'), { target: { value: 'بیمار نیامده بود' } });
    fireEvent.click(screen.getByText('بررسی درخواست'));
    expect(await screen.findByText('نظر طبق قوانین است')).toBeInTheDocument();
    fireEvent.click(screen.getByText('درخواست بررسی توسط پشتیبان'));
    await waitFor(() => expect(screen.getByText(/تیکت ۳۲۱/)).toBeInTheDocument());
    expect(post).toHaveBeenCalledWith('/ravi/v1/feedbacks/2/objection-escalation', { reason: 'بیمار نیامده بود', reply: 'نظر طبق قوانین است' });
  });

  it('falls back to a support ticket when the AI assessment pilot is off', async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith('/objection-assessment')) {
        const error: any = new Error('x');
        error.response = { data: { error: { code: 'FEATURE_DISABLED', message: 'off' } } };
        throw error;
      }
      if (url.endsWith('/objections')) return { data: { data: { id: 99 } } };
      return { data: {} };
    });
    renderPage();
    await screen.findByText('انتظار زیاد');
    fireEvent.click(screen.getAllByLabelText('بیشتر')[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'گزارش نظر' }));
    fireEvent.change(screen.getByPlaceholderText('علت گزارش را بنویسید...'), { target: { value: 'اشتباه است' } });
    fireEvent.click(screen.getByText('بررسی درخواست'));
    expect(await screen.findByText(/شماره تیکت ۹۹/)).toBeInTheDocument();
  });

  it('sub-scores are not on the page; tapping the score opens «جزئیات امتیاز»', async () => {
    renderPage();
    await screen.findByText('عالی بود');
    expect(screen.queryByText('برخورد پزشک')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'جزئیات امتیاز' }));
    const sheet = screen.getByRole('dialog', { name: 'جزئیات امتیاز' });
    expect(sheet).toHaveTextContent('برخورد پزشک');
    expect(sheet).toHaveTextContent('رسیدگی پزشک و مشخص بودن مسیر درمان');
    fireEvent.keyDown(sheet, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'جزئیات امتیاز' })).not.toBeInTheDocument());
  });

  it('star distribution counts the loaded reviews and says how many', async () => {
    renderPage();
    await screen.findByText('عالی بود');
    expect(screen.getByLabelText(/توزیع امتیاز ۲ نظر اخیر/)).toBeInTheDocument();
  });

  it('marks reviews newer than the previous visit and draws the line after the last new one', async () => {
    localStorage.setItem('ravi_reviews_last_seen:dr-test', String(new Date('2026-11-11T12:00:00Z').getTime()));
    renderPage();
    await screen.findByText('عالی بود');
    const line = await screen.findByRole('separator');
    expect(line).toHaveTextContent('۱ نظر تازه از آخرین بازدید شما');
    expect(screen.getAllByLabelText('تازه')).toHaveLength(1);
    // the visit is moved to now for next time
    expect(Number(localStorage.getItem('ravi_reviews_last_seen:dr-test'))).toBeGreaterThan(Date.now() - 60_000);
  });

  it('first visit on this device: no «new» line', async () => {
    renderPage();
    await screen.findByText('عالی بود');
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
  });
});
