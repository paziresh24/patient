import AppBar from '@/common/components/layouts/appBar';
import Text from '@/common/components/atom/text';
import Link from 'next/link';
import { WidgetKindItem } from '../types';
import { WALLPAPER, carry } from './controls';
import WidgetPreview from './widgetPreview';

/** /_/widgets/: every widget kind with a small live preview; a card opens that widget's page. */
export const WidgetCatalog = ({ kinds, query }: { kinds: WidgetKindItem[]; query: Record<string, string | undefined> }) => (
  <div dir="rtl" className="min-h-screen bg-slate-50">
    <AppBar title="ویجت‌های پذیرش۲۴" notification={false} largeTitle className="!shadow-none border-b border-slate-100" />
    <div className="flex flex-col gap-3 p-4">
      {kinds.map(kind => (
        <Link
          key={kind.id}
          href={`/_/widgets/${kind.id}/${carry(query)}`}
          data-kind={kind.id}
          className="press flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white"
        >
          <div className={`flex h-[112px] items-center justify-center ${WALLPAPER}`}>
            <div className="pointer-events-none" style={{ width: 180, height: 90 }}>
              <div className="origin-top-right scale-[0.6]">
                <WidgetPreview spec={kind.preview} size="medium" />
              </div>
            </div>
          </div>
          <div className="flex min-w-0 flex-col px-4 py-3">
            <Text fontWeight="bold">{kind.title}</Text>
            {kind.description && <Text fontSize="sm" className="line-clamp-1 text-slate-500">{kind.description}</Text>}
          </div>
        </Link>
      ))}
    </div>
  </div>
);

export default WidgetCatalog;
