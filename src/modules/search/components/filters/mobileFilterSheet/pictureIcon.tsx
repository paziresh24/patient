import classNames from '@/common/utils/classNames';

/** Pictures that are much wider than tall (two faces, funnel + sliders, arrows + lines): a wider box with the same visual weight as a square icon. */
const WIDE_ICONS = new Set(['filters', 'sortBy', 'gender']);

/** Every filter picture sits in the same-size box, so no icon looks heavier or smaller than another. `src` overrides the default file. */
export const PictureIcon = ({ name, src, className }: { name: string; src?: string; className?: string }) => (
  <span aria-hidden className={classNames('h-7 shrink-0 flex items-center justify-center', !src && WIDE_ICONS.has(name) ? 'w-10' : 'w-7', className)}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={src ?? `/images/filter-icons/${name}.png`} alt="" className="max-w-full max-h-full object-contain" />
  </span>
);
