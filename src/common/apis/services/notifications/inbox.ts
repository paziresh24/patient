import axios from 'axios';
import { getCookie } from 'cookies-next';
import getConfig from 'next/config';

export type InboxItem = {
  id: string;
  title: string;
  body: string;
  url: string | null;
  created_at: string;
  read: boolean;
};

export type InboxResponse = {
  items: InboxItem[];
  unread_count: number;
  next_cursor: string | null;
};

export const inboxQueryKey = ['inbox'] as const;

const DEFAULT_NOTIFICATIONS_API_URL = 'https://notifications.paziresh24.com';

export function notificationsApiBase(): string {
  try {
    const { publicRuntimeConfig } = getConfig();
    return String(publicRuntimeConfig?.NOTIFICATIONS_API_URL || DEFAULT_NOTIFICATIONS_API_URL).replace(/\/$/, '');
  } catch {
    return DEFAULT_NOTIFICATIONS_API_URL;
  }
}

export function notificationsApiConfigured(): boolean {
  return notificationsApiBase() !== '';
}

function authToken(): string | undefined {
  const gozargah = getCookie('gozargah_token');
  if (typeof gozargah === 'string' && gozargah) return gozargah;
  const legacy = getCookie('token');
  if (typeof legacy === 'string' && legacy) return legacy;
  return undefined;
}

function sessionRequest() {
  const headers: Record<string, string> = {};
  const token = authToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (typeof window !== 'undefined') {
    const preview = window.localStorage.getItem('fragment::previewToken');
    if (preview) headers.Authorization = `Bearer ${preview}`;
  }
  return { withCredentials: true as const, headers };
}

export async function getInbox(): Promise<InboxResponse> {
  const { data } = await axios.get<InboxResponse>(`${notificationsApiBase()}/me/messages`, sessionRequest());
  return data;
}

export async function markInboxRead(id: string): Promise<void> {
  await axios.post(`${notificationsApiBase()}/me/messages/${id}/read`, undefined, sessionRequest());
}

/** Counts a click on the notification (analytics only; never blocks the user). */
export async function recordInboxClick(id: string): Promise<void> {
  try {
    await axios.post(`${notificationsApiBase()}/me/messages/${id}/click`, undefined, sessionRequest());
  } catch {
    // Missing on older service builds, or offline: the click just isn't counted.
  }
}

export async function markAllInboxRead(): Promise<void> {
  try {
    await axios.post(`${notificationsApiBase()}/me/messages/read-all`, undefined, sessionRequest());
  } catch (error) {
    // Older service builds have no read-all: mark the loaded page one by one.
    if (!axios.isAxiosError(error) || error.response?.status !== 404) throw error;
    const inbox = await getInbox();
    await Promise.allSettled(inbox.items.filter(item => !item.read).map(item => markInboxRead(item.id)));
  }
}

