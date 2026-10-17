import { useMemo } from 'react';
import { useRouter } from 'next/router';

import Button from '@/common/components/atom/button';
import Text from '@/common/components/atom/text';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { CENTERS } from '@/common/types/centers';
import { useDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import { useFactorDoctorData } from '@/modules/booking/hooks/factor/useFactorDoctorData';

const CHECKLIST = [
  'بررسی اینکه علائم قبلی کاملاً برطرف شده‌اند',
  'تنظیم یا قطع تدریجی دارو، در صورت نیاز',
  'پیشگیری از برگشت علائم پیش از اینکه دیر شود',
];

/**
 * Landing page behind the return-visit reminder SMS/chat message: explains why the
 * patient is here, then one click takes them to the existing online-visit invoice page
 * (`/factor/v2/<slug>/<serviceId>`), which already handles availability, login and
 * payment — nothing re-implemented here. Copy/layout follow the approved mockup; colors
 * use this site's own brand (primary blue) instead of the mockup tool's placeholder palette.
 */
const ReturnVisitLanding = () => {
  const router = useRouter();
  const doctorSlug = typeof router.query.slug === 'string' ? router.query.slug : '';

  const { fullName } = useFactorDoctorData(doctorSlug);
  const doctorName = useMemo(() => [fullName.data?.name, fullName.data?.family].filter(Boolean).join(' '), [fullName.data]);
  const doctorInitials = useMemo(() => [fullName.data?.name?.[0], fullName.data?.family?.[0]].filter(Boolean).join(''), [fullName.data]);

  const services = useDoctorCenterServices(doctorSlug, CENTERS.CONSULT);
  const bookableServiceId = services.data?.find(item => item.can_booking)?.service.id;
  const noServiceAvailable = services.isFetched && !bookableServiceId;

  const handleContinue = () => {
    if (!doctorSlug) return;
    router.push(`/factor/v2/${doctorSlug}/${bookableServiceId ?? ''}`);
  };

  return (
    <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} showFooter={false} className="lg:bg-slate-50">
      <Seo title="چرا دوباره ویزیت لازم است" noIndex />

      <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-5 pt-8">
        <div className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-blue-50 text-2xl text-primary">♥</div>

        <Text fontWeight="bold" fontSize="lg" className="leading-8">
          چرا لازم است دوباره ویزیت شوید؟
        </Text>

        <Text fontSize="sm" className="leading-8 text-slate-600">
          {doctorName ? `دکتر ${doctorName}` : 'پزشک شما'} طبق مشاوره‌ی قبلی شما، صلاح دیده بعد از یک دوره‌ی درمان، وضعیت‌تان دوباره بررسی
          شود. این پیگیری کمک می‌کند مطمئن شویم بهبودی کامل بوده و نیاز به تغییر دارو یا ادامه‌ی درمان نیست.
        </Text>

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          {CHECKLIST.map(item => (
            <div key={item} className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-green-50 text-[11px] text-green-700">
                ✓
              </div>
              <Text fontSize="xs" className="leading-7 text-slate-800">
                {item}
              </Text>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full bg-primary text-[13px] font-bold text-white">
            {doctorInitials || '؟'}
          </div>
          <Text fontSize="xs" className="leading-7 text-slate-600">
            ویزیت آنلاین با {doctorName ? `دکتر ${doctorName}` : 'همان پزشک'}، همان پزشک قبلی‌تان
          </Text>
        </div>

        {noServiceAvailable ? (
          <>
            <Text fontSize="sm" className="text-center text-slate-500">
              امکان رزرو مستقیم فعلاً نیست؛ از پروفایل پزشک نوبت بگیرید.
            </Text>
            <Button className="mt-1.5" block onClick={() => router.push(`/dr/${doctorSlug}`)} disabled={!doctorSlug}>
              مشاهده پروفایل پزشک
            </Button>
          </>
        ) : (
          <Button className="mt-1.5" block onClick={handleContinue} loading={services.isLoading} disabled={!doctorSlug}>
            رزرو و پرداخت نوبت
          </Button>
        )}
      </main>
    </LayoutWithHeaderAndFooter>
  );
};

export default ReturnVisitLanding;
