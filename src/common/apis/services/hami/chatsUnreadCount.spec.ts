import axios from 'axios';
import { getChatsUnreadCount } from './chatsUnreadCount';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('getChatsUnreadCount', () => {
  beforeEach(() => jest.resetAllMocks());

  it('reads the total from Hami with the session cookie', async () => {
    mockedAxios.get.mockResolvedValue({ data: { total: 5 } });
    await expect(getChatsUnreadCount()).resolves.toBe(5);
    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://hami-back.paziresh24.com/api/external/tickets/unread-count',
      expect.objectContaining({ withCredentials: true }),
    );
  });

  it('treats a missing or broken total as zero', async () => {
    mockedAxios.get.mockResolvedValue({ data: {} });
    await expect(getChatsUnreadCount()).resolves.toBe(0);
    mockedAxios.get.mockResolvedValue({ data: { total: -2 } });
    await expect(getChatsUnreadCount()).resolves.toBe(0);
  });
});
