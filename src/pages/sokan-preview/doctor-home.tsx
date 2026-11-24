/**
 * Sokan before/after preview of the doctor home feed (`/_/`, mobile) — not a user page.
 * The real feed needs a logged-in doctor; this seeds the user store with the team's test
 * doctor and answers the feed's APIs from sample data (see sokanPreview/mockApi). Each
 * feed section is its own `data-preview` block. 404 unless SOKAN_PREVIEW=1.
 */
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { FeedAlertsSection } from '@/modules/doctorHome/components/feedAlertsSection';
import { FeedGreeting } from '@/modules/doctorHome/components/feedGreeting';
import { FeedGrowthPathSection, FeedGrowthPathSheets } from '@/modules/doctorHome/components/feedGrowthPathSection';
import { FeedReviewsSection } from '@/modules/doctorHome/components/feedReviewsSection';
import { FeedTodaySection } from '@/modules/doctorHome/components/feedTodaySection';
import { FeedWidgetsSection } from '@/modules/doctorHome/components/feedWidgetsSection';
import { ActiveSubscriptionsCard } from '@/modules/doctorHome/widgetSubscriptions/ActiveSubscriptionsCard';
import { DoctorHomeSheetLayoutProvider } from '@/modules/doctorHome/hooks/doctorHomeSheetLayout';
import { DoctorHomeAppModalProvider } from '@/modules/doctorHome/hooks/useDoctorHomeAppModal';
import { installPreviewMocks } from '@/modules/sokanPreview/mockApi';
import { PREVIEW_DOCTOR, sokanPreviewEnabled } from '@/modules/sokanPreview/registry';
import { useEffect, useState } from 'react';

const ONLINE_CENTER_ID = '5532';

const todayAt = (hour: number) => {
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
};

const SAMPLE_DOCTOR = {
  id: '1',
  name: PREVIEW_DOCTOR.name.split(' ')[0],
  family: PREVIEW_DOCTOR.name.split(' ').slice(1).join(' '),
  is_doctor: true,
  provider: {
    job_title: 'doctor',
    slug: PREVIEW_DOCTOR.slug,
    centers: [
      {
        id: ONLINE_CENTER_ID,
        name: 'ویزیت آنلاین',
        user_center_id: PREVIEW_DOCTOR.userCenterId,
        center_type: 1,
        type_id: 1,
        city: 'تهران',
        address: '',
      },
    ],
  },
};

