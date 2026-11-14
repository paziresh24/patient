import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import {
  getNotificationPreferences,
  notificationPreferencesQueryKey,
  updateNotificationPreferences,
  type NotificationPreferences,
  type NotificationPreferencesPatch,
} from '@/common/apis/services/notifications/inbox';
import Skeleton from '@/common/components/atom/skeleton';
import Switch from '@/common/components/atom/switch';
import { SettingsActionRow, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useQuery } from '@tanstack/react-query';
import { Bell, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { syncNotificationPrefs } from '../../utils/settingsSyncHandlers';
import { useNativePushPrompt } from '../../hooks/useNativePushPrompt';
import { AppointmentSmsSection } from './AppointmentSms';
import { AppBannerPreview } from './ChannelPreviews';
import { canOpenNativePushSettings, isNativePushCapable, isNativePushEnabled, nativePushSettingsUrl } from '../../utils/nativePush';

/** Telegram-style switch in a row's end slot; the row itself toggles too. */
const RowSwitch = ({ checked, label, onChange }: { checked: boolean; label: string; onChange: (on: boolean) => void }) => (
  <span onClick={event => event.stopPropagation()}>
    <Switch checked={checked} aria-label={label} onChange={event => onChange(event.target.checked)} />
  </span>
);

/**
 * Profile «اعلان‌ها»: this phone's notifications (turn on, Android sound/category settings) and the
 * account's settings in the notifications service — pause, each category, each app.
 * Those settings only decide what reaches the phone; the notification list always keeps everything.
 */
export const NotificationsPanel = () => {
  // Phone notifications are the Android app's; the site has no web push for doctors, so only the SMS settings show there.
  const isApp = useIsNewAppShell();
  const preferences = useQuery(notificationPreferencesQueryKey, getNotificationPreferences, { staleTime: 0 });
  const [phone, setPhone] = useState<{ capable: boolean; enabled: boolean; settings: boolean }>({
    capable: false,
    enabled: false,
    settings: false,
  });
  // A refused permission is never linked to the account; the switch simply stays off and says why.
  const { outcome, enable, dismissOutcome, staleCleared } = useNativePushPrompt({ linkOnDenied: false });
  const [denied, setDenied] = useState(false);
  // The switch shows «on» the moment it is tapped, while Android's permission dialog is still open.
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    setPhone({ capable: isNativePushCapable(), enabled: isNativePushEnabled(), settings: canOpenNativePushSettings() });
  }, [outcome, staleCleared]);

  // The answer to the permission dialog shows on the switch itself, not as a toast.
  useEffect(() => {
    if (!outcome) return;
    setAsking(false);
    setDenied(outcome === 'denied');
    // Turned on while paused: granting the permission also lifts the pause.
    if (outcome === 'granted' && preferences.data?.push_paused) save.mutate({ push_paused: false });
    dismissOutcome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome]);

  const save = { mutate: syncNotificationPrefs };

  const prefs = preferences.data;
  // Inside the app the switch is real only once Android allowed notifications; in a browser it is the account's pause.
  const needsPermission = phone.capable && !phone.enabled;
  const receiving = !!prefs && !prefs.push_paused && (!needsPermission || asking);
  const toggleReceiving = (on: boolean) => {
    if (!prefs) return;
    if (!on) return save.mutate({ push_paused: true });
    if (needsPermission) {
      setDenied(false);
      setAsking(true);
      return enable();
    }
    save.mutate({ push_paused: false });
  };

  return (
    <div className="flex flex-col gap-3">
      {!isApp ? null : !prefs ? (
        <SettingsSection>
          {[0, 1, 2].map(i => (
            <div key={i} className="flex min-h-[54px] items-center gap-4 px-4">
              <Skeleton w="26px" h="26px" rounded="full" />
              <Skeleton w="45%" h="0.875rem" rounded="md" />
            </div>
          ))}
        </SettingsSection>
      ) : (
        <>
          <SettingsSection
            heading="اعلان‌های اپ"
            dividers={false}
            // Only the actionable case keeps a note under the section.
            footer={
              needsPermission && denied
                ? 'اندروید اجازهٔ اعلان را نداد. از «باز کردن تنظیمات اندروید» اجازه را بدهید، بعد دوباره این کلید را روشن کنید.'
                : undefined
            }
          >
            <AppBannerPreview />
            <SettingsRow
              icon={Bell}
              iconColor="bg-red-500"
              title="دریافت اعلان‌ها"
              subtitle={
                receiving
                  ? 'از نوبت و پیام تازه باخبر شوید'
                  : needsPermission && !prefs.push_paused
                  ? 'برای روشن شدن، اجازهٔ اعلان لازم است'
                  : 'خاموش است؛ اعلانی روی گوشی نمی‌آید'
              }
              onClick={() => toggleReceiving(!receiving)}
              end={<RowSwitch checked={receiving} label="دریافت اعلان‌ها" onChange={toggleReceiving} />}
            />
            {needsPermission && denied && phone.settings && (
              <SettingsActionRow
                icon={SlidersHorizontal}
                title="باز کردن تنظیمات اندروید"
                onClick={() => location.assign(nativePushSettingsUrl())}
              />
            )}
            {phone.capable && phone.enabled && phone.settings && (
              <SettingsRow
                icon={SlidersHorizontal}
                iconColor="bg-violet-500"
                title="صدا و لرزش"
                subtitle="باز کردن تنظیمات اعلان در اندروید"
                onClick={() => location.assign(nativePushSettingsUrl())}
              />
            )}
          </SettingsSection>
        </>
      )}

      <AppointmentSmsSection />
    </div>
  );
};

export default NotificationsPanel;