// Plasmic components still call the old Hamdast notifications API through
// Fragment.apiRequest / ApiRequest; these helpers reroute them to the inbox.
const LEGACY_NOTIFICATIONS_URL = /^https?:\/\/apigw\.paziresh24\.com\/v1\/hamdast\/notifications\/?(\?.*)?$/;
const LEGACY_MARK_READ_URL = /^https?:\/\/apigw\.paziresh24\.com\/v1\/hamdast\/notifications\/mark-as-read(?:\/([^/?#]+))?\/?(\?.*)?$/;

export function isLegacyInboxUrl(url: string): boolean {
  return LEGACY_NOTIFICATIONS_URL.test(url);
}

/** `null` = not a legacy mark-read URL, `'all'` = mark every item, otherwise the item id. */
export function legacyMarkReadId(url: string): string | null {
  const match = url.match(LEGACY_MARK_READ_URL);
  if (!match) return null;
  return match[1] ? decodeURIComponent(match[1]) : 'all';
}

export function toLegacyInboxBody(inbox: InboxResponse) {
  return {
    items: inbox.items.map(item => ({
      id: item.id,
      title: item.title,
      description: item.body,
      link: item.url,
      created: item.created_at,
      read: item.read,
    })),
    unread_count: inbox.unread_count,
  };
}

/** شناسهٔ این گوشی روی سرویس اعلان، تا خروج از حساب همین گوشی را از حساب جدا کند. */
const LINKED_PHONE_KEY = 'p24-native-push-device';

const rememberLinkedPhone = (id: unknown) => {
  if (typeof id !== 'string' || !id) return;
  try {
    window.localStorage.setItem(LINKED_PHONE_KEY, id);
  } catch {
    // storage blocked: logout cannot unlink this phone; the next login moves it anyway
  }
};

/** Whether this phone's link is known to the page (older links, made before this was kept, are not). */
export function linkedPhoneId(): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(LINKED_PHONE_KEY);
  } catch {
    return null;
  }
}

/**
 * Logout on this phone: unlink it from the account, so the next person on a shared phone (clinic, secretary)
 * never gets this user's notifications. Call before the session cookie is removed: the request is built at once.
 */
export function unlinkThisPhone(): Promise<void> {
  const id = linkedPhoneId();
  try {
    window.localStorage.removeItem(LINKED_PHONE_KEY);
  } catch {
    // nothing to clear
  }
  if (!id) return Promise.resolve();
  return axios
    .delete(`${notificationsApiBase()}/me/devices/${encodeURIComponent(id)}`, sessionRequest())
    .then(() => undefined)
    .catch(() => undefined);
}

/** Links this phone's native (FCM) push token to the logged-in user; idempotent upsert. */
export async function registerAndroidDevice(token: string): Promise<void> {
  const { data } = await axios.put<{ device_id?: string } | ''>(
    `${notificationsApiBase()}/me/devices`,
    { client: 'android', push_subscription: { token, spec_version: 1 } },
    sessionRequest(),
  );
  rememberLinkedPhone(data && typeof data === 'object' ? data.device_id : undefined);
}

/**
 * Claims the token the app left under `code` when it couldn't reach the open page directly
 * (app process restarted); links the phone to the logged-in user. Rejects with 404 until the
 * app has dropped it.
 */
export async function claimAndroidDeviceHandoff(code: string): Promise<{ granted: boolean }> {
  const { data } = await axios.post<{ granted: boolean; device_id?: string }>(
    `${notificationsApiBase()}/me/device-handoffs/${code}/claim`,
    undefined,
    sessionRequest(),
  );
  rememberLinkedPhone(data?.device_id);
  return { granted: data.granted };
}

/** The user's notification settings (profile «اعلان‌ها»); they gate phone pushes only, never the inbox. */
export type NotificationPreferences = {
  push_paused: boolean;
  /** True when the account has an active Android phone registered (the local "enabled" flag can be stale). */
  android_device?: boolean;
  /** "HH:MM", Tehran time; start after end spans midnight. */
  quiet_hours: { start: string; end: string } | null;
  channels: Array<{ id: string; name: string; description: string; muted: boolean }>;
  /** Senders by producer key (Hamdast app key). */
  origins: Array<{ key: string; muted: boolean }>;
};

export type NotificationPreferencesPatch = {
  push_paused?: boolean;
  quiet_hours?: { start: string; end: string } | null;
  channel?: { id: string; muted: boolean };
  origin?: { key: string; muted: boolean };
};

export const notificationPreferencesQueryKey = ['notification-preferences'] as const;

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const { data } = await axios.get<NotificationPreferences>(`${notificationsApiBase()}/me/preferences`, sessionRequest());
  return data;
}

export async function updateNotificationPreferences(patch: NotificationPreferencesPatch): Promise<NotificationPreferences> {
  const { data } = await axios.patch<NotificationPreferences>(`${notificationsApiBase()}/me/preferences`, patch, sessionRequest());
  return data;
}

export type SurfaceActivity = {
  /** آخرین بازدید پیش از جلسه‌ی فعلی، از هر دستگاهی؛ null یعنی بازدید قبلی‌ای ثبت نشده. */
  previous_seen_at: string | null;
  /** از کی بازدیدها ثبت می‌شود — غیبتِ قدیمی‌تر از این را نمی‌دانیم. */
  tracking_since: string;
};

/** ثبت بازدید یک صفحه (مثل هوم پزشک) سمت سرور و گرفتن زمان بازدید قبلی. */
export async function recordSurfaceActivity(surface: string): Promise<SurfaceActivity> {
  const { data } = await axios.post<SurfaceActivity>(`${notificationsApiBase()}/me/activity`, { surface }, sessionRequest());
  return data;
}

export type AppInstallReport = {
  platform: 'android';
  version_code?: number;
  version_name?: string;
  os_notifications?: boolean;
};

/** ثبت اینکه کاربر اپ را دارد (نسخه و وضعیت اعلان اندروید)، حتی پیش از وصل شدن اعلان. */
export async function reportAppInstall(report: AppInstallReport): Promise<void> {
  await axios.put(`${notificationsApiBase()}/me/app-install`, report, sessionRequest());
}

/** The user's own home-screen widget in the Android app (kind "main" unless given); unchanged specs cost no push. */
export async function setHomeWidget(spec: unknown, kind?: string): Promise<void> {
  await axios.put(`${notificationsApiBase()}/me/widget${kind ? `?kind=${encodeURIComponent(kind)}` : ''}`, { spec }, sessionRequest());
}
