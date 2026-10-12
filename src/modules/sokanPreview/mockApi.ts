/**
 * Sokan preview API stand-in. Preview pages render real screens behind login from
 * sample data; every HTTP call of this build is answered here instead of the backends
 * (which would reject the shot pod: no session, no doctor). Unknown URLs get `{}` so a
 * section without a fixture shows its empty state rather than an error.
 */
import axios, { AxiosAdapter, AxiosInstance } from 'axios';
import * as clients from '@/common/apis/client';

export interface PreviewFixture {
  match: RegExp;
  data: unknown;
}

const isAxiosInstance = (value: unknown): value is AxiosInstance =>
  !!value && typeof value === 'object' && 'defaults' in value && typeof (value as AxiosInstance).request === 'function';

export const installPreviewMocks = (fixtures: PreviewFixture[]) => {
  const adapter: AxiosAdapter = async config => {
    const url = `${config.baseURL ?? ''}${config.url ?? ''}`;
    const hit = fixtures.find(f => f.match.test(url));
    return { data: hit ? hit.data : {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  [axios, ...Object.values(clients).filter(isAxiosInstance)].forEach(instance => {
    instance.defaults.adapter = adapter;
  });
};
