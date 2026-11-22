import classNames from '@/common/utils/classNames';
import { CSSProperties, Fragment, ReactNode } from 'react';
import { Themed, WidgetBlock, WidgetSize, WidgetSpec } from '../types';
import { WidgetIcon } from './widgetIcons';

/**
 * Sizes as the launcher gives them (dp = CSS px), measured on a Samsung (One UI, 5-column grid, 2026-11-22: 2×1
 * 150×98, 3×2 235×217, 5×1 406×98 — a column is ~85dp): 2×1, 4×1, 4×2, 2×2, 3×3. The app picks small under 200dp wide.
 */
/** One UI draws a widget at 5/6 of the size it reports (hsResizeRatio 0.833): what the eye sees on the home screen. */
export const HOME_SCREEN_SCALE = 5 / 6;

export const WIDGET_BOX: Record<WidgetSize, { width: number; height: number; label: string }> = {
  small: { width: 150, height: 98, label: 'کوچک' },
  medium: { width: 320, height: 98, label: 'متوسط' },
  wide: { width: 320, height: 217, label: 'بزرگ، عریض' },
  square: { width: 150, height: 217, label: 'مربع' },
  large: { width: 235, height: 336, label: 'بزرگ' },
};

/** Same fallback as HomeWidget.viewFor: a missing size uses its neighbour. */
const ORDER: Record<WidgetSize, WidgetSize[]> = {
  wide: ['wide', 'large', 'medium', 'small'],
  square: ['square', 'small', 'medium', 'large'],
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

/** «از **سارا** و ۲ بیمار دیگر» → the starred part bold (in boldColor). */
const rich = (text: string | undefined, bold: string | undefined): ReactNode =>
  (text ?? '').split('**').map((part, i) =>
    i % 2 ? (
      <b key={i} className="font-bold" style={{ color: bold }}>
        {part}
      </b>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );

const RADIUS: Record<string, string> = { r14: '14px', r16: '16px', pill: '999px' };
/** [start, top, end, bottom] in dp, start on the right (the widget is right-to-left), as CustomLayout.setViewPadding. */
const pad = (p?: number[]): CSSProperties =>
  p && p.length === 4 ? { paddingTop: p[1], paddingBottom: p[3], paddingRight: p[0], paddingLeft: p[2] } : {};

/**
 * The tree for the widget's real size, as the app's HomeWidget.fit: a block with «hideBelowWidth» / «hideBelowHeight» is
 * left out when the widget is narrower / shorter than that, one with «hideAboveWidth» / «hideAboveHeight» (a compact
 * variant) when it is wider / taller.
 */
export const fitToSize = (block: WidgetBlock | undefined, width: number, height: number): WidgetBlock | undefined => {
  if (!block) return undefined;
  if ((block.hideBelowHeight ?? 0) > height || (block.hideBelowWidth ?? 0) > width) return undefined;
  if (block.hideAboveWidth !== undefined && width > block.hideAboveWidth) return undefined;
  if (block.hideAboveHeight !== undefined && height > block.hideAboveHeight) return undefined;
  if (!block.children) return block;
  return { ...block, children: block.children.map(c => fitToSize(c, width, height)).filter((c): c is WidgetBlock => !!c) };
};

/**
 * A row of tiles («itemWidth»), as the app's CustomLayout: as many to a row as fit the width (at most «maxColumns»), in
 * as many rows as fit the height (at most «wrap»); what does not fit is left out from the end.
 */
export const tileGrid = (block: WidgetBlock, width: number, height: number) => {
  const item = block.itemWidth ?? 0;
  let cols = item > 0 ? Math.max(1, Math.floor(width / item)) : Infinity;
  if ((block.maxColumns ?? 0) > 0) cols = Math.min(cols, block.maxColumns as number);
  const gap = Math.max(0, block.rowGap ?? 0);
  let rows = Math.max(1, block.wrap ?? 1);
  if (block.itemHeight && height > 0) rows = Math.min(rows, Math.max(1, Math.floor((height + gap) / (block.itemHeight + gap))));
  const kids = block.children ?? [];
  const shown = cols === Infinity ? kids : kids.slice(0, cols * rows);
  const lines: WidgetBlock[][] = [];
  const per = cols === Infinity ? Math.max(1, shown.length) : cols;
  for (let i = 0; i < shown.length; i += per) lines.push(shown.slice(i, i + per));
  return { lines, cols: per, gap };
};

type Room = { width: number; height: number };

/**
 * How a block sits in its parent, as the app's LinearLayouts (CustomLayout + res/layout/p24_rv_*.xml):
 * in a column every row / column spans the width (match_parent) and «grow» takes a share of the height left; in a row a
 * column takes the width left (weight 1) unless «grow»: false (as wide as its content), a row grows only with «grow».
 * A block with its own «width» keeps it.
 */
const placement = (block: WidgetBlock, axis: 'column' | 'row'): CSSProperties => {
  if (block.width) return { width: block.width, flex: 'none', ...(axis === 'column' ? {} : { alignSelf: 'stretch' }) };
  if (axis === 'column') return { alignSelf: 'stretch', ...(block.grow ? { flex: '1 1 0%', minHeight: 0 } : { flex: 'none' }) };
  if (block.type === 'column') return block.grow === false ? { flex: 'none' } : { flex: '1 1 0%', minWidth: 0 };
  return block.grow ? { flex: '1 1 0%', minWidth: 0, alignSelf: 'stretch' } : { flex: 'none' };
};

/** LinearLayout.setGravity: «center» both ways, «middle» centred top to bottom at the start, «end» at the end. */
const gravityOf = (g: string | undefined, isRow: boolean): CSSProperties =>
  isRow
    ? { alignItems: 'center', justifyContent: g === 'center' ? 'center' : g === 'end' ? 'flex-end' : 'flex-start' }
    : {
        justifyContent: g === 'center' || g === 'middle' ? 'center' : 'flex-start',
        alignItems: g === 'center' ? 'center' : g === 'end' ? 'flex-end' : 'flex-start',
      };

/** The app's default text colours (p24_rv_text / p24_rv_chip) when a template leaves them out. */
const TEXT_INK = '#1F2937';
const CHIP_INK = '#3861FB';
const CHIP_SURFACE = 'rgba(56, 97, 251, 0.12)';

/** The new design's blocks (frame «bare»), the same rules as the app's CustomLayout (ui=2). */
const BlockV2 = ({ block, theme, axis, room }: { block: WidgetBlock; theme: Theme; axis: 'column' | 'row'; room: Room }) => {
  switch (block.type) {
    case 'column':
    case 'row': {
      const isRow = block.type === 'row';
      const p = block.padding ?? [0, 0, 0, 0];
      const inner = { width: Math.max(1, room.width - p[0] - p[2]), height: Math.max(1, room.height - p[1] - p[3]) };
      const surface: CSSProperties = {
        ...pad(block.padding),
        background: block.background ? color(block.background, theme) : undefined,
        borderRadius: block.shape && block.background ? RADIUS[block.shape] : undefined,
        cursor: block.url ? 'pointer' : undefined,
      };
      if (isRow && block.itemWidth) {
        const { lines, cols, gap } = tileGrid(block, inner.width, inner.height);
        return (
          <div className="flex flex-col items-center" style={{ ...placement(block, axis), ...surface, rowGap: gap }}>
            {lines.map((line, r) => (
              <div key={r} className="flex flex-row items-start" style={{ justifyContent: r === 0 && block.gravity === 'center' ? 'center' : 'flex-start' }}>
                {line.map((child, i) => <BlockV2 key={i} block={child} theme={theme} axis="row" room={{ width: block.itemWidth as number, height: inner.height }} />)}
                {/* a shorter row after the first keeps the columns */}
                {r > 0 && Array.from({ length: cols - line.length }, (_, i) => <span key={`e${i}`} className="shrink-0" style={{ width: block.itemWidth }} />)}
              </div>
            ))}
          </div>
        );
      }
      return (
        <div className={classNames('flex', isRow ? 'flex-row' : 'flex-col')} style={{ ...placement(block, axis), ...gravityOf(block.gravity, isRow), ...surface }}>
          {block.children?.map((child, i) => <BlockV2 key={i} block={child} theme={theme} axis={block.type as 'column' | 'row'} room={inner} />)}
        </div>
      );
    }
    case 'spacer': {
      // p24_rv_spacer: «size» across, «height» (or «size») down
      const s = block.size ?? 8;
      return <span className="shrink-0" style={{ width: s, height: block.height ?? s }} />;
    }
    case 'image': {
      const size = block.size ?? 16;
      const crop = Math.min(0.45, Math.max(0, block.crop ?? 0));
      const inner = size / (1 - 2 * crop);
      if (!block.src) return null;
      return (
        <span className={classNames('inline-flex shrink-0 overflow-hidden', block.round && 'rounded-full')} style={{ width: size, height: size, padding: 0 }}>
          <img src={block.src} alt="" style={{ width: inner, height: inner, maxWidth: 'none', margin: -inner * crop }} />
        </span>
      );
    }
    case 'progress':
      return (
        <span
          className="inline-block shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
          style={{ width: block.size ?? 13, height: block.size ?? 13, color: color(block.color, theme) }}
          aria-label="در حال به‌روزرسانی"
        />
      );
    case 'icon': {
      const size = block.size ?? 16;
      const surface: CSSProperties = { ...pad(block.padding), background: color(block.background, theme), borderRadius: block.shape ? RADIUS[block.shape] : undefined };
      if (block.name === 'dot')
        return (
          <span className="inline-flex shrink-0" style={pad(block.padding)}>
            <span className="rounded-full" style={{ width: size, height: size, background: color(block.color, theme) }} />
          </span>
        );
      if (block.name === 'logo')
        return (
          <span className="inline-flex shrink-0" style={surface}>
            <img src="/favicon.ico" alt="" className="rounded-full" style={{ width: size, height: size }} />
          </span>
        );
      return (
        <span className="inline-flex shrink-0" style={{ ...surface, color: color(block.color, theme) }} title={block.description}>
          {block.svg?.d ? (
            <svg width={size} height={size} viewBox={`0 0 ${block.svg.viewBox?.[0] ?? 24} ${block.svg.viewBox?.[1] ?? 24}`} fill="none" aria-hidden>
              <path
                d={block.svg.d}
                fill={block.svg.fill ? 'currentColor' : 'none'}
                stroke={block.svg.fill ? 'none' : 'currentColor'}
                strokeWidth={block.svg.stroke ?? 1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <WidgetIcon name={block.name} path={block.path} size={size} />
          )}
        </span>
      );
    }
    case 'text': {
      // TextImages: the site's font, the font's own line height (no extra padding), «maxLines» (3 unless said), «…»
      const lines = Math.max(1, block.maxLines ?? 3);
      return (
        <span
          className={classNames('min-w-0 max-w-full overflow-hidden', lines === 1 ? 'block truncate' : '', { 'font-bold': block.bold })}
          style={{
            ...(lines > 1 ? { display: '-webkit-box', WebkitBoxOrient: 'vertical' as const, WebkitLineClamp: lines } : {}),
            fontSize: block.size ?? 14,
            lineHeight: 'normal',
            color: color(block.color, theme) ?? TEXT_INK,
            flex: 'none',
            ...(block.width ? { width: block.width } : {}),
            ...(block.align ? { textAlign: block.align === 'center' ? 'center' : block.align === 'end' ? 'left' : 'right' } : {}),
          }}
        >
          {rich(block.text, color(block.boldColor, theme))}
        </span>
      );
    }
    case 'chip': {
      const dot = color(block.dot, theme);
      return (
        <span
          className="inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap rounded-full"
          style={{
            fontSize: block.size ?? 12,
            lineHeight: 'normal',
            fontWeight: block.bold ? 700 : undefined,
            color: color(block.color, theme) ?? CHIP_INK,
            background: color(block.background, theme) ?? CHIP_SURFACE,
            ...pad(block.padding ?? [10, 4, 10, 4]),
          }}
        >
          {dot && <span className="h-[6px] w-[6px] shrink-0 rounded-full" style={{ background: dot }} />}
          {rich(block.text, color(block.boldColor, theme))}
        </span>
      );
    }
    default:
      return null;
  }
};

/**
 * The widget as the phone draws it (p24_widget.xml): rounded card, 14/10/14/12 padding, a header (icon + title)
 * when the widget is at least 100dp tall, the body vertically centred.
 */
export const WidgetPreview = ({
  spec,
  size,
  theme = 'light',
  now = Date.now(),
  box: givenBox,
}: {
  spec: WidgetSpec;
  size: WidgetSize;
  theme?: Theme;
  now?: number;
  /** a kind's own cell size for this size (the quick actions' 2×2) */
  box?: { width: number; height: number };
}) => {
  const box = givenBox ?? WIDGET_BOX[size];
  const view = ORDER[size].map(s => spec.views[s]).find(Boolean);
  if (spec.frame === 'bare') {
    // p24_widget_bare.xml: 24px corners, no padding or header of its own; the tree keeps the spacing grid
    const fs = spec.frame_style;
    const fp = fs?.padding;
    const fitted = fitToSize(view, box.width, box.height);
    const surface = color(fs?.background, theme) ?? spec.background ?? (theme === 'dark' ? '#1C1C22' : '#FFFFFF');
    const clear = /^#[0-9a-f]{6}00$/i.test(surface);
    return (
      <div
        dir="rtl"
        className={classNames('flex flex-col overflow-hidden', !clear && 'shadow-[0_1px_3px_rgba(0,0,0,0.12)]')}
        style={{ width: box.width, height: box.height, background: clear ? 'transparent' : surface, borderRadius: fs?.radius ?? 24, ...pad(fs?.padding) }}
        aria-label={spec.title}
      >
        {fitted && <BlockV2 block={fitted} theme={theme} axis="column" room={{ width: box.width - (fp?.[0] ?? 0) - (fp?.[2] ?? 0), height: box.height - (fp?.[1] ?? 0) - (fp?.[3] ?? 0) }} />}
      </div>
    );
  }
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
