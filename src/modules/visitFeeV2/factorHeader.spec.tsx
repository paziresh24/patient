import React from 'react';
/**
 * فاکتورِ نوبتِ نگه‌داشته‌شدهٔ «آزادسازی حق ویزیت»: سرویسِ جزئیاتِ نوبت هنوز چیزی ندارد، ولی سرِ فاکتور باید همان
 * عکسِ پزشک و همان نامِ مرکزی را نشان دهد که فاکتورِ قدیم نشان می‌دهد — نه دایرهٔ حروفِ اول و نه نامِ خامِ رکوردِ مرکز
 * (live 2026-11-17: «اتاق دیزاین محصول ۵۴۳-قانع» به‌جای «مطب دکتر محمدابراهیم قانع»).
 */
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FactorPage from '../../pages/factor/[centerId]/[bookId]';
import { picUserImageUrl } from '@/common/utils/picUserImageUrl';
import { saveVisitFeeV2State, VisitFeeV2State } from './visitFeeV2';

const SLUG = 'dr-nemoone';
const USER_ID = 777001;
var mockValidate = jest.fn();
var mockRows: any[] = [];

jest.mock('next/router', () => ({ useRouter: () => ({ query: { centerId: 'center-1', bookId: 'book-1' } }) }));
jest.mock('@/common/apis/services/booking/getBookDetails', () => ({
  getBooksTelemetry: {},
  // نوبتِ نگه‌داشته: سرویسِ جزئیاتِ نوبت هیچ ردیفی ندارد
  useBookDetailsQuery: () => ({ isSuccess: true, status: 'success', data: { data: { result: mockRows } } }),
}));
jest.mock('@/common/apis/services/doctor/validateDoctorSlug', () => ({ validateDoctorSlug: (slug: string) => mockValidate(slug) }));
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (selector: any) => selector({ isLogin: true, pending: false, info: {} }) }));
jest.mock('@/modules/login/context/loginModal', () => ({ useLoginModalContext: () => ({ handleOpenLoginModal: jest.fn() }) }));
jest.mock('@/modules/booking/views/factor/wrapper', () => ({ __esModule: true, default: () => <div data-testid="invoice" /> }));
jest.mock('@growthbook/growthbook-react', () => ({ useFeatureValue: (_k: string, d: any) => d }));
jest.mock('src/pages/_app', () => ({ growthbook: { setAttributes: jest.fn(), getAttributes: () => ({}) } }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));
jest.mock('@/common/components/layouts/seo', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/components/layouts/layoutWithHeaderAndFooter', () => ({ LayoutWithHeaderAndFooter: ({ children }: any) => children }));
jest.mock('@/common/hoc/withCsr', () => ({ withCSR: (fn: any) => fn }));
jest.mock('@/common/hoc/withServerUtils', () => ({ withServerUtils: (fn: any) => fn }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));

const held = (center: VisitFeeV2State['center']): VisitFeeV2State => ({
  v: 1,
  book_id: 'book-1',
  center_id: 'center-1',
  reservation_id: 'r-1',
  quote_token: 'q',
  hold_token: 'h',
  slot_from: '2026-11-21T07:30:00+03:30',
  doctor: { name: 'محمدابراهیم قانع', slug: SLUG },
  center,
});

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <FactorPage />
    </QueryClientProvider>,
  );

beforeEach(() => {
  localStorage.clear();
  mockRows = [];
  mockValidate.mockReset();
  mockValidate.mockResolvedValue({ owner_id: 'o', slug: SLUG, user_id: USER_ID });
});

