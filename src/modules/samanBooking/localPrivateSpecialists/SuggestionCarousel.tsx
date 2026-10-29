import Avatar from '@/common/components/atom/avatar';
import Button from '@/common/components/atom/button';
import BackIcon from '@/common/components/icons/back';
import LikeIcon from '@/common/components/icons/like';
import VerifyIcon from '@/common/components/icons/verify';
import { getImageUrl } from '@/common/utils/getImageUrl';
import getConfig from 'next/config';
import ScrollContainer from 'react-indiana-drag-scroll';

const cdnBaseUrl = () => getConfig()?.publicRuntimeConfig?.CDN_BASE_URL;

export interface CarouselDoctor {
  id: string;
  name: string;
  expertise?: string;
  image?: string;
  isVerify: boolean;
  satisfaction?: number;
  ratesCount?: number;
  /** The line above the button, e.g. «اولین نوبت: امروز ساعت ۱۲:۱۰». */
  line?: string;
  buttonText: string;
}

interface SuggestionCarouselProps {
  doctors: CarouselDoctor[];
  onOpen: (id: string, element: 'card' | 'button') => void;
  more: { text: string; onClick: () => void };
}

/**
 * Booking page (config.inlineOnBookingError), inside its own white card: a horizontal carousel scrolling edge to
 * edge, compact bordered cards — avatar, name on one line, specialty and rating beside it; the first turn as a green
 * chip and the button under it — so the cards stay the same height whatever the name.
 */
export const SuggestionCarousel = ({ doctors, onOpen, more }: SuggestionCarouselProps) => (
  <ScrollContainer className="flex gap-3 -mx-5 px-5 pb-1 !overflow-auto select-none no-scroll">
    {doctors.map(doctor => (
      <div
        key={doctor.id}
        data-testid="suggestion-card"
        className="flex flex-col justify-between w-[16rem] min-w-[16rem] gap-3 p-3 bg-white border border-solid rounded-xl cursor-pointer border-slate-200"
        onClick={event => !(event.target as HTMLElement).closest('button') && onOpen(doctor.id, 'card')}
      >
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            <Avatar
              src={getImageUrl(doctor.image, cdnBaseUrl())}
              alt={[doctor.name, doctor.expertise].filter(Boolean).join(' ')}
              width={56}
              height={56}
              className={doctor.isVerify ? 'border-2 border-primary' : 'border-2 border-slate-200'}
            />
            {doctor.isVerify && <VerifyIcon width={18} height={18} className="absolute bottom-0 left-0 fill-primary" />}
          </div>
          <div className="flex flex-col min-w-0 gap-0.5">
            <span className="text-sm font-bold truncate text-slate-800">{doctor.name}</span>
            {doctor.expertise && <span className="text-xs truncate text-slate-500">{doctor.expertise}</span>}
            {(doctor.ratesCount ?? 0) > 0 && (
              <span className="flex items-center gap-1 text-xs whitespace-nowrap">
                <LikeIcon width={15} height={15} className="text-primary" />
                <b className="font-medium text-primary">{doctor.satisfaction}٪</b>
                <span className="text-slate-500">({doctor.ratesCount} نظر)</span>
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {doctor.line && (
            <span className="self-start max-w-full px-2 py-1 text-xs font-medium truncate text-green-700 rounded-md bg-green-50">
              {doctor.line}
            </span>
          )}
          <Button block size="sm" onClick={() => onOpen(doctor.id, 'button')}>
            {doctor.buttonText}
          </Button>
        </div>
      </div>
    ))}
    <div
      className="flex flex-col items-center justify-center w-[7.5rem] min-w-[7.5rem] gap-2 px-3 border border-solid rounded-xl cursor-pointer border-slate-200 text-primary"
      onClick={more.onClick}
    >
      <span className="flex items-center justify-center w-9 h-9 rounded-full bg-primary/10">
        <BackIcon className="rotate-180 shrink-0" />
      </span>
      <span className="text-xs font-medium leading-5 text-center">{more.text}</span>
    </div>
  </ScrollContainer>
);

export default SuggestionCarousel;
