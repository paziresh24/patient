import { setTerminal } from './setTerminal';

// The clinic axios instance pulls the whole app environment, so mock the module that builds it.
jest.mock('../../client', () => ({
  clinicClient: { post: jest.fn() },
}));
jest.mock('uuid', () => ({ v4: jest.fn(() => 'uuid-1') }));
jest.mock('@/common/services/rum/elastic/ids', () => ({ setRumTerminal: jest.fn() }));
jest.mock('@/common/utils/formData', () => jest.fn((o: unknown) => o));
jest.mock('@/common/utils/dayToSecond', () => ({ dayToSecond: jest.fn(() => 1) }));
jest.mock('@/common/utils/removeSubdomain', () => jest.fn((h: string) => h));

const { clinicClient } = require('../../client');

describe('setTerminal survives network failures (Sentry 569/571/587)', () => {
  beforeEach(() => {
    document.cookie = 'terminal_id=; path=/; max-age=0';
    (clinicClient.post as jest.Mock).mockReset();
  });

  it('resolves with the id when the terminal call succeeds', async () => {
    (clinicClient.post as jest.Mock).mockResolvedValueOnce({ data: { id: 't-42' } });
    document.cookie = 'terminal_id=; path=/; max-age=0';
    await expect(setTerminal()).resolves.toBe('t-42');
  });

  it('never rejects: a failed POST (bot crawl, offline, 403) resolves to undefined', async () => {
    (clinicClient.post as jest.Mock).mockRejectedValueOnce(new Error('Network Error'));
    await expect(setTerminal()).resolves.toBeUndefined();
  });
});
