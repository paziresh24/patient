import { SettingsDone, SettingsRadio, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Hourglass, MessageCircleReply, MessageCircleQuestion, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  apiMessage,
  getLifecycle,
  lifecycleKey,
  updateLifecycle,
  type ClosedChatMode,
  type LifecycleValues,
} from '../../apis/chatSettings';
import { LoadFailed, RowsSkeleton, RowSwitch, Stepper, toFaDigits } from './chatSettingsUi';

export const CLOSED_CHAT_MODES: { value: ClosedChatMode; title: string; hint: string; icon: typeof Lock; color: string }[] = [
  {
    value: 'DIRECT_REPLY',
    title: 'مستقیم پیام بفرستد',
    hint: 'با همان پیام، گفت‌وگو دوباره باز می‌شود.',
    icon: MessageCircleReply,
    color: 'bg-green-500',
  },
  {
    value: 'REQUEST_ONLY',
    title: 'اول از شما اجازه بگیرد',
    hint: 'درخواست می‌دهد و شما تأیید می‌کنید.',
    icon: MessageCircleQuestion,
    color: 'bg-amber-500',
  },
  { value: 'READ_ONLY', title: 'دیگر نتواند ادامه بدهد', hint: 'نه پیام جدید، نه درخواست بازگشایی.', icon: Lock, color: 'bg-red-500' },
];

const FIELDS: (keyof LifecycleValues)[] = [
  'auto_close_hours',
  'auto_close_idle_hours',
  'closed_chat_mode',
  'closed_reply_days_limit',
  'require_reopen_reason',
  'allow_reopen_after_rejection',
];

/**
 * Profile «بستن گفت‌وگو» (same rules as Nelson's online-visit booking settings): a field left empty (null) follows the
 * platform default. The lifetime is shown in days (1–10) and saved as hours (days × 24).
 */
const LIFETIME_DAYS = { min: 1, max: 10 };
const IDLE_HOURS_MAX = 240;
const REPLY_DAYS_MAX = 240;
export const ChatCloseRulesPanel = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const bundle = useQuery(lifecycleKey, getLifecycle, { retry: false, staleTime: 0 });
  const [form, setForm] = useState<LifecycleValues | null>(null);
  const defaults = bundle.data?.defaults ?? {};

  useEffect(() => {
    if (!bundle.data || form) return;
    const global = bundle.data.global ?? {};
    setForm(Object.fromEntries(FIELDS.map(field => [field, global[field] ?? null])));
  }, [bundle.data, form]);

  const save = useMutation((payload: LifecycleValues) => updateLifecycle(payload), {
    onSuccess: saved => {
      queryClient.setQueryData(lifecycleKey, saved);
      toast.success('ذخیره شد.');
      onClose();
    },
    onError: error => toast.error(apiMessage(error, 'ذخیره نشد.')),
  });

  if (bundle.isError) return <LoadFailed onRetry={() => bundle.refetch()} />;
  if (!form) return <RowsSkeleton rows={4} />;

  const value = <K extends keyof LifecycleValues>(field: K) =>
    (form[field] ?? defaults[field]) as NonNullable<LifecycleValues[K]> | undefined;
  const set = (patch: LifecycleValues) => setForm({ ...form, ...patch });
  const mode = value('closed_chat_mode');
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
  const lifetimeHours = Number(value('auto_close_hours') ?? 72);
  const lifetimeDays = clamp(Math.round(lifetimeHours / 24), LIFETIME_DAYS.min, LIFETIME_DAYS.max);

  return (
    <div className="flex flex-col gap-3">
      <SettingsDone label="ذخیره" loading={save.isLoading} onClick={() => save.mutate(form)} />

      <SettingsSection
        title="زمان بسته شدن"
        footer="گفت‌وگو بعد از پایان «مدت گفت‌وگو» بسته می‌شود، به شرطی که چند ساعت پیامی در آن نیامده باشد."
      >
        <div className="flex min-h-[56px] items-center justify-between gap-3 px-4">
          <span className="text-[15px] leading-6 text-[#222]">مدت گفت‌وگو از شروع</span>
          <Stepper
            label="مدت گفت‌وگو (روز)"
            value={lifetimeDays}
            min={LIFETIME_DAYS.min}
            max={LIFETIME_DAYS.max}
            unit="روز"
            onChange={days => set({ auto_close_hours: days * 24 })}
          />
        </div>
        <div className="flex min-h-[56px] items-center justify-between gap-3 px-4">
          <span className="text-[15px] leading-6 text-[#222]">بدون پیام، چند ساعت؟</span>
          <Stepper
            label="ساعت بدون پیام"
            value={Number(value('auto_close_idle_hours') ?? 0)}
            min={0}
            max={IDLE_HOURS_MAX}
            unit="ساعت"
            onChange={hours => set({ auto_close_idle_hours: hours })}
          />
        </div>
      </SettingsSection>

      <SettingsSection title="بعد از بسته شدن، بیمار..." dividers={false}>
        {CLOSED_CHAT_MODES.map(item => (
          <SettingsRow
            key={item.value}
            icon={item.icon}
            iconColor={item.color}
            title={item.title}
            subtitle={item.hint}
            onClick={() => set({ closed_chat_mode: item.value })}
            end={<SettingsRadio checked={mode === item.value} />}
          />
        ))}
      </SettingsSection>

      {(mode === 'DIRECT_REPLY' || mode === 'REQUEST_ONLY') && (
        <SettingsSection title={mode === 'DIRECT_REPLY' ? 'مهلت پیام دادن' : 'مهلت درخواست'}>
          <div className="flex min-h-[56px] items-center justify-between gap-3 px-4">
            <span className="text-[15px] leading-6 text-[#222]">
              {mode === 'DIRECT_REPLY' ? 'تا چند روز بعد از بستن' : 'تا چند روز بعد از بستن بتواند درخواست بدهد'}
            </span>
            <Stepper
              label="روز"
              value={Number(value('closed_reply_days_limit') ?? 1)}
              min={1}
              max={REPLY_DAYS_MAX}
              unit="روز"
              onChange={days => set({ closed_reply_days_limit: days })}
            />
          </div>
        </SettingsSection>
      )}

      {mode === 'REQUEST_ONLY' && (
        <SettingsSection title="تنظیمات درخواست" dividers={false}>
          <SettingsRow
            icon={Hourglass}
            iconColor="bg-blue-500"
            title="از او دلیل بپرس"
            onClick={() => set({ require_reopen_reason: !value('require_reopen_reason') })}
            end={
              <RowSwitch
                checked={!!value('require_reopen_reason')}
                label="از او دلیل بپرس"
                onChange={on => set({ require_reopen_reason: on })}
              />
            }
          />
          <SettingsRow
            icon={MessageCircleQuestion}
            iconColor="bg-violet-500"
            title="بعد از رد کردن، باز هم بتواند درخواست بدهد"
            onClick={() => set({ allow_reopen_after_rejection: value('allow_reopen_after_rejection') === false })}
            end={
              <RowSwitch
                checked={value('allow_reopen_after_rejection') !== false}
                label="بعد از رد کردن، باز هم بتواند درخواست بدهد"
                onChange={on => set({ allow_reopen_after_rejection: on })}
              />
            }
          />
        </SettingsSection>
      )}
    </div>
  );
};

export default ChatCloseRulesPanel;
