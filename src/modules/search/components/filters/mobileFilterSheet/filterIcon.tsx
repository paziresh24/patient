import classNames from '@/common/utils/classNames';
import type { LucideIcon } from 'lucide-react';
import { ArrowDownUp, Building2, CalendarCheck, CalendarClock, Clock, FileText, GraduationCap, Heart, MapPin, SlidersHorizontal, Smile, Stethoscope, Timer, Users } from 'lucide-react';

/**
 * Filter icons in the app's own settings style (common/components/settings/settingsList.tsx → RowIcon):
 * a rounded colour tile (Tailwind -500, soft top-to-bottom sheen) with one white outline glyph, 2.1 stroke.
 * One colour per meaning so a filter can be told apart from a distance; the same tile size everywhere.
 */
const FILTER_ICON: Record<string, { icon: LucideIcon; color: string }> = {
  filters: { icon: SlidersHorizontal, color: 'bg-blue-500' },
  sortBy: { icon: ArrowDownUp, color: 'bg-indigo-500' },
  category: { icon: Stethoscope, color: 'bg-teal-500' },
  freeturn: { icon: CalendarClock, color: 'bg-sky-500' },
  area: { icon: MapPin, color: 'bg-red-500' },
  result_type: { icon: Building2, color: 'bg-cyan-600' },
  gender: { icon: Users, color: 'bg-green-500' },
  turn_type: { icon: CalendarCheck, color: 'bg-violet-500' },
  degree: { icon: GraduationCap, color: 'bg-amber-500' },
  good_behave_doctor: { icon: Smile, color: 'bg-emerald-500' },
  popular_doctor: { icon: Heart, color: 'bg-rose-500' },
  less_waiting_time_doctor: { icon: Timer, color: 'bg-orange-500' },
  has_prescription: { icon: FileText, color: 'bg-cyan-500' },
  work_time_frames: { icon: Clock, color: 'bg-slate-500' },
};

const SIZE = { sm: { box: 'h-6 w-6 rounded-[7px]', glyph: 15 }, md: { box: 'h-7 w-7 rounded-[8px]', glyph: 18 } };

export const hasFilterIcon = (name: string) => !!FILTER_ICON[name];

/** `plain` drops the colour tile. `src` swaps the glyph for a picture (the chosen specialty's own image) in the same-size box. Renders nothing for a filter without an icon. */
export const FilterIcon = ({ name, src, size = 'md', plain, className }: { name: string; src?: string; size?: 'sm' | 'md'; plain?: boolean; className?: string }) => {
  const s = SIZE[size];
  if (src) {
    return (
      <span aria-hidden className={classNames('flex shrink-0 items-center justify-center', size === 'sm' ? 'h-7 w-7' : 'h-8 w-8', className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="max-h-full max-w-full object-contain" />
      </span>
    );
  }
  const def = FILTER_ICON[name];
  if (!def) return null;
  const Glyph = def.icon;
  // plain: just the outline glyph in a quiet colour (top chips, so the row does not shout); the tile is for the lists
  if (plain) {
    return (
      <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center">
        <Glyph size={19} strokeWidth={1.9} className={classNames('text-[#6d7883]', className)} />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={classNames(
        'relative flex shrink-0 items-center justify-center overflow-hidden text-white after:pointer-events-none after:absolute after:inset-0 after:bg-gradient-to-b after:from-white/20 after:to-black/[0.08] after:content-[""]',
        s.box,
        def.color,
        className,
      )}
    >
      <Glyph size={s.glyph} strokeWidth={2.1} className="relative z-[1]" />
    </span>
  );
};
