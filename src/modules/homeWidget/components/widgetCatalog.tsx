import AppBar from '@/common/components/layouts/appBar';
import { SETTINGS_PAGE_BG, SettingsActionRow, SettingsSection } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { Download } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { WidgetKindItem, WidgetSize } from '../types';
import { carry } from './controls';
import WidgetPreview, { HOME_SCREEN_SCALE, WIDGET_BOX } from './widgetPreview';

const APP_URL = 'https://www.paziresh24.com/app';

/** Kinds in the server's order, grouped by the server's sections (the page keeps no list of its own). */
export const groupBySection = (kinds: WidgetKindItem[]) => {
  const groups: { id: string; title: string; kinds: WidgetKindItem[] }[] = [];
  for (const k of kinds) {
    const g = groups.find(x => x.id === k.section.id);
    if (g) g.kinds.push(k);
    else groups.push({ ...k.section, kinds: [k] });
  }
  return groups;
};

const fits = (kind: WidgetKindItem, size: WidgetSize) => !kind.sizes?.length || kind.sizes.includes(size);

/**
 * The size each kind is shown at, as it lands on a phone: the first two kinds that come as a 2×1 (the size a widget is
 * placed at by default) sit side by side, every other kind full width (its 4×1, or its first size when it has none).
 * A lone 2×1 would leave a hole, so it goes full width too.
 */
export const galleryLayout = (kinds: WidgetKindItem[]): { kind: WidgetKindItem; size: WidgetSize }[] => {
  const smalls = kinds.filter(k => fits(k, 'small')).slice(0, 2);
  const paired = smalls.length === 2 ? smalls : [];
  return kinds.map(kind => ({
    kind,
    size: paired.includes(kind) ? 'small' : fits(kind, 'medium') ? 'medium' : kind.sizes?.[0] ?? 'medium',
  }));
};

/** The width the gallery has, so each widget is drawn at its real proportions and as large as the column allows. */
const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(358);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth || 358);
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  return { ref, width };
};

/**
 * Every widget at its size on the home screen (One UI shows a widget at 5/6 of its cells), with the launcher's gap
 * between two 2×1 (4 cells minus 2 + 2 cells): what the doctor sees here is what lands on the phone, never blown up.
 * A screen narrower than a 4×1 scales the whole grid down with it.
 */
export const gridScale = (width: number) => {
  const scale = Math.min(HOME_SCREEN_SCALE, width / WIDGET_BOX.medium.width);
  return { scale, width: WIDGET_BOX.medium.width * scale, gap: (WIDGET_BOX.medium.width - 2 * WIDGET_BOX.small.width) * scale };
};

/** One widget as it sits on the home screen, with its name under it; the whole cell opens its page. */
const GalleryCell = ({
  kind,
  size,
  scale,
  query,
  theme,
}: {
  kind: WidgetKindItem;
  size: WidgetSize;
  scale: number;
  query: Record<string, string | undefined>;
  theme: 'light' | 'dark';
}) => {
  const box = WIDGET_BOX[size];
  const half = box.width < WIDGET_BOX.medium.width;
  return (
    <Link
      href={`/_/widgets/${kind.id}/${carry(query)}`}
      data-kind={kind.id}
      data-size={size}
      className={classNames('flex flex-col items-center transition-transform active:scale-[0.97]', !half && 'col-span-2')}
    >
      <div className="pointer-events-none" style={{ width: box.width * scale, height: box.height * scale }}>
        <div className="origin-top-right" style={{ width: box.width, height: box.height, transform: `scale(${scale})` }}>
          <WidgetPreview spec={kind.preview} size={size} theme={theme} />
        </div>
      </div>
      <span className="mt-2 text-[12.5px] font-medium leading-5 text-[#6c6c70]">{kind.title}</span>
    </Link>
  );
};

/**
 * /_/widgets/: every widget kind this user may place, drawn as it will sit on the home screen (the server's design and
 * the user's own data), in the server's order — the iOS widget gallery: no cards or rows around them, only the name.
 * A patient never gets doctor kinds (the server's rule). Outside the Android app (nothing can be placed from here) a
 * card at the top says where widgets come from.
 */
export const WidgetCatalog = ({
  kinds,
  query,
  canPin,
}: {
  kinds: WidgetKindItem[];
  query: Record<string, string | undefined>;
  /** inside an app build that can add a widget (or opened by a placed widget) */
  canPin: boolean;
}) => {
  const { ref, width } = useWidth();
  // always the light design here (the owner, 2026-11-22: no dark previews on this page)
  const theme = 'light' as const;
  const groups = groupBySection(kinds);
  const grid = gridScale(width - 32);
  return (
    <div dir="rtl" className={classNames('min-h-screen', SETTINGS_PAGE_BG)}>
      <AppBar title="ویجت‌ها" notification={false} largeTitle className="!bg-[#F2F2F2] !shadow-none" />
      <div ref={ref} className="mx-auto flex w-full max-w-lg flex-col gap-7 px-4 pb-10 pt-3">
        {!canPin && (
          <SettingsSection footer="ویجت‌ها را فقط از داخل اپ اندروید پذیرش۲۴ می‌توانید به صفحهٔ اصلی گوشی اضافه کنید.">
            <SettingsActionRow icon={Download} title="دریافت اپ پذیرش۲۴" onClick={() => window.location.assign(APP_URL)} />
          </SettingsSection>
        )}
        {canPin && query.id && <p className="text-center text-[14px] leading-6 text-[#6c6c70]">کدام ویجت این‌جا نشان داده شود؟</p>}
        {groups.map(group => (
          <section key={group.id} data-section={group.id} className="flex flex-col gap-3">
            {/* one role sees one section: its name would only repeat the page's */}
            {groups.length > 1 && <h2 className="text-[13px] font-medium leading-5 text-[#6c6c70]">{group.title}</h2>}
            <div className="mx-auto grid grid-cols-2 gap-y-6" style={{ width: grid.width, columnGap: grid.gap }}>
              {galleryLayout(group.kinds).map(({ kind, size }) => (
                <GalleryCell key={kind.id} kind={kind} size={size} scale={grid.scale} query={query} theme={theme} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};

export default WidgetCatalog;
