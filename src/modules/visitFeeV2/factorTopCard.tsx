import Avatar from '@/common/components/atom/avatar';
import Skeleton from '@/common/components/atom/skeleton/skeleton';
import Text from '@/common/components/atom/text/text';
import CalenderIcon from '@/common/components/icons/calender';
import DoctorIcon from '@/common/components/icons/doctor';
import LocationIcon from '@/common/components/icons/location';
import VerifyIcon from '@/common/components/icons/verify';
import { useDoctorExpertise } from '@/common/hooks/useDoctorExpertise';
import getDisplayDoctorExpertise from '@/common/utils/getDisplayDoctorExpertise';

/** When the hold has no service title (ordinary booking), the row reads this — Mohammad's wording, 2026-11-19. */
export const DEFAULT_SERVICE_TITLE = 'ویزیت درمانی';

type Props = {
  avatar?: string;
  fullName: string;
  /** Doctor slug: the expertise is read for it (the hold does not store it), the same way DoctorInfo does elsewhere. */
  slug?: string;
  serviceTitle?: string;
  /** Same text as the old invoice, e.g. «۳۰ آبان» and «۰۸:۰۰». */
  date?: string;
  time?: string;
  centerName?: string;
};

/** Top card of the invoice for a held (visit-fee v2) booking: doctor, then service, time and center. UI only. */
export const FactorTopCard = ({ avatar, fullName, slug, serviceTitle, date, time, centerName }: Props) => {
  const { data: expertises } = useDoctorExpertise(slug);
  const first = expertises?.[0];
  const expertise = first
    ? getDisplayDoctorExpertise({ aliasTitle: first.alias_title, degree: first.degree?.name || '', expertise: first.expertise?.name || '' })
    : undefined;

  return (
    <div className="px-4 bg-white border border-solid rounded-lg border-slate-200" data-testid="factor-top-card">
      <div className="flex items-center py-4 border-b border-solid border-slate-200 space-s-3">
        <span className="relative shrink-0">
          <Avatar src={avatar} name={fullName} width={56} height={56} />
          <VerifyIcon className="absolute w-5 h-5 -bottom-0.5 -left-0.5 fill-primary" aria-label="تأییدشده" />
        </span>
        <div className="flex flex-col min-w-0">
          <Text fontWeight="bold" className="line-clamp-1" data-testid="factor-top-card__name">
            {fullName}
          </Text>
          {expertise && (
            <Text fontSize="sm" className="mt-1 text-slate-500 line-clamp-1" data-testid="factor-top-card__expertise">
              {expertise}
            </Text>
          )}
        </div>
      </div>
      <div className="flex flex-col py-4 space-y-3">
        <div className="flex items-center space-s-2" data-testid="factor-top-card__service">
          <DoctorIcon className="w-5 h-5 text-primary shrink-0" />
          <Text fontSize="sm" fontWeight="bold">
            {serviceTitle || DEFAULT_SERVICE_TITLE}
          </Text>
        </div>
        <div className="flex items-center space-s-2" data-testid="factor-top-card__time">
          <CalenderIcon className="w-5 h-5 text-slate-500 shrink-0" />
          {date && time ? (
            <Text fontSize="sm" fontWeight="semiBold">
              {date}
              <span className="mx-1.5 text-slate-400">•</span>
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
