/**
 * Sokan preview API stand-in. Preview pages render real screens behind login from
 * sample data; every HTTP call of this build is answered here instead of the backends
 * (which would reject the shot pod: no session, no doctor). Unknown URLs get `[]` so a
 * section without a fixture shows its empty state rather than an error.
 */
import axios, { AxiosAdapter, AxiosInstance } from 'axios';
import * as clients from '@/common/apis/client';

export interface PreviewFixture {
  match: RegExp;
  data: unknown;
}

// axios.create() returns a callable, so instances are functions, not objects.
const isAxiosInstance = (value: unknown): value is AxiosInstance =>
  !!value && (typeof value === 'function' || typeof value === 'object') && typeof (value as AxiosInstance).request === 'function' && !!(value as AxiosInstance).defaults;

export const installPreviewMocks = (fixtures: PreviewFixture[]) => {
  const adapter: AxiosAdapter = async config => {
    const url = `${config.baseURL ?? ''}${config.url ?? ''}`;
    const hit = fixtures.find(f => f.match.test(url));
    // `[]` also reads as an empty object, so list and record consumers both get an empty state.
    return { data: hit ? hit.data : [], status: 200, statusText: 'OK', headers: {}, config };
  };
  [axios, ...Object.values(clients).filter(isAxiosInstance)].forEach(instance => {
    instance.defaults.adapter = adapter;
  });
};
