import { useEffect, useState } from 'react';

const stores: Record<string, string> = {
  direct: 'گوگل پلی',
  bazaar: 'کافه بازار',
  myket: 'مایکت',
  google_play: 'گوگل پلی',
};

const rateLinks: Record<string, string> = {
  direct: 'market://details?id=com.paziresh24.paziresh24',
  bazaar: 'intent://details?id=com.paziresh24.paziresh24#Intent;scheme=bazaar;package=com.farsitel.bazaar;action=android.intent.action.EDIT;S.browser_fallback_url=https%3A%2F%2Fcafebazaar.ir%2Fapp%2Fcom.paziresh24.paziresh24;end',
  myket: 'myket://comment?id=com.paziresh24.paziresh24',
  google_play: 'https://play.google.com/store/apps/details?id=com.paziresh24.paziresh24',
};

export const APP_DOWNLOAD_SOURCE_KEY = 'app:download_source';

// A browser-installed PWA (manifest start_url has no download_source) or an unknown value such as `twa` has no store to rate in.
export const isRateableStore = (downloadSource?: string | null): downloadSource is string =>
  !!downloadSource && Object.prototype.hasOwnProperty.call(stores, downloadSource);

export const usePwa = () => {
  const [isClient, setIsClient] = useState(false);
  useEffect(() => {
    if (typeof window !== 'undefined') setIsClient(true);
  }, []);
  const downloadSource = isClient ? localStorage.getItem(APP_DOWNLOAD_SOURCE_KEY) : null;
  const isKnownStore = isRateableStore(downloadSource);

  return {
    getRatingAppLink: isClient ? isKnownStore && rateLinks[downloadSource!] : false,
    appDownloadSource: isClient ? isKnownStore && stores[downloadSource!] : false,
    hasRateableStore: isClient && isKnownStore,
  };
};

export default usePwa;
