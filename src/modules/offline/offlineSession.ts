import { isNewApp } from '@/common/utils/newAppShell';
import type { UserInfo } from '@/modules/login/store/userInfo';

const KEY = 'p24-offline-last-user';

/** Only what the app needs to look signed in; never national code, mobile (username is the mobile), email or birth date. */
const KEPT_FIELDS = ['id', 'name', 'family', 'gender', 'image', 'is_doctor', 'vip', 'city_id', 'province_id'] as const;

/** Called after every successful auth/me: the last known user, so the new app can open signed in without internet. */
export const saveLastUser = (info: UserInfo | undefined) => {
  if (typeof window === 'undefined' || !info?.id || !isNewApp()) return;
  try {
    const kept: Record<string, unknown> = {};
    KEPT_FIELDS.forEach(field => {
      if (info[field] != null) kept[field] = info[field];
    });
    if (info.provider) kept.provider = { job_title: info.provider.job_title ?? null, slug: info.provider.slug };
    localStorage.setItem(KEY, JSON.stringify({ user: kept, at: Date.now() }));
  } catch {
    // storage blocked: nothing kept
  }
};

export const readLastUser = (): UserInfo | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KEY);
    const user = raw ? (JSON.parse(raw).user as UserInfo) : null;
    return user?.id ? user : null;
  } catch {
    return null;
  }
};

export const clearLastUser = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
};

/**
 * auth/me failed because the server could not be reached (no response at all), not because the session is gone.
 * A 401/403 or a reply without a user is a real sign-out and is never treated as offline.
 */
export const isUnreachableError = (error: any) => {
  if (typeof window === 'undefined') return false;
  if (error?.response) return false;
  if (error?.isAxiosError || error?.code === 'ERR_NETWORK' || error?.code === 'ECONNABORTED' || error?.message === 'Network Error') return true;
  return navigator.onLine === false;
};

/**
 * In the new app, an unreachable server keeps the last signed-in user instead of signing out (pages, chats and saved
 * data stay usable offline). Returns that user, or null when the normal sign-out should happen.
 */
export const offlineSessionUser = (error: unknown): UserInfo | null => {
  if (!isNewApp() || !isUnreachableError(error)) return null;
  return readLastUser();
};
