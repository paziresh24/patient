/**
 * Home-screen widget gallery (/_/widgets/): which widget, its settings, a live preview of each.
 * Opened by the app when a widget is placed (?id=<appWidgetId>&size=…&kind=…) or from inside the app.
 * Design stage: sample data (?sample=done|next) until the notifications endpoint exists.
 */
import { WidgetGallery, WidgetSize } from '@/modules/homeWidget';
import { sampleKinds } from '@/modules/homeWidget/sample';
import { useRouter } from 'next/router';

const SIZES: WidgetSize[] = ['small', 'medium', 'large'];

const WidgetsPage = () => {
  const { query, isReady } = useRouter();
  if (!isReady) return null;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const size = one(query.size) as WidgetSize | undefined;
  return (
    <WidgetGallery
      kinds={sampleKinds(one(query.sample) === 'next' ? 'next' : 'done')}
      widgetId={one(query.id)}
      size={size && SIZES.includes(size) ? size : undefined}
      initialKind={one(query.kind)}
    />
  );
};

export default WidgetsPage;
