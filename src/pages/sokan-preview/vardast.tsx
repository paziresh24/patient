/**
 * Sokan before/after preview of وردست (`/_/chats/`, mobile) — not a user page.
 * The real sheet opens over a Hami chat for a logged-in doctor with the vardast widget;
 * this seeds the doctor, answers the hamdast widget/workflow/actions calls from sample
 * data (see sokanPreview/mockApi) and opens the sheet. 404 unless SOKAN_PREVIEW=1.
 */
import { ChatAssistantDrawer } from '@/modules/hami/components/chatAssistantDrawer';
import { ChatAssistantPanel } from '@/modules/hami/components/chatAssistantPanel';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { installPreviewMocks } from '@/modules/sokanPreview/mockApi';
import { PREVIEW_DOCTOR, sokanPreviewEnabled } from '@/modules/sokanPreview/registry';
import { useEffect, useState } from 'react';

const CHAT_ID = 'sokan-preview';

const SAMPLE_DOCTOR = {
  id: '1',
  name: PREVIEW_DOCTOR.name,
  is_doctor: true,
  provider: { job_title: 'doctor', slug: PREVIEW_DOCTOR.slug, centers: [{ id: '5532', name: 'ویزیت آنلاین', user_center_id: PREVIEW_DOCTOR.userCenterId }] },
};

const FIXTURES = [
  { match: /\/auth\/me/, data: { users: [SAMPLE_DOCTOR] } },
  { match: /\/api\/v1\/widgets/, data: [{ id: 1, app: 'vardast', placement: ['vardast::CHAT'] }] },
  {
    match: /\/workflow\/vardast\/actions/,
    data: {
      appointment_id: '1001',
      actions: [
        { title: 'نسخهٔ الکترونیک', app_key: 'prescription', type: 'app_popup', parameters: { appointment_id: '1001' } },
        { title: 'درخواست آزمایش', app_key: 'lab', type: 'app_popup', parameters: { appointment_id: '1001' } },
      ],
    },
  },
  {
    match: /\/workflow\/vardast/,
    data: {
      appointment_id: '1001',
      message: [
        {
          content: 'نوبت امروز **مریم رضایی** برای ویزیت آنلاین ثبت شده است.',
          app: { key: 'vardast', name: 'وردست' },
          event: [
            { text: 'پروندهٔ بیمار پیدا شد', status: 'done' },
            { text: 'سابقهٔ نسخه‌ها بررسی شد', status: 'done' },
          ],
        },
        { content: 'در ویزیت قبلی (۲ هفته پیش) نسخهٔ آموکسی‌سیلین ثبت شده بود.', app: { key: 'vardast', name: 'وردست' } },
      ],
    },
  },
];

/** Browser only, after hydration (see doctor-home.tsx). */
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

const VardastPreview = () => {
  const ready = useSampleDoctor();
  if (!ready) return <main className="h-screen w-screen bg-slate-100" />;
  return (
    <main className="h-screen w-screen bg-slate-100">
      <ChatAssistantDrawer
        isActive
        chatId={CHAT_ID}
        defaultOpen
        panelContent={({ isOpen, hasChatWidget, isWidgetsLoading }) => (
          <div data-preview="vardast-panel" className="flex h-full min-h-0 flex-1 flex-col">
            <ChatAssistantPanel isOpen={isOpen} chatId={CHAT_ID} hasChatWidget={hasChatWidget} isWidgetsLoading={isWidgetsLoading} />
          </div>
        )}
      >
        <div className="flex h-full items-center justify-center text-sm text-slate-400">گفت‌وگوی حامی</div>
      </ChatAssistantDrawer>
    </main>
  );
};

export const getServerSideProps = () => (sokanPreviewEnabled() ? { props: {} } : { notFound: true });

export default VardastPreview;
