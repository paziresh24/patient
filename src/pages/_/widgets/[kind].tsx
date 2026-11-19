/** One widget's page (/_/widgets/<kind>/): large live preview and its settings. See ./index.tsx. */
import { WidgetDetail } from '@/modules/homeWidget';
import { sampleKinds } from '@/modules/homeWidget/sample';
import { useWidgetQuery } from '@/modules/homeWidget/useWidgetQuery';
import { useRouter } from 'next/router';
import { useEffect } from 'react';

const WidgetKindPage = () => {
  const q = useWidgetQuery();
  const router = useRouter();
  const kind = q.isReady ? sampleKinds(q.sample).find(k => k.id === q.kind) : undefined;
  useEffect(() => {
    if (q.isReady && !kind) router.replace('/_/widgets/');
  }, [q.isReady, kind, router]);
  if (!kind) return null;
  return <WidgetDetail key={kind.id} kind={kind} widgetId={q.widgetId} size={q.size} query={{ ...q.all, ...q.carried }} />;
};

export default WidgetKindPage;
