import { getChatsUnreadCount } from '@/common/apis/services/hami/chatsUnreadCount';
import { getBooks } from '@/common/apis/services/booking/getBooks';
import { setHomeWidget } from '@/common/apis/services/notifications/inbox';
import { isDoctorUser } from '@/common/utils/doctorIdentity';
import { isNewApp } from '@/common/utils/newAppShell';
import type { UserInfo } from '@/modules/login/store/userInfo';
import { useEffect } from 'react';
import { getAllBooks } from '../apis/upcomingAppointments';
import { resolveAppointmentCenters } from '../utils/centers';
import {
  buildChatsWidget,
  buildDoctorDay,
  buildPatientChain,
  widgetHash,
  type WidgetSpec,
} from '../utils/homeWidget';

const KEY = 'p24-widget-sync';
const EVERY_MS = 10 * 60 * 1000;

type Sent = { user: string; doctor: boolean; at: number; hashes: Record<string, string> };

const readSent = (): Sent | null => {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};
const writeSent = (sent: Sent) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(sent));
  } catch {
    // private mode: the server skips unchanged specs anyway
  }
};

/** Today in Tehran (YYYY-MM-DD): the doctor's day, not UTC's. */
export const tehranToday = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** Unix ms of the coming midnight in Tehran (Iran has no DST: UTC+03:30). */
export const tehranMidnight = (now = Date.now()) => {
  const offset = 3.5 * 3600 * 1000;
  const day = 24 * 3600 * 1000;
  return Math.floor((now + offset) / day) * day + day - offset;
};

/** The widgets this user should see now: doctor → today + chats; everyone else → the next appointment. */
export const buildHomeWidgets = async (user: UserInfo): Promise<Record<string, WidgetSpec>> => {
  if (isDoctorUser(user)) {
    const centers = resolveAppointmentCenters(user);
    const [books, unread] = await Promise.all([
      getAllBooks({ centers, date: tehranToday() }).catch(() => null),
      getChatsUnreadCount().catch(() => 0),
    ]);
    return {
      main: buildDoctorDay({
        todayCount: books ? books.today_count : null,
        items: books?.items ?? [],
        unreadChats: unread,
        dayEnds: tehranMidnight(),
      }),
      chats: buildChatsWidget(unread),
    };
  }
  const { data } = await getBooks({ return_type: 'book', page: 1 });
  return { main: buildPatientChain(data?.data) };
};

/**
 * Inside the Android app, keep the user's home-screen widget current from what the site already knows
 * (next appointment, today's appointments, unread chats): at app start, when the app comes back to the
 * front, at most every 10 minutes. Only changed widgets are sent; a failure is ignored (the widget keeps
 * its last content) and retried next time.
 */
export const useHomeWidgetSync = (isLogin: boolean, user?: UserInfo) => {
  const userId = user?.id ? String(user.id) : '';
  const doctor = !!user && isDoctorUser(user);
  useEffect(() => {
    if (!isLogin || !userId || !user || typeof window === 'undefined' || !isNewApp()) return;
    let running = false;
    const sync = async () => {
      const sent = readSent();
      const mine = sent?.user === userId ? sent : null;
      // a new user or a changed role (centers synced) is sent at once; otherwise every 10 minutes at most
      const same = mine !== null && mine.doctor === doctor;
      if (running || (same && Date.now() - mine.at < EVERY_MS)) return;
      running = true;
      try {
        const widgets = await buildHomeWidgets(user);
        const hashes = { ...(same ? mine.hashes : {}) };
        for (const [kind, spec] of Object.entries(widgets)) {
          const hash = widgetHash(spec);
          if (hashes[kind] === hash) continue;
          await setHomeWidget(spec, kind === 'main' ? undefined : kind);
          hashes[kind] = hash;
        }
        writeSent({ user: userId, doctor, at: Date.now(), hashes });
      } catch {
        // offline or a service down: try again next time
      } finally {
        running = false;
      }
    };
    void sync();
    const onVisible = () => document.visibilityState === 'visible' && void sync();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
    // the user object changes on every profile refresh; the id and role are what matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLogin, userId, doctor]);
};
