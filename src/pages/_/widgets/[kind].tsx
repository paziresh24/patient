/** One widget's page (/_/widgets/<kind>/): large live preview and its settings. See ./index.tsx. */
import Loading from '@/common/components/atom/loading';
import { SettingsButton } from '@/common/components/settings/settingsList';
import { WidgetDetail } from '@/modules/homeWidget';
import { WidgetState } from '@/modules/homeWidget/components/widgetState';
import { useWidgetGallery } from '@/modules/homeWidget/useWidgetGallery';
import { useWidgetQuery } from '@/modules/homeWidget/useWidgetQuery';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import { useLandPendingPin } from '@/modules/homeWidget/pendingPin';

const WidgetKindPage = () => {
  const q = useWidgetQuery();
  const router = useRouter();
  // The first load uses the saved settings from the query, so the preview starts as the widget is now.
  const gallery = useWidgetGallery({ center: q.all.center, patient_name: q.all.patient_name, theme: q.all.theme }, q.sample, q.isReady);
  const kind = gallery.data?.find(k => k.id === q.kind);
  const landing = useLandPendingPin(q.widgetId, q.all, q.isReady);
  useEffect(() => {
    if (q.isReady && gallery.isSuccess && !kind) router.replace('/_/widgets/');
  }, [q.isReady, gallery.isSuccess, kind, router]);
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
  if (gallery.isError) return <WidgetState error onRetry={() => gallery.refetch()} />;
  if (!kind) return null;
  return <WidgetDetail key={kind.id} kind={kind} widgetId={q.widgetId} size={q.size} query={{ ...q.all, ...q.carried }} sample={q.sample} />;
};

export default WidgetKindPage;
