import { useFactorDoctorData } from '@/modules/booking/hooks/factor/useFactorDoctorData';
import { priorDoctorData } from '@/modules/booking/hooks/factor/priorDoctorData';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { getDoctorCenters } from '@/common/apis/services/doctor/getDoctorCenters';
import { useDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { CENTERS } from '@/common/types/centers';
import DoctorInvoiceNotice from '@/modules/booking/components/factor/doctorInvoiceNotice';
import {
  mapDoctorCenterServices,
  resolveBookableServiceId,
} from '@/modules/booking/functions/mapDoctorCenterServices';
import FactorWrapper from '@/modules/booking/views/factor/wrapper';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import { useMemo } from 'react';

const Factor = () => {
  const {
    query: { slug, service_id },
  } = useRouter();
  const doctorSlug = slug as string;
  const queryClient = useQueryClient();
  const requestedServiceId = service_id as string | undefined;

  const { data: centers } = useQuery(
    [ServerStateKeysEnum.DoctorCenters, doctorSlug],
    () => getDoctorCenters(doctorSlug),
    {
      enabled: !!doctorSlug,
      placeholderData: () => priorDoctorData(queryClient, doctorSlug, 'centers') as Awaited<ReturnType<typeof getDoctorCenters>> | undefined,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  );
  const consultCenter = useMemo(
    () => centers?.find(item => String(item.id) === String(CENTERS.CONSULT)),
    [centers],
  );
  const { data: consultServices, isSuccess: consultServicesReady } = useDoctorCenterServices(
    doctorSlug,
    CENTERS.CONSULT,
    { enabled: !!doctorSlug },
  );
  const resolvedServiceId = useMemo(() => {
    if (!consultServicesReady || !consultServices?.length) {
      return requestedServiceId;
    }
    const mapped = mapDoctorCenterServices(consultServices, consultCenter?.user_center_id);
    return resolveBookableServiceId(requestedServiceId, mapped) ?? requestedServiceId;
  }, [consultServicesReady, consultServices, consultCenter?.user_center_id, requestedServiceId]);
  const { fullName: { data: fullName }, expertises: { data: expertises } } = useFactorDoctorData(doctorSlug);


  const userCenterId = useMemo(
    () => centers?.find(item => String(item.id) === String(CENTERS.CONSULT))?.user_center_id,
    [centers],
  );
  const doctorName = useMemo(
    () => [fullName?.name, fullName?.family].filter(Boolean).join(' '),
    [fullName?.name, fullName?.family],
  );
  const groupExpertise = expertises?.[0]?.groups?.[0]?.name;


  return (
    <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} showFooter={false} className="lg:bg-slate-50">
      <Seo title="فاکتور نوبت" noIndex />

      <div className="flex flex-col-reverse items-start w-full max-w-[1080px] mx-auto lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6 lg:px-6 lg:py-8 mb-[5rem] lg:mb-0">
        <div className="w-full min-w-0 z-10">
          <FactorWrapper
            centerId={'5532'}
            serviceId={resolvedServiceId}
            userCenterId={userCenterId}
            doctorName={doctorName}
            groupExpertise={groupExpertise}
          />
        </div>
        <DoctorInvoiceNotice slug={doctorSlug} serviceId={resolvedServiceId as string} userCenterId={userCenterId} />
      </div>
    </LayoutWithHeaderAndFooter>
  );
};


export default Factor;
