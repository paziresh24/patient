import NotificationBell from '@/common/components/layouts/notificationBell';

/** Replaces the Plasmic launcher bell; keeps the old import path stable. */
export default function LauncherBlockNotifications() {
  return <NotificationBell />;
}
