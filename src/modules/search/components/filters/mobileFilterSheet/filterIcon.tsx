import classNames from '@/common/utils/classNames';
import type { LucideIcon } from 'lucide-react';
import type { OutlineGlyph } from './specialtyExtraIcons';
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

/**
 * `glyph` swaps the standard glyph for another outline one (the chosen specialty's own). `size`: sm = top chips, md = sheet rows.
 * Colour: the chips row is a touch lighter than the sheet so the row stays calm; the sheet uses the site's text colour.
 * Renders nothing for a filter without an icon.
 */
export const FilterIcon = ({ name, glyph, size = 'md', className }: { name: string; glyph?: OutlineGlyph; size?: 'sm' | 'md'; className?: string }) => {
  const Glyph = glyph ?? FILTER_ICON[name];
  if (!Glyph) return null;
  return (
    <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center">
      <Glyph size={size === 'sm' ? 19 : 21} strokeWidth={1.8} className={classNames(size === 'sm' ? 'text-[#3d4651]' : 'text-[#222]', className)} />
    </span>
  );
};
