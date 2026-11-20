import { SettingsSection } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import haptic from '@/common/utils/haptics';
import { Check, GripHorizontal } from 'lucide-react';
import { PointerEvent, useRef, useState } from 'react';
import { WidgetIcon } from './widgetIcons';

type Option = { id: string; title: string; icon?: string };

/** Same row as the site's SettingsRow (Telegram style): 18px start, 28px icon tile, 19px gap, inset divider. */
const ROW =
  "relative flex min-h-[50px] w-full items-center gap-[19px] ps-[18px] pe-4 text-start [--divider-start:65px] after:absolute after:bottom-0 after:end-0 after:start-[var(--divider-start)] after:h-px after:bg-black/[0.08] last:after:hidden after:content-['']";

const Tile = ({ icon }: { icon?: string }) => (
  <span className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px] bg-[#EEF2FF] text-primary">
    <WidgetIcon name={icon} size={18} />
  </span>
);

const Mark = ({ on }: { on: boolean }) =>
  on ? (
    <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-primary text-white" aria-label="روی ویجت">
      <Check size={14} strokeWidth={3} />
    </span>
  ) : (
    <span className="h-[22px] w-[22px] shrink-0 rounded-full border-[1.5px] border-[#C9C9D1]" aria-label="روی ویجت نیست" />
  );

/**
 * The quick-actions widget's shortcuts: «روی ویجت» in the widget's order (drag the handle to move; tap to take one off)
 * and the rest below (tap to add, up to `max`). At least one stays on the widget.
 */
export const ActionsOrder = ({ options, value, max, onChange }: { options: Option[]; value: string[]; max: number; onChange: (ids: string[]) => void }) => {
  const picked = value.map(id => options.find(o => o.id === id)).filter((o): o is Option => !!o);
  const rest = options.filter(o => !value.includes(o.id));
  const list = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; dy: number } | null>(null);
  const start = useRef({ y: 0, index: 0, height: 50 });

  const onDown = (e: PointerEvent, id: string) => {
    const row = (e.currentTarget as HTMLElement).closest('[data-row]') as HTMLElement | null;
    start.current = { y: e.clientY, index: value.indexOf(id), height: row?.offsetHeight || 50 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id, dy: 0 });
    haptic('selection');
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const dy = e.clientY - start.current.y;
    const { index, height } = start.current;
    const to = Math.max(0, Math.min(value.length - 1, index + Math.round(dy / height)));
    if (to !== value.indexOf(drag.id)) {
      const next = value.filter(id => id !== drag.id);
      next.splice(to, 0, drag.id);
      onChange(next);
      haptic('selection');
    }
    setDrag({ id: drag.id, dy: dy - (to - index) * height });
  };
  const onUp = () => setDrag(null);

  return (
    <>
      <SettingsSection title={`روی ویجت (${picked.length.toLocaleString('fa-IR')} از ${max.toLocaleString('fa-IR')})`} footer="برای جابه‌جایی، ردیف را بکشید.">
        <div ref={list}>
          {picked.map(o => (
            <div
              key={o.id}
              data-row
              className={classNames(ROW, 'bg-white', drag?.id === o.id && 'z-10 shadow-[0_6px_18px_rgba(0,0,0,0.12)]')}
              style={drag?.id === o.id ? { transform: `translateY(${drag.dy}px)` } : undefined}
            >
              <Tile icon={o.icon} />
              <button
                type="button"
                className="min-w-0 flex-1 py-3 text-start text-[15px] leading-[23px] text-[#222]"
                onClick={() => picked.length > 1 && onChange(value.filter(id => id !== o.id))}
              >
                {o.title}
              </button>
              <span
                role="button"
                aria-label={`جابه‌جایی ${o.title}`}
                className="flex h-[44px] w-[36px] shrink-0 touch-none items-center justify-center text-[#B0B0BA]"
                onPointerDown={e => onDown(e, o.id)}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
              >
                <GripHorizontal size={18} strokeWidth={1.8} />
              </span>
              <button type="button" onClick={() => picked.length > 1 && onChange(value.filter(id => id !== o.id))}>
                <Mark on />
              </button>
            </div>
          ))}
        </div>
      </SettingsSection>
      {rest.length > 0 && (
        <SettingsSection title="بقیهٔ اقدام‌ها" footer={picked.length >= max ? `ویجت حداکثر ${max.toLocaleString('fa-IR')} اقدام دارد؛ برای افزودن، یکی را بردارید.` : undefined}>
          {rest.map(o => (
            <button
              key={o.id}
              type="button"
              disabled={picked.length >= max}
              className={classNames(ROW, 'disabled:opacity-50', 'active:bg-black/[0.06]')}
              onClick={() => onChange([...value, o.id])}
            >
              <Tile icon={o.icon} />
              <span className="min-w-0 flex-1 py-3 text-[15px] leading-[23px] text-[#222]">{o.title}</span>
              <Mark on={false} />
            </button>
          ))}
        </SettingsSection>
      )}
    </>
  );
};

export default ActionsOrder;
