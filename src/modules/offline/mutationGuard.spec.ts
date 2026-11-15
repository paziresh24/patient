import axios from 'axios';
import { installOfflineMutationGuard, OFFLINE_ERROR_CODE } from './mutationGuard';

jest.mock('react-hot-toast', () => ({ toast: { error: jest.fn() } }));

describe('offline mutation guard', () => {
  const client = axios.create();
  client.defaults.adapter = async config => ({ data: 'ok', status: 200, statusText: 'OK', headers: {}, config });
  installOfflineMutationGuard([client]);

  afterEach(() => document.documentElement.removeAttribute('data-offline'));

  it('lets everything through while online', async () => {
    await expect(client.post('/x', {})).resolves.toMatchObject({ data: 'ok' });
  });

  it('stops writes but not reads while offline', async () => {
    document.documentElement.setAttribute('data-offline', '1');
    await expect(client.post('/x', {})).rejects.toMatchObject({ code: OFFLINE_ERROR_CODE });
    await expect(client.delete('/x')).rejects.toMatchObject({ code: OFFLINE_ERROR_CODE });
    await expect(client.get('/x')).resolves.toMatchObject({ data: 'ok' });
  });
});
