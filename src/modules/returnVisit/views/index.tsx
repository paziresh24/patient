import { useMemo } from 'react';
import { useRouter } from 'next/router';

import Button from '@/common/components/atom/button';
import Text from '@/common/components/atom/text';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { CENTERS } from '@/common/types/centers';
import { useDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import { useFactorDoctorData } from '@/modules/booking/hooks/factor/useFactorDoctorData';

/**
 * Landing page behind the return-visit reminder SMS/chat message: explains why the
 * patient is here, then one click takes them to the existing online-visit invoice page
 * (`/factor/v2/<slug>/<serviceId>`), which already handles availability, login and
 * payment — nothing re-implemented here.
 */
const ReturnVisitLanding = () => {
  const router = useRouter();
  const doctorSlug = typeof router.query.slug === 'string' ? router.query.slug : '';

  const { fullName } = useFactorDoctorData(doctorSlug);
  const doctorName = useMemo(() => [fullName.data?.name, fullName.data?.family].filter(Boolean).join(' '), [fullName.data]);

  const services = useDoctorCenterServices(doctorSlug, CENTERS.CONSULT);
  const bookableServiceId = services.data?.find(item => item.can_booking)?.service.id;

  const handleContinue = () => {
    if (!doctorSlug) return;
    router.push(`/factor/v2/${doctorSlug}/${bookableServiceId ?? ''}`);
  };

  const noServiceAvailable = services.isFetched && !bookableServiceId;

  return (
    <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} showFooter={false} className="lg:bg-slate-50">
      <Seo title="یادآوری ویزیت مجدد" noIndex />

      <main className="flex flex-col justify-between p-5 pt-16 mx-auto md:max-w-md">
        <div className="flex flex-col justify-center space-y-5">
          <Text fontWeight="bold" fontSize="lg" className="text-center">
            وقتشه دوباره پیگیر سلامتت باشی
          </Text>
          <div className="flex flex-col items-center justify-center p-5 space-y-3 bg-white rounded-3xl">
            <Text fontSize="sm" fontWeight="medium" className="text-justify">
              {doctorName ? `دکتر ${doctorName}` : 'پزشک شما'} پیشنهاد کرده دوباره برای ویزیت آنلاین مراجعه کنید تا روند درمان و وضعیت
              سلامتتان بررسی شود.
            </Text>
          </div>

          {noServiceAvailable ? (
            <>
              <Text fontSize="sm" className="text-center text-slate-500">
                امکان رزرو مستقیم فعلاً نیست؛ از پروفایل پزشک نوبت بگیرید.
              </Text>
              <Button className="mt-6" block onClick={() => router.push(`/dr/${doctorSlug}`)} disabled={!doctorSlug}>
                مشاهده پروفایل پزشک
              </Button>
            </>
          ) : (
            <Button className="mt-6" block onClick={handleContinue} loading={services.isLoading} disabled={!doctorSlug}>
              ادامه و پرداخت
            </Button>
          )}
        </div>
      </main>
    </LayoutWithHeaderAndFooter>
  );
};

export default ReturnVisitLanding;
