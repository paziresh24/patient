import { dayToSecond } from '@/common/utils/dayToSecond';
import formData from '@/common/utils/formData';
import removeSubdomain from '@/common/utils/removeSubdomain';
import { setRumTerminal } from '@/common/services/rum/elastic/ids';
import { AxiosResponse } from 'axios';
import { getCookie, hasCookie, setCookie } from 'cookies-next';
import { v4 as uuidv4 } from 'uuid';
import { clinicClient } from '../../client';

export const setTerminal = async (): Promise<string | undefined> => {
  if (hasCookie('terminal_id')) return Promise.resolve(getCookie('terminal_id') as string | undefined);

  // Sentry 569/571/587: bot crawlers / blocked networks get Network Error or 403 on this
  // fire-and-forget POST and the unhandled rejection broke attribution, page views and the
  // search funnel. The id is best-effort — a failure must resolve to undefined, never reject.
  const data: AxiosResponse<any, any> | undefined = await clinicClient
    .post(
      `/api/setTerminal`,
      formData({
        terminal_id: getCookie('terminal_id') ?? uuidv4(),
        details: window.navigator.userAgent,
        ip: '0.0.0.0',
        type: 'web',
        version: '1',
      }),
    )
    .catch(() => undefined);
  if (!data) return undefined;

  if (hasCookie('terminal_id')) {
    setRumTerminal(getCookie('terminal_id') as string);
    return Promise.resolve(getCookie('terminal_id'));
  }

  const id = data?.data?.id;

  setCookie('terminal_id', id, {
    maxAge: dayToSecond(60),
    path: '/',
    domain: removeSubdomain(window.location.hostname),
  });
  setRumTerminal(id);

  return Promise.resolve(id);
};
