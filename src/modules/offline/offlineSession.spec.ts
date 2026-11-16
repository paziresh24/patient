import { clearLastUser, isUnreachableError, offlineSessionUser, readLastUser, saveLastUser } from './offlineSession';

const NEW_APP_ATTR = 'data-floating-bottom-nav';

describe('offline session (new app)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.setAttribute(NEW_APP_ATTR, '');
  });
  afterEach(() => document.documentElement.removeAttribute(NEW_APP_ATTR));

  it('keeps only non-sensitive fields of the last user', () => {
    saveLastUser({ id: '7', name: 'علی', national_code: '123', cell: '0912', username: '0912', email: 'a@b', provider: { job_title: 'doctor', slug: 'dr-x', centers: [1] } } as any);
    const user = readLastUser() as any;
    expect(user).toMatchObject({ id: '7', name: 'علی', provider: { job_title: 'doctor', slug: 'dr-x' } });
    expect(user.national_code).toBeUndefined();
    expect(user.cell).toBeUndefined();
    expect(user.username).toBeUndefined();
    expect(user.email).toBeUndefined();
    expect(user.provider.centers).toBeUndefined();
  });

  it('stays signed in only when the server could not be reached', () => {
    saveLastUser({ id: '7' } as any);
    expect(offlineSessionUser({ isAxiosError: true, code: 'ERR_NETWORK' })?.id).toBe('7');
    expect(offlineSessionUser({ isAxiosError: true, response: { status: 401 } })).toBeNull();
    expect(offlineSessionUser(new Error('User is not authenticated'))).toBeNull();
  });

  it('never applies outside the new app or without a saved user', () => {
    saveLastUser({ id: '7' } as any);
    document.documentElement.removeAttribute(NEW_APP_ATTR);
    expect(offlineSessionUser({ isAxiosError: true, code: 'ERR_NETWORK' })).toBeNull();
    document.documentElement.setAttribute(NEW_APP_ATTR, '');
    clearLastUser();
    expect(offlineSessionUser({ isAxiosError: true, code: 'ERR_NETWORK' })).toBeNull();
  });

  it('treats a reply with a status as reachable', () => {
    expect(isUnreachableError({ response: { status: 500 } })).toBe(false);
  });
});
