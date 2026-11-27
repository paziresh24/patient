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
    await screen.findByRole('button', { name: 'ثبت گزارش' });
    expect(api.list).toHaveBeenCalledWith('555');
    fireEvent.click(screen.getByText('تغییر نوبت'));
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
    await screen.findByRole('button', { name: 'ثبت گزارش' });
    fireEvent.click(screen.getByRole('button', { name: 'ثبت گزارش' }));
    expect(await screen.findByText('مبلغ پرداختی را به تومان وارد کنید.')).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('قبلاً گزارش‌شده: ثبت دوباره ممکن نیست و «مشاهده» گزارش را باز می‌کند', async () => {
    api.list.mockResolvedValue([bk('DONE1', '2026-11-10T10:00:00Z', true), bk('NEW2', '2026-11-05T10:00:00Z')]);
    api.get.mockResolvedValue({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 300000, doctor_reason: null, doctor_reason_text: null, status: 'received' });
    render(<VisitFeeReportPage />);
    await screen.findByRole('button', { name: 'ثبت گزارش' });
    fireEvent.click(screen.getByText('تغییر نوبت'));
    expect(screen.getByRole('radio', { name: /NEW2/ })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByText('مشاهدهٔ گزارش'));
    await screen.findByText('گزارش شما ثبت شد');
    expect(api.get).toHaveBeenCalledWith('r-1');
  });

  it('بدون نوبتِ قابل‌گزارش: پیام راهنما', async () => {
    api.list.mockResolvedValue([]);
    render(<VisitFeeReportPage />);
    expect(await screen.findByText('نوبتی برای گزارش پیدا نشد')).toBeInTheDocument();
  });

  it('کد پیگیریِ لینک در فهرست نیست: هیچ نوبتی خودکار انتخاب نمی‌شود، بنر می‌آید و ثبت بدون انتخاب رد می‌شود', async () => {
    api.list.mockResolvedValue([bk('OLD1', '2026-11-01T10:00:00Z'), bk('NEW2', '2026-11-10T10:00:00Z')]);
    query = { tracking_code: 'FUTURE9' };
    render(<VisitFeeReportPage />);
    expect(await screen.findByTestId('vfr-unmatched')).toBeInTheDocument();
    for (const r of screen.getAllByRole('radio', { name: /کد پیگیری/ })) expect(r).toHaveAttribute('aria-checked', 'false');
    fireEvent.change(screen.getByLabelText(/چقدر در مطب پرداخت/), { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: 'ثبت گزارش' }));
    expect(await screen.findByText('یک نوبت انتخاب کنید.')).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio', { name: /OLD1/ }));
    expect(screen.queryByTestId('vfr-unmatched')).not.toBeInTheDocument();
  });

  it('کد پیگیریِ لینک قبلاً گزارش شده: مستقیم نمای «ثبت شد» همان گزارش', async () => {
    api.list.mockResolvedValue([bk('DONE1', '2026-11-10T10:00:00Z', true), bk('NEW2', '2026-11-12T10:00:00Z')]);
    api.get.mockResolvedValue({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 300000, doctor_reason: 'none_given', doctor_reason_text: null, status: 'received' });
    query = { tracking_code: 'DONE1' };
    render(<VisitFeeReportPage />);
    expect(await screen.findByText('گزارش شما ثبت شد')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('r-1');
    expect(screen.getByText('توضیحی ندادند')).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('ویرایش: PUT با همان گزارش و بازگشت به «ثبت شد»', async () => {
    api.list.mockResolvedValue([bk('DONE1', '2026-11-10T10:00:00Z', true)]);
    api.get.mockResolvedValue({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 300000, doctor_reason: null, doctor_reason_text: null, status: 'received' });
    api.replace.mockResolvedValue({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 400000, doctor_reason: null, doctor_reason_text: null, status: 'received' });
    query = { tracking_code: 'DONE1' };
    render(<VisitFeeReportPage />);
    fireEvent.click(await screen.findByText('ویرایش گزارش'));
    fireEvent.change(screen.getByLabelText(/چقدر در مطب پرداخت/), { target: { value: '400000' } });
    fireEvent.click(screen.getByRole('button', { name: 'ذخیرهٔ تغییرات' }));
    await screen.findByText('گزارش شما ثبت شد');
    expect(api.replace).toHaveBeenCalledWith('r-1', expect.objectContaining({ trackingCode: 'DONE1', amountToman: 400000 }));
  });

  it('پس‌گرفتن با تأیید', async () => {
    api.list.mockResolvedValue([bk('DONE1', '2026-11-10T10:00:00Z', true)]);
    api.get.mockResolvedValue({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 300000, doctor_reason: null, doctor_reason_text: null, status: 'received' });
    api.withdraw.mockResolvedValue(undefined);
    query = { tracking_code: 'DONE1' };
    render(<VisitFeeReportPage />);
    fireEvent.click(await screen.findByText('پس‌گرفتن گزارش'));
    fireEvent.click(screen.getByText('بله، پس بگیر'));
    expect(await screen.findByText('گزارش پس گرفته شد')).toBeInTheDocument();
    expect(api.withdraw).toHaveBeenCalledWith('r-1');
  });

  it('خطای بارگذاری و تلاش دوباره', async () => {
    api.list.mockRejectedValueOnce(new Error('x')).mockResolvedValue([]);
    render(<VisitFeeReportPage />);
    fireEvent.click(await screen.findByText('تلاش دوباره'));
    expect(await screen.findByText('نوبتی برای گزارش پیدا نشد')).toBeInTheDocument();
  });

  it('ثبت موفق و بعد خطای تازه‌کردنِ فهرست: نمای «ثبت شد» می‌ماند', async () => {
    api.list.mockResolvedValueOnce([bk('NEW2', '2026-11-10T10:00:00Z')]).mockRejectedValue(new Error('x'));
    api.create.mockResolvedValue({ id: 'abcd1234-0000', tracking_code: 'NEW2', reported_amount_toman: 500000, doctor_reason: null, doctor_reason_text: null, status: 'received' });
    render(<VisitFeeReportPage />);
    await screen.findByRole('button', { name: 'ثبت گزارش' });
    fireEvent.change(screen.getByLabelText(/چقدر در مطب پرداخت/), { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: 'ثبت گزارش' }));
    await screen.findByText('گزارش شما ثبت شد');
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
    expect(screen.getByText('گزارش شما ثبت شد')).toBeInTheDocument();
    expect(screen.queryByText('خطا در دریافت اطلاعات')).toBeNull();
  });

  it('نوبتِ لینک در فهرست نیست و کاربر نوبت دیگری را انتخاب کرد: source_ref لینک همراهش نمی‌رود', async () => {
    api.list.mockResolvedValue([bk('OLD1', '2026-11-01T10:00:00Z')]);
    api.create.mockResolvedValue({ id: 'abcd1234-0000', tracking_code: 'OLD1', reported_amount_toman: 500000, doctor_reason: null, doctor_reason_text: null, status: 'received' });
    query = { tracking_code: 'FUTURE9', source: 'receipt', source_ref: 'bk-A' };
    render(<VisitFeeReportPage />);
    fireEvent.click(await screen.findByRole('radio', { name: /OLD1/ }));
    fireEvent.change(screen.getByLabelText(/چقدر در مطب پرداخت/), { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: 'ثبت گزارش' }));
    await screen.findByText('گزارش شما ثبت شد');
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ trackingCode: 'OLD1', source: 'receipt', sourceRef: undefined }));
  });

  it('همهٔ نوبت‌ها گزارش شده و لینکی نیست: فرمِ بی‌نتیجه نشان داده نمی‌شود', async () => {
    api.list.mockResolvedValue([bk('DONE1', '2026-11-10T10:00:00Z', true)]);
    render(<VisitFeeReportPage />);
    expect(await screen.findByTestId('vfr-all-reported')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ثبت گزارش' })).toBeNull();
  });

  it('عکس پزشک از doctor_user_id (مثل قبض)؛ بی‌شناسه حرف اول', async () => {
    api.list.mockResolvedValue([{ ...bk('NEW2', '2026-11-10T10:00:00Z'), doctor_user_id: '14985374' }, bk('OLD1', '2026-11-01T10:00:00Z')]);
    render(<VisitFeeReportPage />);
    await screen.findByRole('button', { name: 'ثبت گزارش' });
    const img = screen.getByTestId('vfr-avatar-img');
    expect(img.getAttribute('src')).toContain('/14985374');
  });

  it('گزارش در حال بررسی: برچسب و بدون دکمهٔ ویرایش و پس‌گرفتن', async () => {
    api.list.mockResolvedValue([bk('DONE1', '2026-11-10T10:00:00Z', true)]);
    api.get.mockResolvedValue({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 300000, doctor_reason: null, doctor_reason_text: null, status: 'received', editable: false, withdrawable: false, review_stage: 'reviewing' });
    query = { tracking_code: 'DONE1' };
    render(<VisitFeeReportPage />);
    expect((await screen.findByTestId('vfr-stage')).textContent).toBe('در حال بررسی');
    expect(screen.queryByText('ویرایش گزارش')).toBeNull();
    expect(screen.queryByText('پس‌گرفتن گزارش')).toBeNull();
  });

  it('فیلدهای تازه نیامده (بک‌اند قدیمی): دکمه‌ها مثل قبل هستند', async () => {
    api.list.mockResolvedValue([bk('DONE1', '2026-11-10T10:00:00Z', true)]);
    api.get.mockResolvedValue({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 300000, doctor_reason: null, doctor_reason_text: null, status: 'received' });
    query = { tracking_code: 'DONE1' };
    render(<VisitFeeReportPage />);
    expect(await screen.findByText('ویرایش گزارش')).toBeInTheDocument();
    expect(screen.getByText('پس‌گرفتن گزارش')).toBeInTheDocument();
    expect(screen.queryByTestId('vfr-stage')).toBeNull();
  });

  it('ویرایش و همان لحظه قفل شد (report_locked): نمای ثبت شد بدون دکمه‌ها و پیام', async () => {
    const { VisitFeeReportError } = jest.requireActual('./visitFeeReport');
    api.list.mockResolvedValue([bk('DONE1', '2026-11-10T10:00:00Z', true)]);
    api.get
      .mockResolvedValueOnce({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 300000, doctor_reason: null, doctor_reason_text: null, status: 'received', editable: true, withdrawable: true, review_stage: 'pending' })
      .mockResolvedValue({ id: 'r-1', tracking_code: 'DONE1', reported_amount_toman: 300000, doctor_reason: null, doctor_reason_text: null, status: 'received', editable: false, withdrawable: false, review_stage: 'reviewing' });
    api.replace.mockRejectedValue(new VisitFeeReportError('report_locked', 'بررسی گزارش شروع شده و دیگر قابل ویرایش نیست.', 409));
    query = { tracking_code: 'DONE1' };
    render(<VisitFeeReportPage />);
    fireEvent.click(await screen.findByText('ویرایش گزارش'));
    fireEvent.click(screen.getByRole('button', { name: 'ذخیرهٔ تغییرات' }));
    expect(await screen.findByTestId('vfr-stage')).toBeInTheDocument();
    expect(screen.getByText('بررسی گزارش شروع شده و دیگر قابل ویرایش نیست.')).toBeInTheDocument();
    expect(screen.queryByText('ویرایش گزارش')).toBeNull();
  });

  it('مبلغ بزرگ بدون کرش به حروف درمی‌آید (تبدیل محلی، مستقل از locale)', async () => {
    api.list.mockResolvedValue([bk('NEW2', '2026-11-10T10:00:00Z')]);
    render(<VisitFeeReportPage />);
    await screen.findByRole('button', { name: 'ثبت گزارش' });
    fireEvent.change(screen.getByLabelText(/چقدر در مطب پرداخت/), { target: { value: '999999999' } });
    expect(screen.getByText('نهصد و نود و نه میلیون و نهصد و نود و نه هزار و نهصد و نود و نه تومان')).toBeInTheDocument();
  });

  it('«تغییر نوبت» مودال باز می‌کند؛ انتخاب ردیف مودال را می‌بندد', async () => {
    api.list.mockResolvedValue([bk('OLD1', '2026-11-01T10:00:00Z'), bk('NEW2', '2026-11-10T10:00:00Z')]);
    render(<VisitFeeReportPage />);
    await screen.findByRole('button', { name: 'ثبت گزارش' });
    fireEvent.click(screen.getByText('تغییر نوبت'));
    const radio = screen.getByRole('radio', { name: /OLD1/ });
    expect(radio).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(radio);
    expect(screen.queryByRole('radio', { name: /OLD1/ })).toBeNull();
    expect(screen.getByText('دکتر نمونه')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ثبت گزارش' })).toBeInTheDocument();
  });
});
