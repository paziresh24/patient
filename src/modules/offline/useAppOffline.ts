import { useEffect, useState } from 'react';
import { isOfflineNow } from './mutationGuard';

/**
 * True while the app shows «بدون اینترنت» (OfflineBanner marks <html data-offline>, new app only).
 * Follows that one mark instead of probing again, so every offline state on the page flips together with the pill.
 */
export const useAppOffline = () => {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(isOfflineNow());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-offline'] });
    return () => observer.disconnect();
  }, []);
  return offline;
};
