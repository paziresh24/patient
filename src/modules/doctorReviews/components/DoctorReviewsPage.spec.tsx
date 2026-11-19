import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
jest.mock('@/modules/rate-and-review/components/RaviDoctorReplyForm', () => ({
  useRaviDoctorReply: () => ({}),
  RaviDoctorReplyToolbarButton: () => null,
  RaviDoctorReplyPanel: () => null,
}));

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

beforeEach(() => {
  get.mockReset();
  post.mockReset();
  get.mockImplementation(async (url: string) => {
    if (url === '/ravi/v1/doctors/me') return { data: { slug: 'dr-test', user_id: 7 } };
    if (url === '/ravi/v1/reviews') return { data: { list: [review(1, 5, 'عالی بود'), review(2, 2, 'انتظار زیاد')], pageInfo: { isLastPage: true } } };
    if (url.startsWith('/ravi/v1/rate/doctor/')) return { data: { list: [{ quality_of_treatment: 4, doctor_encounter: 4, explanation_of_issue: 4 }], count_rates: 12 } };
    if (url.startsWith('/ravi/v1/avg-waiting-time/')) return { data: { list: [] } };
    if (url === '/ravi/v1/doctors/me/feedback-report') throw new Error('403');
    if (url === '/ravi/v1/summary-to-doc') return { data: { output: 'نکات مثبت:\n- مودب\nنکات منفی:\n- شلوغ' } };
    return { data: {} };
  });
});

describe('DoctorReviewsPage', () => {
  it('shows stats, the legacy summary and every review (private ones flagged)', async () => {
    renderPage();
    expect(await screen.findByText('عالی بود')).toBeInTheDocument();
    expect(screen.getByText('انتظار زیاد')).toBeInTheDocument();
    expect(screen.getByText('۱۲')).toBeInTheDocument();
    expect(screen.getAllByText('قابل نمایش فقط به درمانگر')).toHaveLength(1);
    expect(await screen.findByText('مودب')).toBeInTheDocument();
    expect(screen.getByText('شلوغ')).toBeInTheDocument();
  });

  it('negative filter keeps only low-rated reviews', async () => {
    renderPage();
    await screen.findByText('عالی بود');
    fireEvent.change(screen.getByLabelText('نوع نظرات'), { target: { value: 'negative' } });
    expect(screen.queryByText('عالی بود')).not.toBeInTheDocument();
    expect(screen.getByText('انتظار زیاد')).toBeInTheDocument();
  });

  it('report flow: AI answer, then escalate to support', async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith('/objection-assessment')) return { data: { data: { reply: 'نظر طبق قوانین است' } } };
      if (url.endsWith('/objection-escalation')) return { data: { data: { id: 321 } } };
      return { data: {} };
    });
    renderPage();
    await screen.findByText('انتظار زیاد');
    fireEvent.click(screen.getAllByLabelText('گزینه‌های بیشتر')[0]);
    fireEvent.click(screen.getByText('گزارش تخلف یا خطا'));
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
    fireEvent.click(screen.getAllByLabelText('گزینه‌های بیشتر')[0]);
    fireEvent.click(screen.getByText('گزارش تخلف یا خطا'));
    fireEvent.change(screen.getByPlaceholderText('علت گزارش را بنویسید...'), { target: { value: 'اشتباه است' } });
    fireEvent.click(screen.getByText('بررسی درخواست'));
    expect(await screen.findByText(/شماره تیکت ۹۹/)).toBeInTheDocument();
  });
});
