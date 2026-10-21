import {
  getNotificationPreferences,
  notificationPreferencesQueryKey,
  updateNotificationPreferences,
  type NotificationPreferences,
  type NotificationPreferencesPatch,
} from '@/common/apis/services/notifications/inbox';
import Skeleton from '@/common/components/atom/skeleton';
import Switch from '@/common/components/atom/switch';
import {
  SettingsActionRow,
  SettingsRow,
  SettingsSection,
  settingsImageIcon,
} from '@/common/components/settings/settingsList';
import { useHamdastAppCatalog } from '@/modules/hamdast/apis/appList';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, BellRing, Moon, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useNativePushPrompt } from '../../hooks/useNativePushPrompt';
import { AppointmentSmsSection } from './AppointmentSms';
import { canOpenNativePushSettings, isNativePushCapable, isNativePushEnabled, nativePushSettingsUrl } from '../../utils/nativePush';

const DEFAULT_QUIET_HOURS = { start: '23:00', end: '07:00' };
const toFaDigits = (value: string) => value.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

/** Telegram-style switch in a row's end slot; the row itself toggles too. */
const RowSwitch = ({ checked, label, onChange }: { checked: boolean; label: string; onChange: (on: boolean) => void }) => (
  <span onClick={event => event.stopPropagation()}>
    <Switch checked={checked} aria-label={label} onChange={event => onChange(event.target.checked)} />
  </span>
);

/**
 * Profile «اعلان‌ها»: this phone's notifications (turn on, Android sound/category settings) and the
 * account's settings in the notifications service — pause, quiet hours, each category, each app.
 * Those settings only decide what reaches the phone; the notification list always keeps everything.
 */
