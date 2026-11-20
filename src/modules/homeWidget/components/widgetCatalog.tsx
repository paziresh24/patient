import AppBar from '@/common/components/layouts/appBar';
import { SETTINGS_PAGE_BG, SettingsActionRow, SettingsSection } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { ChevronLeft, Download } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { WidgetKindItem } from '../types';
import { WALLPAPER, carry } from './controls';
import WidgetPreview, { WIDGET_BOX } from './widgetPreview';

/** The card's preview: the medium widget (4×1) at its real proportions, exactly as wide as the card's text column. */
const ScaledPreview = ({ kind }: { kind: WidgetKindItem }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(326);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth || 326);
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const scale = width / WIDGET_BOX.medium.width;
  return (
    <div ref={ref} className="pointer-events-none w-full" style={{ height: WIDGET_BOX.medium.height * scale }}>
      <div className="origin-top-right" style={{ transform: `scale(${scale})` }}>
        <WidgetPreview spec={kind.preview} size="medium" />
      </div>
    </div>
  );
};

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

const KindCard = ({ kind, query }: { kind: WidgetKindItem; query: Record<string, string | undefined> }) => (
  <SettingsSection>
    <Link
      href={`/_/widgets/${kind.id}/${carry(query)}`}
      data-kind={kind.id}
      className="-mb-1 block transition-colors active:bg-black/[0.06]"
    >
      <div className={`px-4 py-4 ${WALLPAPER}`}>
        <ScaledPreview kind={kind} />
      </div>
      <span className="flex min-h-[64px] items-center gap-3 px-4 py-2.5">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] leading-[23px] text-[#222]">{kind.title}</span>
          {kind.description && <span className="mt-0.5 text-[12.5px] leading-[19px] text-[#767c86]">{kind.description}</span>}
        </span>
        <ChevronLeft size={18} className="shrink-0 text-[#c4c4c7]" aria-hidden />
      </span>
    </Link>
  </SettingsSection>
);

/**
 * /_/widgets/: every widget kind this user may place, in the server's sections (doctor / the user's own / general) and
 * order, each with a live preview drawn from the server's design. A patient never gets doctor kinds (the server's rule).
 * Outside the Android app (nothing can be placed from here) a card at the top says where widgets come from.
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
}) => (
  <div dir="rtl" className={classNames('min-h-screen', SETTINGS_PAGE_BG)}>
    <AppBar title="ویجت‌ها" notification={false} largeTitle className="!bg-[#F2F2F2] !shadow-none" />
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 px-3 pb-8 pt-1">
      {canPin ? (
        <p className="px-4 text-[13px] leading-5 text-[#767c86]">
          {query.id ? 'برای این ویجت یکی را انتخاب کنید.' : 'ویجت را انتخاب کنید، تنظیمش کنید و به صفحهٔ اصلی گوشی اضافه کنید.'}
        </p>
      ) : (
        <SettingsSection footer="ویجت‌ها را فقط از داخل اپ اندروید پذیرش۲۴ می‌توانید به صفحهٔ اصلی گوشی اضافه کنید.">
          <SettingsActionRow icon={Download} title="دریافت اپ پذیرش۲۴" onClick={() => window.location.assign(APP_URL)} />
        </SettingsSection>
      )}
      {groupBySection(kinds).map(group => (
        <section key={group.id} data-section={group.id} className="flex flex-col gap-3">
          <h2 className="px-4 text-[13px] font-semibold leading-5 text-primary">{group.title}</h2>
          {group.kinds.map(kind => (
            <KindCard key={kind.id} kind={kind} query={query} />
          ))}
        </section>
      ))}
    </div>
  </div>
);

export default WidgetCatalog;
