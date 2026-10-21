import { useMemo } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';

import Button from '@/common/components/atom/button';
import Text from '@/common/components/atom/text';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { CENTERS } from '@/common/types/centers';
import { useDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import { useFactorDoctorData } from '@/modules/booking/hooks/factor/useFactorDoctorData';
import { getRateDetailsData, mapRateDetailsToCardRate } from '@/modules/profile/functions/getRateDetailsData';
import DoctorInfo from '@/modules/myTurn/components/doctorInfo';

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

  const { data: rateDetails } = useQuery(['returnVisitDoctorRate', doctorSlug], () => getRateDetailsData({ slug: doctorSlug }), {
    enabled: !!doctorSlug,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const rate = mapRateDetailsToCardRate(rateDetails);

  // Any consult-service row is enough to send the patient straight to the invoice — the invoice
  // page itself (FactorWrapper/OnlineVisitUnavailable) is what decides and explains availability;
  // this page never dead-ends on the doctor's profile.
  const services = useDoctorCenterServices(doctorSlug, CENTERS.CONSULT);
  const serviceId = services.data?.[0]?.service.id;

  const handleContinue = () => {
    if (!doctorSlug) return;
    if (serviceId) {
      router.push(`/factor/v2/${doctorSlug}/${serviceId}`);
    } else {
      router.push(`/booking/${doctorSlug}/?centerId=${CENTERS.CONSULT}&skipTimeSelectStep=true`);
    }
  };

  return (
    <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} showFooter={false} className="lg:bg-slate-50">
      <Seo title="چرا دوباره ویزیت لازم است" noIndex />

      <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-5 pt-8">
        <div className="flex items-center gap-2.5">
          <div className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full bg-red-50 text-xl text-red-500">
            ♥
          </div>
          <Text fontWeight="bold" fontSize="lg" className="leading-8">
            چرا لازم است دوباره ویزیت شوید؟
          </Text>
        </div>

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

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <DoctorInfo
            slug={doctorSlug}
            extra={
              rate && (
                <div className="flex items-center gap-1 mt-2 text-xs">
                  <span className="h-5 px-2 rounded-full bg-green-600 text-slate-50 font-medium flex items-center">{rate.text}</span>
                  <span className="text-slate-600">رضایت ({rate.count.toLocaleString('fa-IR')} نظر)</span>
                </div>
              )
            }
          />
        </div>

        <Button className="mt-1.5" block onClick={handleContinue} loading={services.isLoading} disabled={!doctorSlug}>
          رزرو و پرداخت نوبت
        </Button>
      </main>
    </LayoutWithHeaderAndFooter>
  );
};

export default ReturnVisitLanding;
