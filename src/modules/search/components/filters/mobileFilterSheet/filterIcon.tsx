import classNames from '@/common/utils/classNames';
import type { LucideIcon } from 'lucide-react';
import { ArrowDownUp, CalendarCheck, CalendarClock, Clock, FileText, GraduationCap, Heart, ListFilter, MapPin, ShieldPlus, SlidersHorizontal, Smile, Stethoscope, Timer, Users } from 'lucide-react';

/**
 * Filter icons: one outline glyph per filter (lucide, same family as the rest of the app), no colour tile.
 * Colour is kept for state only (selected = primary), the way Airbnb / Booking / Google Shopping do it, so 13 hues never compete
 * with the content. Same glyph set in the chips and in the sheet; only the size differs.
 */
const FILTER_ICON: Record<string, LucideIcon> = {
  filters: SlidersHorizontal,
  sortBy: ArrowDownUp,
  category: Stethoscope,
  insurance: ShieldPlus,
  freeturn: CalendarClock,
  area: MapPin,
  result_type: ListFilter,
  gender: Users,
  turn_type: CalendarCheck,
  degree: GraduationCap,
  good_behave_doctor: Smile,
  popular_doctor: Heart,
  less_waiting_time_doctor: Timer,
  has_prescription: FileText,
  work_time_frames: Clock,
};

export const hasFilterIcon = (name: string) => !!FILTER_ICON[name];

/**
 * `maskSrc` swaps the standard glyph for an outline picture (the chosen specialty's), drawn as a CSS mask so it takes the text colour.
 * `size`: sm = top chips, md = sheet rows. Colour: the chips row is a touch lighter than the sheet so the row stays calm; the sheet
 * uses the site's text colour. Renders nothing for a filter without an icon.
 */
export const FilterIcon = ({ name, maskSrc, size = 'md', className }: { name: string; maskSrc?: string; size?: 'sm' | 'md'; className?: string }) => {
  const tone = size === 'sm' ? 'text-[#3d4651]' : 'text-[#222]';
  if (maskSrc) {
    return (
      <span aria-hidden className={classNames('flex shrink-0 items-center justify-center', size === 'sm' ? 'h-5 w-5' : 'h-6 w-6', tone, className)}>
        <span
          // the specialty pictures are drawn finer than the lucide glyphs, so they sit a touch larger than those (16px) in the chips row
          className={classNames('block bg-current', size === 'sm' ? 'h-[18px] w-[18px]' : 'h-[23px] w-[23px]')}
          style={{ WebkitMaskImage: `url(${maskSrc})`, maskImage: `url(${maskSrc})`, WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center' }}
        />
      </span>
    );
  }
  const Glyph = FILTER_ICON[name];
  if (!Glyph) return null;
  return (
    <span aria-hidden className={classNames('flex shrink-0 items-center justify-center', size === 'sm' ? 'h-5 w-5' : 'h-6 w-6')}>
      <Glyph size={size === 'sm' ? 16 : 21} strokeWidth={1.5} className={classNames(tone, className)} />
    </span>
  );
};
