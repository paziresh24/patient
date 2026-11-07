import type { AxiosInstance } from 'axios';

export const OFFLINE_ERROR_CODE = 'ERR_P24_OFFLINE';
export const OFFLINE_ACTION_MESSAGE = 'اینترنت قطع است؛ این کار بدون اینترنت ممکن نیست.';
const SAFE_METHODS = new Set(['get', 'head', 'options']);

/** The banner (OfflineBanner) marks <html data-offline> while the site cannot be reached. */
export const isOfflineNow = () => typeof document !== 'undefined' && document.documentElement.hasAttribute('data-offline');

/**
 * While offline, anything that would change data (send a message, cancel/move a turn, pay, book…) is stopped
 * before it leaves the device, with one clear message — instead of hanging until a timeout. Reads are untouched.
 */
export const installOfflineMutationGuard = (clients: AxiosInstance[]) => {
  if (typeof window === 'undefined') return;
  clients.forEach(client => {
    client.interceptors.request.use(config => {
      if (!isOfflineNow() || SAFE_METHODS.has(String(config.method ?? 'get').toLowerCase())) return config;
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { toast } = require('react-hot-toast') as typeof import('react-hot-toast');
      toast.error(OFFLINE_ACTION_MESSAGE, { id: 'offline-action' });
      const error: any = new Error(OFFLINE_ACTION_MESSAGE);
      error.code = OFFLINE_ERROR_CODE;
      error.config = config;
      return Promise.reject(error);
    });
  });
};
