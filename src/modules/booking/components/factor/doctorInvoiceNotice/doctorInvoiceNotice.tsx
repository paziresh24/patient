import { useFactorDoctorData } from '@/modules/booking/hooks/factor/useFactorDoctorData';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { getDoctorCenters } from '@/common/apis/services/doctor/getDoctorCenters';
import {
  validateDoctorSlug,
  DoctorSlugValidationResponse,
} from '@/common/apis/services/doctor/validateDoctorSlug';
import Skeleton from '@/common/components/atom/skeleton';
import Text from '@/common/components/atom/text';
import { CENTERS } from '@/common/types/centers';
import getDisplayDoctorExpertise from '@/common/utils/getDisplayDoctorExpertise';
import { getImageUrl } from '@/common/utils/getImageUrl';
import { picUserImageUrl } from '@/common/utils/picUserImageUrl';
import { useInvoiceNoticeFreeturn } from '@/modules/booking/hooks/factor/useInvoiceNoticeFreeturn';
import DoctorInfo from '@/modules/myTurn/components/doctorInfo';
import { useQuery } from '@tanstack/react-query';
import getConfig from 'next/config';

const { publicRuntimeConfig } = getConfig();

export const DoctorInvoiceNotice = ({
  slug,
  serviceId,
  userCenterId: userCenterIdProp,
}: {
  slug: string;
  serviceId: string;
  userCenterId?: string;
}) => {
  const { fullName: { data: fullName, isLoading: isFullNameLoading }, expertises: { data: expertises, isLoading: isExpertiseLoading }, image: { data: doctorImage } } = useFactorDoctorData(slug);
  const centersQuery = useQuery([ServerStateKeysEnum.DoctorCenters, slug], () => getDoctorCenters(slug), {
    enabled: !!slug && !userCenterIdProp,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const { data: doctorSlugData } = useQuery(
    ['doctorSlugForFactorImage', slug],
    () => validateDoctorSlug(slug),
    {
      enabled: !!slug && !doctorImage?.image,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: 5 * 60 * 1000,
      retry: 2,
    },
  );

  const isLoading = isFullNameLoading || isExpertiseLoading;
  const consultUserCenterId =
    userCenterIdProp ??
    centersQuery.data?.find(center => String(center.id) === String(CENTERS.CONSULT))?.user_center_id;
  const isUserCenterLoading = !consultUserCenterId && !!slug && !userCenterIdProp && centersQuery.isLoading;

  const { freeturnText, isFreeturnLoading } = useInvoiceNoticeFreeturn({
    serviceId,
    userCenterId: consultUserCenterId,
    isUserCenterLoading,
  });

  const doctorName = [fullName?.name, fullName?.family].filter(Boolean).join(' ');
  const doctorUserId = (doctorSlugData as DoctorSlugValidationResponse | undefined)?.user_id;
  const doctorAvatar = doctorUserId
    ? picUserImageUrl(doctorUserId)
    : getImageUrl(doctorImage?.image, publicRuntimeConfig.CDN_BASE_URL) || undefined;

  const primaryExpertise = expertises?.[0];
  const expertiseLabel = primaryExpertise
    ? getDisplayDoctorExpertise({
        aliasTitle: primaryExpertise.alias_title ?? '',
        degree: primaryExpertise.degree?.name ?? '',
        expertise: primaryExpertise.expertise?.name ?? '',
      })
    : '';

  return (
    <div data-factor-doctor-notice className="w-full p-3 mb-2 space-y-3 bg-white md:rounded-lg shadow-card md:mb-0 lg:sticky lg:top-6 lg:p-4 ">
      <div data-factor-doctor-card>
      <DoctorInfo
        className="p-4 rounded-lg bg-slate-100"
        avatar={doctorAvatar}
        fullName={doctorName}
        expertise={expertiseLabel}
        isLoading={isLoading}
      />
      </div>
      {(isLoading || isFreeturnLoading) && (
        <div aria-busy="true" aria-label="در حال دریافت پیام پزشک" className="relative mr-auto ml-2 h-[104px] w-[92%] animate-pulse rounded-2xl rounded-tl-sm bg-slate-100 motion-reduce:animate-none before:absolute before:-left-2 before:top-0 before:h-3 before:w-3 before:bg-slate-100 before:[clip-path:polygon(0_0,100%_0,100%_100%)]" />
      )}
      {!isLoading && !isFreeturnLoading && (
        <div className="relative mr-auto ml-2 flex w-fit max-w-[92%] lg:max-w-full flex-col gap-1.5 rounded-2xl rounded-tl-sm bg-slate-100 px-4 py-3 text-right before:absolute before:-left-2 before:top-0 before:h-3 before:w-3 before:bg-slate-100 before:[clip-path:polygon(0_0,100%_0,100%_100%)]">
          <Text fontSize="sm" as="p">
            سلام. من {doctorName} هستم.
          </Text>
          <Text as="p" fontSize="sm" align="justify" className="leading-6">
            پس از نهایی شدن نوبت،{' '}
            <Text className="text-primary" fontWeight="semiBold">
              {freeturnText}
            </Text>{' '}
            شما را آنلاین ویزیت خواهم کرد.
          </Text>
        </div>
      )}
    </div>
  );
};

export default DoctorInvoiceNotice;
