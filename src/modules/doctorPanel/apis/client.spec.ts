import axios from 'axios';

const seen: any[] = [];
jest.mock('@/common/apis/client', () => {
  const instance = require('axios').create({
    baseURL: 'https://apigw.paziresh24.com',
    adapter: async (config: any) => {
      (global as any).__seen.push({ baseURL: config.baseURL, url: config.url, doctor: config.headers.get('x-secretary-doctor-id') });
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    },
  });
  // the real shared client gets this in common/apis/client.ts
  require('@/modules/doctorPanel/secretary/routing').installSecretaryRouting(instance);
  return { apiGatewayClient: instance };
});

import { apiGatewayClient } from '@/common/apis/client';
import { actAsDoctorConfig, setActingDoctor } from '../secretary/gateway';
import { panelGateway, panelLegacyV1 } from './client';

beforeEach(() => {
  window.history.pushState({}, '', '/_/'); // a page where a secretary acts for the doctor
  (global as any).__seen = seen;
  seen.length = 0;
  panelLegacyV1.defaults.adapter = async (config: any) => {
    seen.push({ baseURL: config.baseURL, url: config.url, doctor: config.headers.get('x-secretary-doctor-id') });
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  };
});
afterEach(() => setActingDoctor(null));

describe('panel clients in secretary mode', () => {
  it('sends only calls the gateway can serve; the app’s own calls (login check…) stay as they were', async () => {
    setActingDoctor('42');
    await panelGateway.get('/v1/luthuli/sample-duration');
    await apiGatewayClient.get('/v1/auth/me');
    await panelLegacyV1.get('/doctor/profile');

    expect(seen[0]).toEqual({ baseURL: undefined, url: '/patient/api/secretary-gw/gw/v1/luthuli/sample-duration', doctor: '42' });
    expect(seen[1]).toEqual({ baseURL: 'https://apigw.paziresh24.com', url: '/v1/auth/me', doctor: undefined });
    expect(seen[2]).toEqual({ baseURL: undefined, url: '/patient/api/secretary-gw/v1/doctor/profile', doctor: '42' });
  });

  it('checks the method and keeps the query', async () => {
    setActingDoctor('42');
    await panelLegacyV1.delete('/doctor/center/workhours'); // not allowed for DELETE: stays direct
    await panelLegacyV1.get('/doctor/vacation/7?from=1');
    expect(seen[0].url).toBe('/doctor/center/workhours');
    expect(seen[1].url).toBe('/patient/api/secretary-gw/v1/doctor/vacation/7?from=1');
  });

  it('a call marked as the doctor\'s goes to the gateway on any page, and the marker never leaves the browser', async () => {
    setActingDoctor('42');
    window.history.pushState({}, '', '/s/'); // search: not the doctor\'s side of the app
    const marked: any[] = [];
    panelLegacyV1.defaults.adapter = async (config: any) => {
      marked.push({ url: config.url, doctor: config.headers.get('x-secretary-doctor-id'), marker: config.headers.get('x-p24-act-as-doctor') });
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };
    await panelLegacyV1.get('/doctor/profile', actAsDoctorConfig());
    await panelLegacyV1.get('/doctor/profile'); // the same call, unmarked, stays the secretary\'s own
    expect(marked[0]).toEqual({ url: '/patient/api/secretary-gw/v1/doctor/profile', doctor: '42', marker: undefined });
    expect(marked[1]).toEqual({ url: '/doctor/profile', doctor: undefined, marker: undefined });
  });

  it('is invisible for doctors', async () => {
    await panelGateway.post('/v1/n8n-nelson/webhook/workhour', {});
    await panelLegacyV1.get('/doctor/profile');
    expect(seen).toEqual([
      { baseURL: 'https://apigw.paziresh24.com', url: '/v1/n8n-nelson/webhook/workhour', doctor: undefined },
      { baseURL: 'https://api.paziresh24.com/V1', url: '/doctor/profile', doctor: undefined },
    ]);
  });
});
