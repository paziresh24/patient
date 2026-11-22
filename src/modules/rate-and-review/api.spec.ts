import { apiGatewayClient, raviApisClient } from '@/common/apis/client';
import { fetchDoctorRate } from '@/common/apis/services/reviews/rateDoctor';
import {
  deleteFeedback,
  editFeedback,
  fetchFeedbackReply,
  fetchMyFeedbacks,
  fetchRateSummary,
  fetchReviewPage,
  fetchShareCommentUrl,
  reportFeedback,
  submitLikeRate,
} from './api';

jest.mock('@/common/apis/client', () => ({
  apiGatewayClient: { get: jest.fn(), post: jest.fn() },
  raviApisClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock('@/common/apis/services/reviews/rateDoctor', () => ({
  fetchDoctorRate: jest.fn(),
}));

jest.mock('@/common/utils/formatRelativeFeedbackTime', () => ({
  enrichReviewResponseWithRelativeTime: (list: unknown[]) => list,
}));

const mockedGet = raviApisClient.get as jest.Mock;
const mockedPost = raviApisClient.post as jest.Mock;
const mockedPatch = raviApisClient.patch as jest.Mock;
const mockedDelete = raviApisClient.delete as jest.Mock;
const mockedFetchDoctorRate = fetchDoctorRate as jest.Mock;

const mockedGatewayGet = apiGatewayClient.get as jest.Mock;
const mockedGatewayPost = apiGatewayClient.post as jest.Mock;

describe('rate-and-review api', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fetchRateSummary maps doctor rate response', async () => {
    mockedFetchDoctorRate.mockResolvedValueOnce({
      hide_rates: true,
      count_rates: 502,
      comments_count: 485,
      doctor_encounter: 4.1,
      explanation_of_issue: 4.3,
      quality_of_treatment: 4.5,
    });

    await expect(fetchRateSummary('dr-test')).resolves.toEqual({
      hideRates: true,
      count: 502,
      items: [
        { label: 'برخورد مناسب', value: 4.1 },
        { label: 'توضیح درخصوص درمان و بیماری', value: 4.3 },
        { label: 'رسیدگی پزشک و مشخص بودن مسیر درمان', value: 4.5 },
      ],
    });

    expect(mockedFetchDoctorRate).toHaveBeenCalledWith('dr-test');
  });

  it('fetchRateSummary uses count_rates not comments_count', async () => {
    mockedFetchDoctorRate.mockResolvedValueOnce({
      count_rates: 502,
      comments_count: 485,
      doctor_encounter: 4.9,
      explanation_of_issue: 4.9,
      quality_of_treatment: 4.9,
    });

    await expect(fetchRateSummary('دکتر-زهرا-رجبلی')).resolves.toMatchObject({
      count: 502,
    });
  });

  it('fetchRateSummary maps hide field when hide_rates is absent', async () => {
    mockedFetchDoctorRate.mockResolvedValueOnce({
      hide: 1,
      count_rates: 3,
      doctor_encounter: 4,
      explanation_of_issue: 4,
      quality_of_treatment: 4,
    });

    await expect(fetchRateSummary('dr-hide')).resolves.toMatchObject({
      hideRates: true,
      count: 3,
    });
  });

  it('fetchRateSummary returns null when doctor rate summary is not found', async () => {
    mockedFetchDoctorRate.mockRejectedValueOnce({
      isAxiosError: true,
      response: { data: { error: { code: 'RATE_NOT_FOUND', message: 'doctor rate summary not found' } } },
    });

    await expect(fetchRateSummary('dr-missing')).resolves.toBeNull();
  });

  it('fetchReviewPage requests feedbacks with filter params', async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        data: [{ id: '1', description: 'test' }],
        meta: { offset: 0, total: 1, hasNext: false },
      },
    });

    const page = await fetchReviewPage('dr-test', {
      offset: 0,
      limit: 10,
      filter: 'negative',
      centerId: 'c1',
    });

    expect(mockedGet).toHaveBeenCalledWith('/ravi/v1/feedbacks/doctors/dr-test', {
      params: {
        filter: 'negative',
        limit: 10,
        offset: 0,
        user_id: undefined,
        center_id: 'c1',
        search: undefined,
      },
    });
    expect(page.list).toHaveLength(1);
    expect(page.hasMore).toBe(false);
  });

  it('fetchReviewPage forwards the search term so the server searches all reviews of the doctor', async () => {
    mockedGet.mockResolvedValueOnce({ data: { data: [], meta: { offset: 0, total: 0, hasNext: false } } });

    await fetchReviewPage('dr-test', { offset: 0, limit: 10, filter: 'default', search: 'ویزین' });

    expect(mockedGet).toHaveBeenCalledWith('/ravi/v1/feedbacks/doctors/dr-test', {
      params: expect.objectContaining({ filter: 'default', search: 'ویزین' }),
    });
  });

  it('submitLikeRate posts to ravi-apis feedbacks likes endpoint', async () => {
    mockedPost.mockResolvedValueOnce({ status: 200, data: {} });
    await submitLikeRate({ feedbackId: 'fb-like', rate: 3, userId: '2123019' });
    expect(mockedPost).toHaveBeenCalledWith(
      '/ravi/v1/feedbacks/fb-like/likes',
      { rate: 3, user_id: '2123019' },
      { withCredentials: true },
    );
  });

  it('editFeedback patches description on feedbacks webservice', async () => {
    mockedPatch.mockResolvedValueOnce({ data: {} });
    await editFeedback({ feedbackId: 'fb-1', description: 'updated' });
    expect(mockedPatch).toHaveBeenCalledWith(
      '/ravi/v1/feedbacks/fb-1/description',
      { description: 'updated' },
      { withCredentials: true },
    );
  });

  it('deleteFeedback calls delete endpoint', async () => {
    mockedDelete.mockResolvedValueOnce({ data: {} });
    await deleteFeedback('fb-2');
    expect(mockedDelete).toHaveBeenCalledWith('/ravi/v1/feedbacks/fb-2', { withCredentials: true });
  });

  it('fetchMyFeedbacks requests patients/me with pagination', async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        data: [{ id: 1, book_id: 'book-1', doctor_slug: 'dr-test', description: 'متن', replies: [] }],
        meta: {
          userId: 2123019,
          count: 1,
          limit: 20,
          offset: 0,
          total: 1,
          hasNext: false,
          nextOffset: null,
        },
      },
    });

    const page = await fetchMyFeedbacks({ limit: 20, offset: 0 });
    expect(mockedGet).toHaveBeenCalledWith('/ravi/v1/feedbacks/patients/me', {
      params: { limit: 20, offset: 0, _nocache: expect.any(String) },
      withCredentials: true,
    });
    expect(page.data).toHaveLength(1);
    expect(page.meta.total).toBe(1);
  });

  it('fetchMyFeedbacks never reuses a URL, so the CDN cannot serve another user this personal list', async () => {
    mockedGet.mockResolvedValue({ data: {} });

    await fetchMyFeedbacks({ limit: 50, offset: 0 });
    await fetchMyFeedbacks({ limit: 50, offset: 0 });

    const keys = mockedGet.mock.calls.slice(-2).map(call => (call[1] as any).params._nocache);
    expect(keys[0]).not.toBe(keys[1]);
  });

  it('reportFeedback posts reason + details to ravi-apis feedbacks/report', async () => {
    mockedPost.mockResolvedValueOnce({ data: { data: { status: 'ticketed', ticket_id: '9', message: 'ok' } } });
    const result = await reportFeedback({
      feedbackId: 'fb-3',
      slug: 'dr-test',
      feedbackDescription: 'متن نظر',
      reportDescription: 'توضیح بیشتر',
      reportReason: 'موارد دیگر',
      userId: '2123019',
    });

    expect(mockedPost).toHaveBeenCalledWith(
      '/ravi/v1/feedbacks/report',
      { feedback_id: 'fb-3', report_text: 'دلیل گزارش: موارد دیگر - توضیح بیشتر' },
      { withCredentials: true, timeout: 20000 },
    );
    expect(mockedGatewayPost).not.toHaveBeenCalled();
    expect(result.status).toBe('ticketed');
  });

  it('reportFeedback sends a >=10 char report_text even for a short preset reason', async () => {
    mockedPost.mockResolvedValueOnce({ data: { data: { status: 'rejected', ticket_id: null, message: 'no' } } });
    await reportFeedback({
      feedbackId: 'fb-4',
      reportDescription: '',
      reportReason: 'غیرواقعی',
    });

    const body = mockedPost.mock.calls[0][1];
    expect(body.feedback_id).toBe('fb-4');
    expect(body.report_text).toBe('دلیل گزارش: غیرواقعی');
    expect(body.report_text.length).toBeGreaterThanOrEqual(10);
  });

  it('fetchFeedbackReply requests ravi-apis replies for that feedback id', async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'reply-1',
            description: 'پاسخ پزشک',
            user_id: 'doc-9',
            delete: 0,
            reply_to_feedback_id: 'fb-10',
            doctor_slug: 'dr-test',
          },
        ],
      },
    });

    await expect(fetchFeedbackReply('dr-test', 'fb-10')).resolves.toEqual({
      id: 'reply-1',
      description: 'پاسخ پزشک',
      userId: 'doc-9',
    });

    expect(mockedGet).toHaveBeenCalledWith('/ravi/v1/feedbacks/fb-10/replies', {
      params: { limit: 50, offset: 0 },
    });
    expect(mockedGatewayGet).not.toHaveBeenCalled();
  });

  it('fetchFeedbackReply with ownerUserId ignores a patient reply under the same review', async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        data: [
          { id: 'doc-reply', description: 'پاسخ پزشک', user_id: 'doc-9', delete: 0, reply_to_feedback_id: 'fb-10', doctor_slug: 'dr-test', created_at: '2026-02-26T00:40:27.000Z' },
          { id: 'patient-reply', description: 'نظر بیمار', user_id: 'pat-1', delete: 0, reply_to_feedback_id: 'fb-10', doctor_slug: 'dr-test' },
        ],
      },
    });
    await expect(fetchFeedbackReply('dr-test', 'fb-10', 'doc-9')).resolves.toEqual({
      id: 'doc-reply',
      description: 'پاسخ پزشک',
      userId: 'doc-9',
      createdAt: '2026-02-26T00:40:27.000Z',
    });

    mockedGet.mockResolvedValueOnce({
      data: { data: [{ id: 'patient-reply', description: 'نظر بیمار', user_id: 'pat-1', delete: 0, reply_to_feedback_id: 'fb-10', doctor_slug: 'dr-test' }] },
    });
    await expect(fetchFeedbackReply('dr-test', 'fb-10', 'doc-9')).resolves.toBeNull();
  });

  it('fetchFeedbackReply returns null when reply has no description', async () => {
    mockedGet.mockResolvedValueOnce({ data: { data: [{ id: 'reply-2', delete: 0 }] } });
    await expect(fetchFeedbackReply('dr-test', 'fb-11')).resolves.toBeNull();

    mockedGet.mockResolvedValueOnce({
      data: {
        data: [{ id: 'reply-ws', description: '   ', delete: 0, reply_to_feedback_id: 'fb-11', doctor_slug: 'dr-test' }],
      },
    });
    await expect(fetchFeedbackReply('dr-test', 'fb-11')).resolves.toBeNull();
  });

  it('fetchFeedbackReply returns null for another doctor or parent', async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'reply-3',
            description: 'متن',
            delete: 0,
            reply_to_feedback_id: 'fb-10',
            doctor_slug: 'other-doc',
          },
        ],
      },
    });
    await expect(fetchFeedbackReply('dr-test', 'fb-10')).resolves.toBeNull();

    mockedGet.mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'reply-4',
            description: 'متن',
            delete: 0,
            reply_to_feedback_id: 'other-fb',
            doctor_slug: 'dr-test',
          },
        ],
      },
    });
    await expect(fetchFeedbackReply('dr-test', 'fb-10')).resolves.toBeNull();
  });

  it('fetchFeedbackReply skips empty drafts and keeps the newest own reply', async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        data: [
          { id: 'old-empty', delete: 0, reply_to_feedback_id: '5547595', doctor_slug: 'دکتر-بنیامین-رحیمی' },
          {
            id: 'old-text',
            description: 'قدیمی',
            delete: 0,
            reply_to_feedback_id: '5547595',
            doctor_slug: 'دکتر-بنیامین-رحیمی',
          },
          {
            id: 'new-text',
            description: 'جدید',
            user_id: '9',
            delete: 0,
            reply_to_feedback_id: '5547595',
            doctor_slug: 'دکتر-بنیامین-رحیمی',
          },
        ],
      },
    });
    await expect(fetchFeedbackReply('دکتر-بنیامین-رحیمی', '5547595')).resolves.toEqual({
      id: 'new-text',
      description: 'جدید',
      userId: '9',
    });
  });

  it('fetchFeedbackReply returns null for deleted replies', async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        data: [{ id: 'reply-5', description: 'متن', delete: 1, reply_to_feedback_id: 'fb-10', doctor_slug: 'dr-test' }],
      },
    });
    await expect(fetchFeedbackReply('dr-test', 'fb-10')).resolves.toBeNull();
  });

  it('fetchShareCommentUrl requests ravi-apis share doctors endpoint', async () => {
    mockedGet.mockResolvedValueOnce({ data: { url: 'https://l.p4z.ir/wTAEYT' } });

    await expect(fetchShareCommentUrl('dr-mdehghani', '5693691')).resolves.toBe('https://l.p4z.ir/wTAEYT');

    expect(mockedGet).toHaveBeenCalledWith('/ravi/v1/share/doctors/dr-mdehghani/5693691');
  });

  it('fetchShareCommentUrl returns null when url is missing', async () => {
    mockedGet.mockResolvedValueOnce({ data: {} });
    await expect(fetchShareCommentUrl('dr-test', '123')).resolves.toBeNull();
  });
});
