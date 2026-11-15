import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { VisitFeeReportPage } from './visitFeeReportPage';

jest.mock('@/common/apis/client', () => ({ apiGatewayClient: {} }));

const replace = jest.fn();
let query: Record<string, string> = {};
jest.mock('next/router', () => ({
  useRouter: () => ({ isReady: true, query, asPath: '/visit-fee-report?x=1', replace, push: jest.fn() }),
}));

let store: any = { isLogin: true, pending: false, info: { id: '555' } };
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (sel: any) => sel(store) }));

const api = { list: jest.fn(), create: jest.fn(), replace: jest.fn(), get: jest.fn(), withdraw: jest.fn() };
jest.mock('./visitFeeReport', () => ({
  ...jest.requireActual('./visitFeeReport'),
  listReportableBookings: (...a: any[]) => api.list(...a),
  createReport: (...a: any[]) => api.create(...a),
  replaceReport: (...a: any[]) => api.replace(...a),
  getReport: (...a: any[]) => api.get(...a),
  withdrawReport: (...a: any[]) => api.withdraw(...a),
}));

const bk = (code: string, visit: string, reported = false) => ({ tracking_code: code, visit_at: visit, doctor_name: 'دکتر نمونه', center_name: 'مطب', report_id: reported ? 'r-1' : null, reported });

beforeEach(() => {
  jest.clearAllMocks();
  query = {};
  store = { isLogin: true, pending: false, info: { id: '555' } };
});

describe('VisitFeeReportPage', () => {
  it('بدون لاگین به صفحهٔ ورود می‌رود و برمی‌گردد به همین صفحه', async () => {
    store = { isLogin: false, pending: false, info: {} };
    render(<VisitFeeReportPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/login?redirect_url=${encodeURIComponent('/visit-fee-report?x=1')}`));
    expect(api.list).not.toHaveBeenCalled();
  });

  it('آخرین نوبت گذشته پیش‌انتخاب است؛ ثبت با مبلغ و دلیل درست می‌رود', async () => {
    api.list.mockResolvedValue([bk('OLD1', '2026-11-01T10:00:00Z'), bk('NEW2', '2026-11-10T10:00:00Z')]);
    api.create.mockResolvedValue({ id: 'abcd1234-0000', tracking_code: 'NEW2', reported_amount_toman: 500000, doctor_reason: 'extra_service', doctor_reason_text: null, status: 'received' });
    query = { source: 'support', source_ref: 'tk-9' };
    render(<VisitFeeReportPage />);
    await screen.findByText('۱. کدام نوبت؟');
    expect(api.list).toHaveBeenCalledWith('555');
    expect(screen.getByRole('radio', { name: /NEW2/ })).toHaveAttribute('aria-checked', 'true');

    fireEvent.change(screen.getByLabelText(/چقدر در مطب پرداخت/), { target: { value: '500000' } });
    expect(screen.getByText('پانصد هزار تومان')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'خدمت یا کار دیگری هم انجام شد' }));
    fireEvent.click(screen.getByRole('button', { name: 'ثبت گزارش' }));

    await screen.findByText('گزارش شما ثبت شد');
    expect(api.create).toHaveBeenCalledWith({ trackingCode: 'NEW2', amountToman: 500000, reason: 'extra_service', reasonText: '', source: 'support', sourceRef: 'tk-9' });
  });

  it('مبلغ خالی: خطا و بدون درخواست', async () => {
    api.list.mockResolvedValue([bk('NEW2', '2026-11-10T10:00:00Z')]);
    render(<VisitFeeReportPage />);
    await screen.findByText('۱. کدام نوبت؟');
    fireEvent.click(screen.getByRole('button', { name: 'ثبت گزارش' }));
    expect(await screen.findByText('مبلغ پرداختی را به تومان وارد کنید.')).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('قبلاً گزارش‌شده: ثبت دوباره ممکن نیست و «مشاهده» گزارش را باز می‌کند', async () => {
    api.list.mockResolvedValue([bk('DONE1', '2026-11-10T10:00:00Z', true), bk('NEW2', '2026-11-05T10:00:00Z')]);
    api.get.mockResolvedValue({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 300000, doctor_reason: null, doctor_reason_text: null, status: 'received' });
    render(<VisitFeeReportPage />);
    await screen.findByText('۱. کدام نوبت؟');
    expect(screen.getByRole('radio', { name: /NEW2/ })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByText('گزارش شده — مشاهده'));
    await screen.findByText('گزارش شما ثبت شد');
    expect(api.get).toHaveBeenCalledWith('r-1');
  });

  it('بدون نوبتِ قابل‌گزارش: پیام راهنما', async () => {
    api.list.mockResolvedValue([]);
    render(<VisitFeeReportPage />);
    expect(await screen.findByText('نوبتی برای گزارش پیدا نشد')).toBeInTheDocument();
  });
});
