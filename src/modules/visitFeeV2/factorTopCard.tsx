import Divider from '@/common/components/atom/divider/divider';
import Skeleton from '@/common/components/atom/skeleton/skeleton';
import Text from '@/common/components/atom/text/text';
import CalenderIcon from '@/common/components/icons/calender';
import DoctorIcon from '@/common/components/icons/doctor';
import LocationIcon from '@/common/components/icons/location';
import VerifyIcon from '@/common/components/icons/verify';
import { useDoctorExpertise } from '@/common/hooks/useDoctorExpertise';
import getDisplayDoctorExpertise from '@/common/utils/getDisplayDoctorExpertise';
import DoctorInfo from '@/modules/myTurn/components/doctorInfo';

type Props = {
  avatar?: string;
  fullName: string;
  /** Doctor slug: the expertise is read for it, the same way DoctorInfo does elsewhere (the hold does not store it). */
  slug?: string;
  serviceTitle?: string;
  /** Same text as the old invoice, e.g. «۳۰ آبان» and «۰۸:۰۰». */
  date?: string;
  time?: string;
  centerName?: string;
  isLoading?: boolean;
};

/** Top card of the invoice for a held (visit-fee v2) booking: doctor, then service, time and center. UI only. */
export const FactorTopCard = ({ avatar, fullName, slug, serviceTitle, date, time, centerName, isLoading }: Props) => {
  const { data: expertises } = useDoctorExpertise(slug);
  const first = expertises?.[0];
  const expertise = first
    ? getDisplayDoctorExpertise({ aliasTitle: first.alias_title, degree: first.degree?.name || '', expertise: first.expertise?.name || '' })
    : undefined;
  return (
  <div className="p-4 bg-white rounded-lg" data-testid="factor-top-card">
    <DoctorInfo
      avatar={avatar}
      fullName={fullName}
      expertise={expertise}
      isLoading={isLoading}
      avatarBadge={<VerifyIcon className="w-5 h-5 fill-primary" aria-label="تأییدشده" />}
    />
    <Divider className="my-3" />
    <div className="flex flex-col space-y-3">
      {serviceTitle && (
        <div className="flex items-center space-s-2" data-testid="factor-top-card__service">
          <DoctorIcon className="w-5 h-5 text-primary shrink-0" />
          <Text fontSize="sm" fontWeight="bold">
            {serviceTitle}
          </Text>
        </div>
      )}
      <div className="flex items-center space-s-2" data-testid="factor-top-card__time">
        <CalenderIcon className="w-5 h-5 text-slate-500 shrink-0" />
        {date && time ? (
          <Text fontSize="sm" fontWeight="medium">
            {date}
            <span className="mx-2 text-slate-300">•</span>
            ساعت {time}
          </Text>
        ) : (
          <Skeleton w="9rem" h="0.8rem" rounded="full" />
        )}
      </div>
      <div className="flex items-center space-s-2" data-testid="factor-top-card__center">
        <LocationIcon className="w-5 h-5 text-slate-500 shrink-0" />
        {centerName ? (
          <Text fontSize="sm" className="text-slate-600">
            {centerName}
          </Text>
        ) : (
          <Skeleton w="9rem" h="0.8rem" rounded="full" />
        )}
      </div>
    </div>
  </div>
  );
};

export default FactorTopCard;
