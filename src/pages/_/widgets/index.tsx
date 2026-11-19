/**
 * Home-screen widget catalog (/_/widgets/): every widget kind with a small live preview; a card opens /_/widgets/<kind>/.
 * Opened by the app when a widget is placed (?id=<appWidgetId>&size=…) or from inside the app; id/size/sample carry over.
 * Design stage: sample data (?sample=done|next) until the notifications endpoint exists.
 */
import { WidgetCatalog } from '@/modules/homeWidget';
import { sampleKinds } from '@/modules/homeWidget/sample';
import { useWidgetQuery } from '@/modules/homeWidget/useWidgetQuery';

const WidgetsPage = () => {
  const q = useWidgetQuery();
  if (!q.isReady) return null;
  return <WidgetCatalog kinds={sampleKinds(q.sample)} query={q.carried} />;
};

export default WidgetsPage;
