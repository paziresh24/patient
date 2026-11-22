/**
 * Home-screen widget catalog (/_/widgets/): every widget kind with a small live preview; a card opens /_/widgets/<kind>/.
 * Opened by the app when a widget is placed (?id=<appWidgetId>&size=…) or from inside the app; id/size/sample carry over.
 * Previews come from the notifications service (GET /me/widget/gallery, the user's own data); ?sample= in development.
 */
import Loading from '@/common/components/atom/loading';
import { SettingsButton } from '@/common/components/settings/settingsList';
import { WidgetCatalog } from '@/modules/homeWidget';
import { useWidgetGallery } from '@/modules/homeWidget/useWidgetGallery';
import { useWidgetQuery } from '@/modules/homeWidget/useWidgetQuery';
import { WidgetState } from '@/modules/homeWidget/components/widgetState';
import { useCanPinWidget } from '@/modules/homeWidget/useCanPinWidget';
import { useLandPendingPin } from '@/modules/homeWidget/pendingPin';

const WidgetsPage = () => {
  const q = useWidgetQuery();
  const gallery = useWidgetGallery({ size: q.all.size }, q.sample, q.isReady);
  const canPin = useCanPinWidget(q.widgetId);
  const landing = useLandPendingPin(q.widgetId, q.all, q.isReady);
  if (landing) {
    const title = gallery.data?.find(k => k.id === landing.kind)?.title;
    return (
      <WidgetState>
        <p className="text-[15px] font-semibold text-[#1C1C22]">{title ? `ویجت «${title}» آماده است` : 'ویجت آماده است'}</p>
        <p className="text-[13px] leading-5 text-[#767c86]">با همان تنظیماتی که انتخاب کردید روی صفحهٔ اصلی گوشی نشان داده می‌شود.</p>
        <SettingsButton onClick={landing.apply}>نمایش روی صفحهٔ اصلی</SettingsButton>
      </WidgetState>
    );
  }
  if (!q.isReady || gallery.isLoading) return <WidgetState><Loading /></WidgetState>;
  if (gallery.isError || !gallery.data) return <WidgetState error onRetry={() => gallery.refetch()} />;
  return <WidgetCatalog kinds={gallery.data} query={q.carried} canPin={canPin} />;
};

export default WidgetsPage;
