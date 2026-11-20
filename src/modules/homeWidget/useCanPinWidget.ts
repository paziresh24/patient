import { appWidgetStatus } from '@/modules/doctorHome/utils/nativePush';
import { useEffect, useState } from 'react';

/**
 * The page can put a widget on the home screen: opened by a placed widget (its launcher id), or inside an app build
 * that told us on launch the launcher can add one. Read after mount (storage), so server and first render agree.
 */
export const useCanPinWidget = (widgetId?: string) => {
  const [canPin, setCanPin] = useState(!!widgetId);
  useEffect(() => setCanPin(!!widgetId || appWidgetStatus().canPin), [widgetId]);
  return canPin;
};