describe('سرِ فاکتورِ نوبتِ نگه‌داشتهٔ حق ویزیت', () => {
  it('عکسِ پزشک از همان مسیرِ فاکتورِ قدیم (اسلاگ ⇒ user_id ⇒ pic)، نه دایرهٔ حروفِ اول', async () => {
    saveVisitFeeV2State(held({ name: 'اتاق دیزاین محصول ۵۴۳-قانع', type: 1 }));
    const { container } = mount();
    await waitFor(() => expect(container.querySelector(`img[src="${picUserImageUrl(USER_ID)}"]`)).not.toBeNull());
    expect(mockValidate).toHaveBeenCalledWith(SLUG);
  });

  it('مطبِ شخصی ⇒ «مطب · آدرس» (نامِ پزشک بالای کارت هست)، نه نامِ خامِ رکوردِ مرکز', async () => {
    saveVisitFeeV2State(held({ name: 'اتاق دیزاین محصول ۵۴۳-قانع', type: 1, address: 'تهران، شهر زیبای تهران' }));
    mount();
    await screen.findByText('مطب در تهران، شهر زیبای تهران');
    expect(screen.queryByText('اتاق دیزاین محصول ۵۴۳-قانع')).toBeNull();
  });

  it('بیمارستان/درمانگاه ⇒ همان نامِ مرکز', async () => {
    saveVisitFeeV2State(held({ name: 'درمانگاه نمونه', type: 2 }));
    mount();
    await screen.findByText('درمانگاه نمونه');
  });

  it('نگه‌داشتِ قدیمی بی نوعِ مرکز ⇒ نامِ ذخیره‌شده (fallback)', async () => {
    saveVisitFeeV2State(held({ name: 'اتاق دیزاین محصول ۵۴۳-قانع' }));
    mount();
    await screen.findByText('اتاق دیزاین محصول ۵۴۳-قانع');
  });
});

describe('مقاومت و اولویت', () => {
  it('دادهٔ ذخیره‌شدهٔ غیررشته‌ای (اسلاگ/نام) صفحه را نمی‌اندازد', async () => {
    saveVisitFeeV2State({ ...held({ name: { bad: 1 } as any, type: 1 }), doctor: { name: 42 as any, slug: { x: 1 } as any } });
    mount();
    await screen.findByTestId('factor-top-card');
    expect(mockValidate).not.toHaveBeenCalled();
  });

  it('ردیفِ جزئیاتِ نوبت هست و نگه‌داشت هم هست ⇒ center_name و اسلاگِ خودِ نوبت برنده‌اند', async () => {
    mockRows = [
      {
        doctor_name: 'محمدابراهیم',
        doctor_family: 'قانع',
        doctor_slug: 'row-slug',
        center_name: 'مطب دکتر محمدابراهیم قانع (ردیف)',
        book_time_string: '1405/08/30 08:00',
        expertises: [],
      },
    ];
    saveVisitFeeV2State(held({ name: 'اتاق دیزاین محصول ۵۴۳-قانع', type: 1 }));
    mount();
    await screen.findByText('مطب دکتر محمدابراهیم قانع (ردیف)');
    expect(screen.queryByText('مطب دکتر محمدابراهیم قانع')).toBeNull();
    expect(screen.queryByText('اتاق دیزاین محصول ۵۴۳-قانع')).toBeNull();
    await waitFor(() => expect(mockValidate).toHaveBeenCalledWith('row-slug'));
    expect(mockValidate).not.toHaveBeenCalledWith(SLUG);
    // نوبتِ rollout حتی با ردیفِ جزئیات کارتِ تازه را می‌گیرد (live 2026-11-19: بهرام اردانی کارتِ قدیم دید)
    expect(screen.getByTestId('factor-top-card')).toBeTruthy();
    expect(screen.queryByText('زمان نوبت')).toBeNull();
  });

  it('نوبتِ حضوریِ عادی (بی نگه‌داشت) ⇒ کارتِ تازه، با تخصصِ خودِ ردیف', async () => {
    mockRows = [{ doctor_name: 'الف', doctor_family: 'ب', center_name: 'درمانگاه قدیم', center: { type_id: 2 }, book_time_string: '1405/08/30 08:00', expertises: [{ alias_title: 'متخصص قلب' }] }];
    mount();
    await screen.findByText('درمانگاه قدیم');
    expect(screen.getByTestId('factor-top-card')).toBeTruthy();
    expect(screen.getByText('متخصص قلب')).toBeTruthy();
    expect(screen.queryByText('زمان نوبت')).toBeNull();
  });

  it('ویزیتِ آنلاین ⇒ همان کارتِ قدیم', async () => {
    mockRows = [{ doctor_name: 'الف', doctor_family: 'ب', center_name: 'مرکز آنلاین', book_time_string: '1405/08/30 08:00', book_params: { online_channel: 'eitaa' }, expertises: [] }];
    mount();
    await screen.findByText('مرکز آنلاین');
    expect(screen.queryByTestId('factor-top-card')).toBeNull();
  });
});
