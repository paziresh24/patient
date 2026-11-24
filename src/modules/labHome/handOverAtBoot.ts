/** The boot half of handOver.tsx — only cheap DOM/UA checks, so it can live in the page's first bundle. */
import { requestFullPage } from '@/common/components/layouts/leanPage';
import { isPWA } from '@/common/utils/isPwa';
import { isNativeWebView } from '@/common/utils/isNativeWebView';

// Same attributes doctorDeviceCache.ts / newAppShell.ts set on <html> before React (inline scripts in _document).
const DOCTOR_DEVICE_DOM_ATTR = 'data-doctor-device';
const NEW_APP_SHELL_ATTR = 'data-floating-bottom-nav';

export const shouldHandOverAtBoot = () => {
  const html = document.documentElement;
  return html.getAttribute(DOCTOR_DEVICE_DOM_ATTR) === '1' || html.hasAttribute(NEW_APP_SHELL_ATTR) || isPWA() || isNativeWebView();
};

/** true when it handed over. */
export const handOverAtBoot = () => {
  if (!shouldHandOverAtBoot()) return false;
  requestFullPage();
  return true;
};
