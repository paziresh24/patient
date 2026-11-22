import classNames from '@/common/utils/classNames';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { WidgetSize } from '../types';
import { HOME_SCREEN_SCALE, WIDGET_BOX } from './widgetPreview';

/** Smallest first, like the iOS gallery. */
export const SIZE_ORDER: WidgetSize[] = ['small', 'square', 'medium', 'wide', 'large'];

const MAX_HEIGHT = 290;

/** How large a size is drawn in a slide `width` wide: its size on the home screen, smaller only when it does not fit. */
export const slideScale = (size: WidgetSize, width: number) => {
  const box = WIDGET_BOX[size];
  return Math.min(HOME_SCREEN_SCALE, (width - 48) / box.width, MAX_HEIGHT / box.height);
};

/**
 * The widget's sizes side by side, one per page: swipe (or tap a dot) to pick one — the iOS widget gallery's pager.
 * With one size there is nothing to swipe: the widget alone, no dots.
 */
export const SizeCarousel = ({
  sizes,
  size,
  onSize,
  children,
}: {
  sizes: WidgetSize[];
  size: WidgetSize;
  onSize: (size: WidgetSize) => void;
  children: (size: WidgetSize) => ReactNode;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth || 360);
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  const index = Math.max(0, sizes.indexOf(size));
  // start on the chosen size (and follow it when it changes from outside)
  useEffect(() => {
    const el = ref.current;
    if (!el || !width) return;
    // RTL: the first page is at 0, the next ones at negative scrollLeft
    const target = -index * width;
    if (Math.abs(el.scrollLeft - target) > 2) el.scrollTo({ left: target, behavior: 'auto' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  const onScroll = () => {
    const el = ref.current;
    if (!el || !width) return;
    const i = Math.min(sizes.length - 1, Math.max(0, Math.round(Math.abs(el.scrollLeft) / width)));
    if (sizes[i] !== size) onSize(sizes[i]);
  };
  const go = (i: number) => ref.current?.scrollTo({ left: -i * width, behavior: 'smooth' });

  const height = Math.max(...sizes.map(sz => WIDGET_BOX[sz].height * slideScale(sz, width))) + 24;

  return (
    <div className="flex flex-col items-center">
      <div
        ref={ref}
        onScroll={onScroll}
        dir="rtl"
        className="flex w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        data-sizes={sizes.join(',')}
      >
        {sizes.map(sz => {
          const box = WIDGET_BOX[sz];
          const scale = slideScale(sz, width);
          return (
            <div key={sz} data-size={sz} className="flex w-full shrink-0 snap-center items-center justify-center" style={{ height }}>
              <div style={{ width: box.width * scale, height: box.height * scale }}>
                <div className="origin-top-right" style={{ width: box.width, height: box.height, transform: `scale(${scale})` }}>
                  {children(sz)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {sizes.length > 1 && (
        <>
          <div className="flex gap-[7px]" role="tablist" aria-label="اندازه">
            {sizes.map((sz, i) => (
              <button
                key={sz}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={WIDGET_BOX[sz].label}
                onClick={() => go(i)}
                className={classNames('h-[7px] w-[7px] rounded-full transition-colors', i === index ? 'bg-[#3c3c43]' : 'bg-[#c7c7cc]')}
              />
            ))}
          </div>
          <span className="mt-1.5 text-[13px] leading-5 text-[#6c6c70]">{WIDGET_BOX[size].label}</span>
        </>
      )}
    </div>
  );
};

export default SizeCarousel;