const FIXTURES = [
  { match: /\/auth\/me/, data: { users: [SAMPLE_DOCTOR] } },
  { match: /\/hamdast\/me\/subscriptions\/[^/]+\/cancel/, data: { app_key: 'prescription', canceled: true, refunded: true, refund_amount: 1200000 } },
  {
    match: /\/hamdast\/me\/subscriptions/,
    data: {
      items: [
        {
          app_key: 'prescription', app_name: 'نسخهٔ الکترونیک', subscription_id: 's1', plan_title: 'اشتراک ماهانه', plan_amount: 1200000,
          interval: 'monthly', is_trial: false, subscription_at: '2026-11-20 08:00:00.000Z', ending_at: '2026-12-21 23:59:59.999Z',
          auto_renew: true, refund: { eligible: true, amount: 1200000, until: '2026-12-05T08:00:00.000Z' },
        },
        {
          app_key: 'secretary', app_name: 'منشی', subscription_id: 's2', plan_title: 'اشتراک سه ماهه', plan_amount: 3000000,
          interval: 'quarterly', is_trial: false, subscription_at: '2026-09-01 08:00:00.000Z', ending_at: '2026-12-03 23:59:59.999Z',
          auto_renew: true, refund: { eligible: false, amount: null, until: null },
        },
      ],
    },
  },
  {
    match: /\/allbooks/,
    data: {
      count: 3,
      books: [
        { book_id: '1', display_name: 'مریم رضایی', book_time_string: '۰۹:۳۰', from: todayAt(9), center_id: ONLINE_CENTER_ID, center_name: 'ویزیت آنلاین', book_status: 'booked', service_name: 'ویزیت آنلاین', payment_status: 'پرداخت‌شده', source_site: 'پذیرش۲۴' },
        { book_id: '2', display_name: 'علی محمدی', book_time_string: '۱۰:۰۰', from: todayAt(10), center_id: ONLINE_CENTER_ID, center_name: 'ویزیت آنلاین', book_status: 'booked', service_name: 'ویزیت آنلاین', payment_status: 'پرداخت‌شده', source_site: 'پذیرش۲۴' },
        { book_id: '3', display_name: 'سارا احمدی', book_time_string: '۱۱:۳۰', from: todayAt(11), center_id: ONLINE_CENTER_ID, center_name: 'ویزیت آنلاین', book_status: 'booked', service_name: 'ویزیت آنلاین', payment_status: 'در انتظار', source_site: 'پذیرش۲۴' },
      ],
    },
  },
  { match: /\/user-center-services/, data: [{ user_center_id: PREVIEW_DOCTOR.userCenterId, service_type_id: 8, can_booking: 1 }] },
  { match: /\/transactions\/balance/, data: { data: { balance: 1250000 } } },
  { match: /\/holidays/, data: [] },
  { match: /\/doctor\/vacation\//, data: [] },
  { match: /\/me\/messages/, data: { items: [{ id: 'n1', title: 'یادآوری ویزیت', body: 'سه نوبت آنلاین برای امروز دارید.', url: null, created_at: new Date().toISOString(), read: false }], unread_count: 1, next_cursor: null } },
  {
    match: /\/growth-opportunities/,
    data: {
      path: {
        completed_count: 2,
        total_count: 4,
        steps: [
          { state: 'done', title: 'تکمیل پروفایل', indicators: [{ label: 'عکس و بیوگرافی', value: 'کامل', status: 'ok' }] },
          { state: 'done', title: 'فعال‌سازی ویزیت آنلاین', indicators: [{ label: 'ویزیت آنلاین', value: 'فعال', status: 'ok' }] },
          { state: 'active', title: 'پاسخ به نظرات', indicators: [{ label: 'نظرات بی‌پاسخ', value: 3, status: 'improve' }] },
          { state: 'upcoming', title: 'نوبت‌های بیشتر', indicators: [{ label: 'ساعت‌های باز', value: 12, unit: 'ساعت', status: 'todo' }] },
        ],
      },
    },
  },
  { match: /\/feedbacks\/[^/]+\/replies/, data: { data: [] } },
  {
    match: /\/feedbacks\/doctors\//,
    data: {
      list: [
        { id: 'r1', description: 'برخورد بسیار خوب و توضیحات کامل. ممنونم.', created_at: new Date().toISOString(), like: 4, recommended: true, user_id: '10', user_name: 'کاربر پذیرش۲۴' },
        { id: 'r2', description: 'ویزیت به‌موقع انجام شد.', created_at: new Date(Date.now() - 86400000).toISOString(), like: 1, recommended: true, user_id: '11', user_name: 'کاربر پذیرش۲۴' },
      ],
      pageInfo: { page: 0, isLastPage: true },
    },
  },
  { match: /\/users\//, data: { users: [{ name: 'کاربر پذیرش۲۴' }] } },
  { match: /\/page-view/, data: { page_view: 1840 } },
  { match: /\/rate/, data: { quality_of_treatment: 4.8, doctor_encounter: 4.9, explanation_of_issue: 4.7, count_rates: 126 } },
  { match: /\/api\/v1\/widgets/, data: [{ id: 'w1', app: 'prescription' }, { id: 'w2', app: 'secretary' }] },
  {
    match: /\/api\/v1\/list/,
    data: [
      { app_key: 'prescription', title: 'نسخهٔ الکترونیک', subtitle: 'نسخه‌نویسی و ارسال به داروخانه', category: { key: 'visit', title: 'ویزیت' } },
      { app_key: 'secretary', title: 'منشی', subtitle: 'مدیریت نوبت‌ها', category: { key: 'manage', title: 'مدیریت مطب' } },
    ],
  },
  { match: /\/webhook\/v1\/centers/, data: [] },
];

/** Browser only, after hydration: the server's axios instances and user store are shared by
 * every page, and the seeded feed must not be compared against the empty server HTML. */
const useSampleDoctor = () => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    installPreviewMocks(FIXTURES);
    useUserInfoStore.setState({ isLogin: true, pending: false, doctorProfilePending: false, doctorSlugPending: false });
    useUserInfoStore.getState().setUserInfo(SAMPLE_DOCTOR);
    setReady(true);
  }, []);
  return ready;
};

const DoctorHomePreview = () => {
  const ready = useSampleDoctor();
  if (!ready) return <main className="min-h-screen bg-slate-50" />;
  return (
    <main className="flex min-h-screen flex-col gap-3 bg-slate-50 p-4">
      <DoctorHomeAppModalProvider>
      <DoctorHomeSheetLayoutProvider layout="mobile">
        <section data-preview="greeting">
          <FeedGreeting />
        </section>
        <section data-preview="alerts">
          <FeedAlertsSection />
        </section>
        <ActiveSubscriptionsCard />
        <section data-preview="today">
          <FeedTodaySection />
        </section>
        <section data-preview="reviews">
          <FeedReviewsSection />
        </section>
        <section data-preview="growth-path">
          <FeedGrowthPathSection />
        </section>
        <section data-preview="widgets">
          <FeedWidgetsSection />
        </section>
      </DoctorHomeSheetLayoutProvider>
      <FeedGrowthPathSheets />
      </DoctorHomeAppModalProvider>
    </main>
  );
};

export const getServerSideProps = () => (sokanPreviewEnabled() ? { props: {} } : { notFound: true });

export default DoctorHomePreview;
