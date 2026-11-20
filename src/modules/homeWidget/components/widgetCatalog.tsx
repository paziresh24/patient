import AppBar from '@/common/components/layouts/appBar';
import { SETTINGS_PAGE_BG, SettingsSection } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import Link from 'next/link';
import { WidgetKindItem } from '../types';
import { WALLPAPER, carry } from './controls';
import WidgetPreview from './widgetPreview';

/** /_/widgets/: every widget kind with a small live preview, one card each, in the site's settings style. */
export const WidgetCatalog = ({ kinds, query }: { kinds: WidgetKindItem[]; query: Record<string, string | undefined> }) => (
  <div dir="rtl" className={classNames('min-h-screen', SETTINGS_PAGE_BG)}>
    <AppBar title="ویجت‌های پذیرش۲۴" notification={false} largeTitle className="!bg-[#F2F2F2] !shadow-none" />
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-3 pb-6 pt-1">
      <p className="px-[18px] text-[13px] leading-5 text-[#767c86]">یک ویجت را انتخاب کنید تا تنظیماتش را ببینید.</p>
      {kinds.map(kind => (
        <SettingsSection key={kind.id}>
          <Link href={`/_/widgets/${kind.id}/${carry(query)}`} data-kind={kind.id} className="-mb-1 block transition-colors active:bg-black/[0.06]">
            <div className={`flex h-[112px] items-center justify-center ${WALLPAPER}`}>
              <div className="pointer-events-none" style={{ width: 180, height: 90 }}>
                <div className="origin-top-right scale-[0.6]">
                  <WidgetPreview spec={kind.preview} size="medium" />
                </div>
              </div>
            </div>
            <span className="flex min-h-[60px] flex-col justify-center px-[18px] py-2">
              <span className="text-[15px] leading-[23px] text-[#222]">{kind.title}</span>
              {kind.description && <span className="mt-0.5 truncate text-[12.5px] leading-[19px] text-[#767c86]">{kind.description}</span>}
            </span>
          </Link>
        </SettingsSection>
      ))}
    </div>
  </div>
);

export default WidgetCatalog;