export const NotificationsPanel = () => {
  const queryClient = useQueryClient();
  const preferences = useQuery(notificationPreferencesQueryKey, getNotificationPreferences, { staleTime: 0 });
  const catalog = useHamdastAppCatalog();
  const [phone, setPhone] = useState<{ capable: boolean; enabled: boolean; settings: boolean }>({
    capable: false,
    enabled: false,
    settings: false,
  });
  const { outcome, enable, dismissOutcome } = useNativePushPrompt();

  useEffect(() => {
    setPhone({ capable: isNativePushCapable(), enabled: isNativePushEnabled(), settings: canOpenNativePushSettings() });
  }, [outcome]);

  useEffect(() => {
    if (!outcome) return;
    if (outcome === 'granted') toast.success('اعلان‌ها روی این گوشی روشن شد');
    else toast.error('اعلان‌ها روی این گوشی خاموش ماند');
    dismissOutcome();
  }, [outcome, dismissOutcome]);

  const save = useMutation(updateNotificationPreferences, {
    onMutate: async (patch: NotificationPreferencesPatch) => {
      await queryClient.cancelQueries(notificationPreferencesQueryKey);
      const previous = queryClient.getQueryData<NotificationPreferences>(notificationPreferencesQueryKey);
      if (previous) queryClient.setQueryData(notificationPreferencesQueryKey, applyLocally(previous, patch));
      return { previous };
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(notificationPreferencesQueryKey, context.previous);
      toast.error('ذخیره نشد؛ دوباره تلاش کنید');
    },
    onSuccess: data => queryClient.setQueryData(notificationPreferencesQueryKey, data),
  });

  const prefs = preferences.data;
  const appsByKey = new Map((catalog.data ?? []).map(app => [app.app_key, app]));
  // Only senders we can name: Hamdast apps in the catalog (test and internal producers stay hidden).
  const apps = (prefs?.origins ?? []).filter(origin => appsByKey.get(origin.key)?.title);
  const channels = (prefs?.channels ?? []).filter(channel => channel.name);
  const quiet = prefs?.quiet_hours ?? null;

  const setQuietTime = (edge: 'start' | 'end', value: string) => {
    if (!quiet || !/^\d{2}:\d{2}$/.test(value) || value === quiet[edge]) return;
    const next = { ...quiet, [edge]: value };
    if (next.start === next.end) {
      toast.error('شروع و پایان ساعت سکوت نباید یکی باشد');
      return;
    }
    save.mutate({ quiet_hours: next });
  };

  return (
    <div className="flex flex-col gap-3">
      {phone.capable && (
        <SettingsSection
          title="این گوشی"
          footer={
            phone.enabled
              ? undefined
              : 'تا اعلان‌ها روشن نشوند، نوبت تازه و پیام بیمار را فقط با باز کردن اپ می‌بینید.'
          }
        >
          <SettingsRow
            icon={phone.enabled ? BellRing : BellOff}
            iconColor={phone.enabled ? 'bg-green-500' : 'bg-slate-400'}
            title="اعلان‌ها روی این گوشی"
            value={phone.enabled ? 'روشن' : 'خاموش'}
          />
          {!phone.enabled && <SettingsActionRow icon={Bell} title="روشن کردن اعلان‌ها" onClick={enable} />}
          {phone.settings && (
            <SettingsRow
              icon={SlidersHorizontal}
              iconColor="bg-violet-500"
              title="صدا و لرزش"
              subtitle="تنظیمات اعلان پذیرش۲۴ در اندروید"
              onClick={() => location.assign(nativePushSettingsUrl())}
            />
          )}
        </SettingsSection>
      )}

      {!prefs ? (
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
          <SettingsSection footer="در این حالت اعلانی روی گوشی نمی‌آید، ولی همه را در فهرست اعلان‌ها می‌بینید.">
            <SettingsRow
              icon={BellOff}
              iconColor="bg-red-500"
              title="توقف همهٔ اعلان‌ها"
              onClick={() => save.mutate({ push_paused: !prefs.push_paused })}
              end={
                <RowSwitch
                  checked={prefs.push_paused}
                  label="توقف همهٔ اعلان‌ها"
                  onChange={on => save.mutate({ push_paused: on })}
                />
              }
            />
          </SettingsSection>

          <SettingsSection
            title="ساعت سکوت"
            footer="در این ساعت‌ها اعلان بی‌صدا در فهرست اعلان‌ها می‌ماند و روی گوشی نمی‌آید؛ تماس‌ها مستثنا هستند."
          >
            <SettingsRow
              icon={Moon}
              iconColor="bg-indigo-500"
              title="ساعت سکوت"
              subtitle={quiet ? `هر روز از ${toFaDigits(quiet.start)} تا ${toFaDigits(quiet.end)}` : 'خاموش'}
              onClick={() => save.mutate({ quiet_hours: quiet ? null : DEFAULT_QUIET_HOURS })}
              end={
                <RowSwitch
                  checked={!!quiet}
                  label="ساعت سکوت"
                  onChange={on => save.mutate({ quiet_hours: on ? DEFAULT_QUIET_HOURS : null })}
                />
              }
            />
            {quiet &&
              (['start', 'end'] as const).map(edge => (
                <label key={edge} className="flex min-h-[46px] items-center gap-3 px-4">
                  <span className="flex-1 text-[14px] text-[#222]">{edge === 'start' ? 'از ساعت' : 'تا ساعت'}</span>
                  <input
                    type="time"
                    value={quiet[edge]}
                    onChange={event => setQuietTime(edge, event.target.value)}
                    className="bg-transparent text-[14px] text-primary outline-none"
                  />
                </label>
              ))}
          </SettingsSection>

          {channels.length > 0 && (
            <SettingsSection title="دسته‌ها" footer="دسته‌ای که خاموش است روی گوشی نمی‌آید.">
              {channels.map(channel => (
                <SettingsRow
                  key={channel.id}
                  title={channel.name}
                  subtitle={channel.description || undefined}
                  onClick={() => save.mutate({ channel: { id: channel.id, muted: !channel.muted } })}
                  end={
                    <RowSwitch
                      checked={!channel.muted}
                      label={channel.name}
                      onChange={on => save.mutate({ channel: { id: channel.id, muted: !on } })}
                    />
                  }
                />
              ))}
            </SettingsSection>
          )}

          {apps.length > 0 && (
            <SettingsSection title="ابزارک‌ها" footer="اعلان ابزارکی که خاموش است روی گوشی نمی‌آید.">
              {apps.map(origin => {
                const app = appsByKey.get(origin.key)!;
                return (
                  <SettingsRow
                    key={origin.key}
                    icon={app.icon ? settingsImageIcon(app.icon) : undefined}
                    iconColor={app.icon ? 'bg-slate-100' : undefined}
                    title={app.title}
                    onClick={() => save.mutate({ origin: { key: origin.key, muted: !origin.muted } })}
                    end={
                      <RowSwitch
                        checked={!origin.muted}
                        label={app.title ?? origin.key}
                        onChange={on => save.mutate({ origin: { key: origin.key, muted: !on } })}
                      />
                    }
                  />
                );
              })}
            </SettingsSection>
          )}
        </>
      )}

      <AppointmentSmsSection />
    </div>
  );
};

/** Same rules as the service, so a toggle shows at once; the response replaces it. */
const applyLocally = (p: NotificationPreferences, patch: NotificationPreferencesPatch): NotificationPreferences => ({
  ...p,
  push_paused: patch.push_paused ?? p.push_paused,
  quiet_hours: patch.quiet_hours !== undefined ? patch.quiet_hours : p.quiet_hours,
  channels: p.channels.map(c => (patch.channel?.id === c.id ? { ...c, muted: patch.channel.muted } : c)),
  origins: p.origins.map(o => (patch.origin?.key === o.key ? { ...o, muted: patch.origin.muted } : o)),
});

export default NotificationsPanel;
