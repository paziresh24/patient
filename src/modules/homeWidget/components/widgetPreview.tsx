import classNames from '@/common/utils/classNames';
import { Themed, WidgetBlock, WidgetSize, WidgetSpec } from '../types';

/** Sizes as the launcher gives them (dp = CSS px): the app picks small under 200dp wide, large from 180dp tall. */
export const WIDGET_BOX: Record<WidgetSize, { width: number; height: number; label: string }> = {
  small: { width: 150, height: 150, label: 'کوچک' },
  medium: { width: 300, height: 150, label: 'متوسط' },
  large: { width: 300, height: 300, label: 'بزرگ' },
};

/** Same fallback as HomeWidget.viewFor: a missing size uses its neighbour. */
const ORDER: Record<WidgetSize, WidgetSize[]> = {
  large: ['large', 'medium', 'small'],
  small: ['small', 'medium', 'large'],
  medium: ['medium', 'small', 'large'],
};

type Theme = 'light' | 'dark';

const color = (c: Themed | undefined, theme: Theme) => (typeof c === 'string' ? c : c?.[theme] ?? c?.light);

const digits = (s: string) => s.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

const countdown = (until: number | string | undefined, now: number) => {
  const ms = Math.max(0, Number(until) - now);
  const m = Math.floor(ms / 60000);
  return digits(`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`);
};

const Block = ({ block, theme, axis, now }: { block: WidgetBlock; theme: Theme; axis: 'column' | 'row'; now: number }) => {
  const size = block.size ? `${block.size}px` : undefined;
  switch (block.type) {
    case 'column':
    case 'row':
      return (
        <div className={classNames('flex min-w-0', block.type === 'column' ? 'flex-col items-start' : 'flex-row items-center')}>
          {block.children?.map((child, i) => (
            <Block key={i} block={child} theme={theme} axis={block.type as 'column' | 'row'} now={now} />
          ))}
        </div>
      );
    case 'spacer':
      return <div className="shrink-0" style={axis === 'column' ? { height: block.size ?? 8 } : { width: block.size ?? 8 }} />;
    case 'text':
      return (
        <span
          className={classNames('max-w-full leading-snug', { 'font-bold': block.bold, 'line-clamp-1': block.maxLines === 1, 'line-clamp-2': block.maxLines === 2 })}
          style={{ fontSize: size, color: color(block.color, theme) }}
        >
          {block.text}
        </span>
      );
    case 'chip': {
      const [l, t, r, b] = block.padding ?? [10, 4, 10, 4];
      return (
        <span
          className="inline-flex rounded-full font-medium"
          style={{ fontSize: size, color: color(block.color, theme), background: color(block.background, theme), padding: `${t}px ${r}px ${b}px ${l}px` }}
        >
          {block.text}
        </span>
      );
    }
    case 'timer':
      return (
        <span className="font-bold tabular-nums" style={{ fontSize: size, color: color(block.color, theme) }}>
          {countdown(block.until, now)}
        </span>
      );
    default:
      return null;
  }
};

/**
 * The widget as the phone draws it (p24_widget.xml): rounded card, 14/10/14/12 padding, a header (icon + title)
 * when the widget is at least 100dp tall, the body vertically centred.
 */
export const WidgetPreview = ({ spec, size, theme = 'light', now = Date.now() }: { spec: WidgetSpec; size: WidgetSize; theme?: Theme; now?: number }) => {
  const box = WIDGET_BOX[size];
  const view = ORDER[size].map(s => spec.views[s]).find(Boolean);
  const bg = theme === 'dark' ? '#1F2430' : spec.background ?? '#FFFFFF';
  return (
    <div
      dir="rtl"
      className="flex flex-col overflow-hidden rounded-[20px] shadow-[0_4px_16px_rgba(15,23,42,0.18)]"
      style={{ width: box.width, height: box.height, background: bg, padding: '10px 14px 12px 14px' }}
      aria-label={spec.title}
    >
      {box.height >= 100 && (
        <div className="mb-[6px] flex items-center gap-[6px]">
          <img src="/favicon.ico" alt="" className="h-[18px] w-[18px] rounded-full" />
          <span className="truncate text-[12px]" style={{ color: theme === 'dark' ? '#9CA3AF' : '#6B7280' }}>
            {spec.title || 'پذیرش۲۴'}
          </span>
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col justify-center">{view && <Block block={view} theme={theme} axis="column" now={now} />}</div>
    </div>
  );
};

export default WidgetPreview;
