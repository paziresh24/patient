import classNames from '@/common/utils/classNames';
import type { LucideIcon } from 'lucide-react';
import { ArrowDownUp, Building2, CalendarCheck, CalendarClock, Clock, FileText, GraduationCap, Heart, MapPin, SlidersHorizontal, Smile, Stethoscope, Timer, Users } from 'lucide-react';

/**
 * Filter icons: one outline glyph per filter (lucide, same family as the rest of the app), no colour tile.
 * Colour is kept for state only (selected = primary), the way Airbnb / Booking / Google Shopping do it, so 13 hues never compete
 * with the content. Same glyph set in the chips and in the sheet; only the size differs.
 */
const FILTER_ICON: Record<string, LucideIcon> = {
  filters: SlidersHorizontal,
  sortBy: ArrowDownUp,
  category: Stethoscope,
  freeturn: CalendarClock,
  area: MapPin,
  result_type: Building2,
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

/** `src` swaps the glyph for a picture (the chosen specialty's own image) in the same-size box. `size`: sm = top chips, md = sheet rows. Renders nothing for a filter without an icon. */
export const FilterIcon = ({ name, src, size = 'md', className }: { name: string; src?: string; size?: 'sm' | 'md'; className?: string }) => {
  if (src) {
    return (
      <span aria-hidden className={classNames('flex shrink-0 items-center justify-center', size === 'sm' ? 'h-7 w-7' : 'h-8 w-8', className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="max-h-full max-w-full object-contain" />
      </span>
    );
  }
  const Glyph = FILTER_ICON[name];
  if (!Glyph) return null;
  return (
    <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center">
      <Glyph size={size === 'sm' ? 19 : 21} strokeWidth={1.8} className={classNames('text-[#6d7883]', className)} />
    </span>
  );
};
