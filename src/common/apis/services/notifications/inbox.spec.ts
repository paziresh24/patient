import axios from 'axios';
import {
  getInbox,
  isLegacyInboxUrl,
  legacyMarkReadId,
  markAllInboxRead,
  markInboxRead,
  recordInboxClick,
  registerAndroidDevice,
  claimAndroidDeviceHandoff,
  linkedPhoneId,
  unlinkThisPhone,
  notificationsApiBase,
  toLegacyInboxBody,
  type InboxResponse,
} from './inbox';

jest.mock('axios');
jest.mock('next/config', () => () => ({ publicRuntimeConfig: { NOTIFICATIONS_API_URL: 'https://notifications.test/' } }));
jest.mock('cookies-next', () => ({
  getCookie: (name: string) => (name === 'gozargah_token' ? 'gz-token' : undefined),
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const inbox: InboxResponse = {
  items: [
    { id: 'a', title: 'نوبت جدید', body: 'متن', url: '/dashboard', created_at: '2026-09-24T10:00:00Z', read: false },
    { id: 'b', title: 'پیام', body: '', url: null, created_at: '2026-09-23T10:00:00Z', read: true },
    { id: 'c', title: 'یادآوری', body: 'x', url: '#feed', created_at: '2026-09-22T10:00:00Z', read: false },
  ],
  unread_count: 2,
  next_cursor: null,
};

beforeEach(() => {
  jest.resetAllMocks();
  window.localStorage.clear();
});

describe('this phone, for logout', () => {
  const ID = '11111111-1111-1111-1111-111111111111';

  it('keeps the phone id the service returns when linking, and unlinks exactly that phone on logout', async () => {
    mockedAxios.put.mockResolvedValue({ status: 200, data: { device_id: ID } });
    await registerAndroidDevice('tok');
    expect(linkedPhoneId()).toBe(ID);
    mockedAxios.delete.mockResolvedValue({ status: 204 });
    await unlinkThisPhone();
    expect(mockedAxios.delete).toHaveBeenCalledWith(`https://notifications.test/me/devices/${ID}`, {
      withCredentials: true,
      headers: { Authorization: 'Bearer gz-token' },
    });
    expect(linkedPhoneId()).toBeNull();
  });

  it('a hand-off claim keeps the id too', async () => {
    mockedAxios.post.mockResolvedValue({ data: { granted: true, device_id: ID } });
    await expect(claimAndroidDeviceHandoff('a'.repeat(32))).resolves.toEqual({ granted: true });
    expect(linkedPhoneId()).toBe(ID);
  });

  it('an older service (204, no id) or no linked phone: logout sends nothing and never throws', async () => {
    mockedAxios.put.mockResolvedValue({ status: 204 });
    await registerAndroidDevice('tok');
    expect(linkedPhoneId()).toBeNull();
    await unlinkThisPhone();
    expect(mockedAxios.delete).not.toHaveBeenCalled();
  });

  it('a failed unlink does not break logout', async () => {
    window.localStorage.setItem('p24-native-push-device', ID);
    mockedAxios.delete.mockRejectedValue(new Error('offline'));
    await expect(unlinkThisPhone()).resolves.toBeUndefined();
  });
});

describe('notifications inbox api', () => {
  it('registers an Android device with the service PUT contract and user credentials', async () => {
    mockedAxios.put.mockResolvedValue({ status: 204 });
    await registerAndroidDevice('test-fcm-token');
    expect(mockedAxios.put).toHaveBeenCalledWith(
      'https://notifications.test/me/devices',
      { client: 'android', push_subscription: { token: 'test-fcm-token', spec_version: 1 } },
      { withCredentials: true, headers: { Authorization: 'Bearer gz-token' } },
    );
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
  it('uses the configured base url without a trailing slash', () => {
    expect(notificationsApiBase()).toBe('https://notifications.test');
  });

  it('reads the inbox with credentials and the gozargah bearer token', async () => {
    mockedAxios.get.mockResolvedValue({ data: inbox });

    await expect(getInbox()).resolves.toEqual(inbox);
    expect(mockedAxios.get).toHaveBeenCalledWith('https://notifications.test/me/messages', {
      withCredentials: true,
      headers: { Authorization: 'Bearer gz-token' },
    });
  });

  it('prefers the Plasmic preview token when present', async () => {
    window.localStorage.setItem('fragment::previewToken', 'preview');
    mockedAxios.get.mockResolvedValue({ data: inbox });

    await getInbox();
    expect(mockedAxios.get.mock.calls[0][1]).toMatchObject({ headers: { Authorization: 'Bearer preview' } });
  });

  it('marks a single message as read', async () => {
    mockedAxios.post.mockResolvedValue({ data: {} });

    await markInboxRead('a');
    expect(mockedAxios.post).toHaveBeenCalledWith('https://notifications.test/me/messages/a/read', undefined, expect.anything());
  });

  it('records a click on a message', async () => {
    mockedAxios.post.mockResolvedValue({ data: {} });

    await recordInboxClick('a');
    expect(mockedAxios.post).toHaveBeenCalledWith('https://notifications.test/me/messages/a/click', undefined, expect.anything());
  });

  it('never fails the caller when a click cannot be recorded', async () => {
    mockedAxios.post.mockRejectedValue({ response: { status: 404 } });

    await expect(recordInboxClick('a')).resolves.toBeUndefined();
  });

  it('marks everything read with the bulk endpoint', async () => {
    mockedAxios.post.mockResolvedValue({ data: { updated: 2 } });

    await markAllInboxRead();
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    expect(mockedAxios.post.mock.calls[0][0]).toBe('https://notifications.test/me/messages/read-all');
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('falls back to marking unread items one by one on an older service', async () => {
    mockedAxios.isAxiosError.mockReturnValue(true);
    mockedAxios.post.mockRejectedValueOnce({ response: { status: 404 } }).mockResolvedValue({ data: {} });
    mockedAxios.get.mockResolvedValue({ data: inbox });

    await markAllInboxRead();
    const urls = mockedAxios.post.mock.calls.map(call => call[0]);
    expect(urls).toEqual([
      'https://notifications.test/me/messages/read-all',
      'https://notifications.test/me/messages/a/read',
      'https://notifications.test/me/messages/c/read',
    ]);
  });

  it('surfaces other read-all failures', async () => {
    mockedAxios.isAxiosError.mockReturnValue(true);
    mockedAxios.post.mockRejectedValue({ response: { status: 401 } });

    await expect(markAllInboxRead()).rejects.toEqual({ response: { status: 401 } });
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });
});

describe('legacy hamdast notification urls', () => {
  const base = 'https://apigw.paziresh24.com/v1/hamdast/notifications';

  it('recognises the legacy list url', () => {
    expect(isLegacyInboxUrl(base)).toBe(true);
    expect(isLegacyInboxUrl(`${base}/`)).toBe(true);
    expect(isLegacyInboxUrl(`${base}?page=1`)).toBe(true);
    expect(isLegacyInboxUrl(`${base}/mark-as-read`)).toBe(false);
    expect(isLegacyInboxUrl('https://apigw.paziresh24.com/v1/other')).toBe(false);
  });

  it('extracts the mark-read target', () => {
    expect(legacyMarkReadId(`${base}/mark-as-read/abc-1`)).toBe('abc-1');
    expect(legacyMarkReadId(`${base}/mark-as-read`)).toBe('all');
    expect(legacyMarkReadId(base)).toBeNull();
  });

  it('maps the inbox to the legacy response shape', () => {
    expect(toLegacyInboxBody(inbox)).toEqual({
      items: [
        { id: 'a', title: 'نوبت جدید', description: 'متن', link: '/dashboard', created: '2026-09-24T10:00:00Z', read: false },
        { id: 'b', title: 'پیام', description: '', link: null, created: '2026-09-23T10:00:00Z', read: true },
        { id: 'c', title: 'یادآوری', description: 'x', link: '#feed', created: '2026-09-22T10:00:00Z', read: false },
      ],
      unread_count: 2,
    });
  });
});
