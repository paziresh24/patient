import Avatar from '@/common/components/atom/avatar';
import { useEffect, useRef, useState } from 'react';
import Skeleton from '@/common/components/atom/skeleton/skeleton';
import Text from '@/common/components/atom/text/text';
import CalenderIcon from '@/common/components/icons/calender';
import DoctorIcon from '@/common/components/icons/doctor';
import LocationIcon from '@/common/components/icons/location';
import { useDoctorExpertise } from '@/common/hooks/useDoctorExpertise';
import getDisplayDoctorExpertise from '@/common/utils/getDisplayDoctorExpertise';

/** When the hold has no service title (ordinary booking), the row reads this — Mohammad's wording, 2026-11-19. */
export const DEFAULT_SERVICE_TITLE = 'ویزیت درمانی';

type Props = {
  avatar?: string;
  fullName: string;
  /** Doctor slug: the expertise is read for it (the hold does not store it), the same way DoctorInfo does elsewhere. */
  slug?: string;
  /** From the booking row when it exists; then no extra request is made. */
  expertise?: string;
  isLoading?: boolean;
  serviceTitle?: string;
  /** Same text as the old invoice, e.g. «۳۰ آبان» and «۰۸:۰۰». */
  date?: string;
  time?: string;
  centerName?: string;
  /** Personal office (center type 1): the doctor's name is already above, so the row reads «مطب · address». */
  isOffice?: boolean;
  address?: string;
  /** Booking steps before a time is picked: no time row at all (instead of a skeleton that never fills). */
  hideTimeUntilKnown?: boolean;
};

/** Same as the search card's displayAddress/shortAddress (doctorCardV2.tsx), copied so the invoice does not load the search card bundle. */
const displayAddress = (address?: string | null) =>
  String(address ?? '')
    .trim()
    .replace(/^([^,،]+?)\s*,\s*/, '$1، ');
const shortAddress = (address: string, max = 28) => {
  const text = address.trim();
  if (text.length <= max) return { text, cut: false };
  const head = text.slice(0, max);
  const lastSpace = head.lastIndexOf(' ');
  return { text: (lastSpace > max * 0.6 ? head.slice(0, lastSpace) : head).replace(/[\s،,.-]+$/, ''), cut: true };
};

/** «مطب در تهران، ولیعصر…»: same short address as the search card (displayAddress + shortAddress). */
export const officeLine = (address?: string) => {
  const a = displayAddress(address);
  if (!a) return 'مطب';
  const { text, cut } = shortAddress(a);
  return `مطب در ${text}${cut ? '…' : ''}`;
};

/** Office row: the short address; when it was cut, a tap shows the whole address in a tooltip (like the search card). */
const OfficeText = ({ isOffice, address, centerName }: { isOffice?: boolean; address?: string; centerName?: string }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const full = displayAddress(address);
  const cut = !!isOffice && !!full && shortAddress(full).cut;
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const text = isOffice ? officeLine(address) : centerName;
  if (!cut)
    return (
      <Text fontSize="sm" className="text-slate-600 line-clamp-1">
        {text}
      </Text>
    );
  return (
    <span ref={ref} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="text-sm text-right cursor-pointer text-slate-600 line-clamp-1"
        data-testid="factor-top-card__address-toggle"
      >
        {String(text).replace(/…$/, '')}
        <span className="font-bold text-primary ms-0.5" aria-hidden>
          …
        </span>
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute right-0 z-10 p-2 mb-1 text-xs leading-5 text-white rounded-md shadow-card bottom-full w-max max-w-[16rem] bg-slate-800"
          data-testid="factor-top-card__address-full"
        >
          {full}
        </span>
      )}
    </span>
  );
};

/** «امروز» / «فردا» / «پنجشنبه ۳۰ آبان» for a jalali-moment in fa locale (Tehran time). */
export const friendlyDay = (m: { format: (f: string) => string; clone: () => any } | null | undefined, now: any) => {
  if (!m) return undefined;
  const day = m.format('YYYY-MM-DD');
  if (day === now.format('YYYY-MM-DD')) return 'امروز';
  if (day === now.clone().add(1, 'day').format('YYYY-MM-DD')) return 'فردا';
  return m.format('dddd D MMMM');
};

/** Top card of the invoice for a held (visit-fee v2) booking: doctor, then service, time and center. UI only. */
export const FactorTopCard = ({
  avatar,
  fullName,
  slug,
  expertise: givenExpertise,
  isLoading,
  serviceTitle,
  date,
  time,
  centerName,
  isOffice,
  address,
  hideTimeUntilKnown,
}: Props) => {
  const { data: expertises } = useDoctorExpertise(slug, !givenExpertise && !isLoading);
  const first = expertises?.[0];
  const expertise = givenExpertise ?? (first
    ? getDisplayDoctorExpertise({ aliasTitle: first.alias_title, degree: first.degree?.name || '', expertise: first.expertise?.name || '' })
    : undefined);

  if (isLoading)
    return (
      <div className="p-5 bg-white md:rounded-lg shadow-card" data-testid="factor-top-card">
        <div className="flex items-center space-s-3">
          <Skeleton w="3.5rem" h="3.5rem" rounded="full" />
          <div className="flex flex-col space-y-2">
            <Skeleton w="8rem" h="1rem" rounded="full" />
            <Skeleton w="5rem" h="0.8rem" rounded="full" />
          </div>
        </div>
      </div>
    );

  return (
    <div className="px-5 bg-white md:rounded-lg shadow-card" data-testid="factor-top-card">
      <div className="flex items-center py-4 border-b border-solid border-slate-200 space-s-3">
        <Avatar src={avatar} name={fullName} width={56} height={56} className="shrink-0" />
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
          <DoctorIcon className="w-5 h-5 text-slate-500 shrink-0" />
          <Text fontSize="sm" fontWeight="medium">
            {serviceTitle || DEFAULT_SERVICE_TITLE}
          </Text>
        </div>
        {!(hideTimeUntilKnown && !(date && time)) && (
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
        )}
        <div className="flex items-center space-s-2" data-testid="factor-top-card__center">
          <LocationIcon className="w-5 h-5 text-slate-500 shrink-0" />
          {isOffice || centerName ? (
            <OfficeText isOffice={isOffice} address={address} centerName={centerName} />
          ) : (
            <Skeleton w="9rem" h="0.8rem" rounded="full" />
          )}
        </div>
      </div>
    </div>
  );
};

export default FactorTopCard;
