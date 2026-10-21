import { SettingsDone, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquarePlus, TimerOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { apiMessage, autoReplyKey, getAutoReply, updateAutoReply } from '../../apis/chatSettings';
import { LoadFailed, Note, RowsSkeleton, RowSwitch, SettingsTextArea } from './chatSettingsUi';

const MINUTES = [
  { value: 10, label: '۱۰ دقیقه' },
  { value: 30, label: '۳۰ دقیقه' },
  { value: 60, label: '۱ ساعت' },
  { value: 120, label: '۲ ساعت' },
  { value: 300, label: '۵ ساعت' },
  { value: 1440, label: '۲۴ ساعت' },
];

/** Profile «پاسخ خودکار» (chat): a fixed first message, and a message when the doctor doesn't answer in time. */
export const AutoReplyPanel = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const settings = useQuery(autoReplyKey, getAutoReply, { retry: false, staleTime: 0 });
  const [loaded, setLoaded] = useState(false);
  const [startOn, setStartOn] = useState(false);
  const [startText, setStartText] = useState('');
  const [lateOn, setLateOn] = useState(false);
  const [lateMinutes, setLateMinutes] = useState(60);
  const [lateText, setLateText] = useState('');

  useEffect(() => {
    const data = settings.data;
    if (!data || loaded) return;
    setStartOn(!!data.conversation_start_enabled);
    setStartText(data.conversation_start_message ?? '');
    setLateOn(!!data.no_response_enabled);
    setLateMinutes(data.no_response_minutes ?? 60);
    setLateText(data.no_response_message ?? '');
    setLoaded(true);
  }, [settings.data, loaded]);

  const smartIntake = !!settings.data?.smart_intake_enabled;
  const startActive = startOn && !smartIntake;
  const problem = startActive && !startText.trim() ? 'متن پیام شروع گفت‌وگو را بنویسید.' : lateOn && !lateText.trim() ? 'متن پیام عدم پاسخگویی را بنویسید.' : null;

  const save = useMutation(
    () =>
      updateAutoReply({
        conversation_start_enabled: startActive,
        conversation_start_message: startActive ? startText.trim() : null,
        no_response_enabled: lateOn,
        no_response_minutes: lateOn ? lateMinutes : null,
        no_response_message: lateOn ? lateText.trim() : null,
      }),
    {
      onSuccess: saved => {
        queryClient.setQueryData(autoReplyKey, (old: any) => ({ ...old, ...saved }));
        toast.success('ذخیره شد.');
        onClose();
      },
      onError: error => toast.error(apiMessage(error, 'ذخیره نشد.')),
    },
  );

  if (settings.isError) return <LoadFailed onRetry={() => settings.refetch()} />;
  if (!loaded) return <RowsSkeleton rows={3} />;

  return (
    <div className="flex flex-col gap-3">
      <SettingsDone label="ذخیره" disabled={!!problem} loading={save.isLoading} onClick={() => (problem ? toast.error(problem) : save.mutate())} />

      <SettingsSection
        footer={
          smartIntake
            ? 'دستیار هوشمند فعال است؛ پیام ثابت شروع گفت‌وگو تا خاموش شدن آن غیرفعال می‌ماند.'
            : 'بعد از ساخته شدن گفت‌وگو، این متن برای بیمار فرستاده می‌شود. خودتان را معرفی کنید و پرسش‌های ضروری را بپرسید.'
        }
      >
        <SettingsRow
          icon={MessageSquarePlus}
          iconColor="bg-blue-500"
          title="پاسخ در شروع گفت‌وگو"
          onClick={() => !smartIntake && setStartOn(!startOn)}
          end={<RowSwitch checked={startActive} disabled={smartIntake} label="پاسخ در شروع گفت‌وگو" onChange={setStartOn} />}
        />
        {startActive && <SettingsTextArea value={startText} onChange={event => setStartText(event.target.value)} placeholder="متن پاسخ در شروع گفت‌وگو" />}
      </SettingsSection>

      <SettingsSection footer="اگر بیمار پیام بفرستد و بعد از این مدت جوابی نگیرد، این متن فرستاده می‌شود. ممکن است یکی دو دقیقه دیرتر برسد.">
        <SettingsRow
          icon={TimerOff}
          iconColor="bg-amber-500"
          title="پاسخ در صورت عدم پاسخگویی"
          onClick={() => setLateOn(!lateOn)}
          end={<RowSwitch checked={lateOn} label="پاسخ در صورت عدم پاسخگویی" onChange={setLateOn} />}
        />
        {lateOn && (
          <>
            <div className="flex min-h-[48px] items-center justify-between gap-3 px-4">
              <span className="text-[15px] text-[#222]">ارسال پیام بعد از</span>
              <select
                aria-label="بازهٔ زمانی"
                value={lateMinutes}
                onChange={event => setLateMinutes(Number(event.target.value))}
                className="rounded-lg bg-[#F2F2F2] px-3 py-1.5 text-[14px] text-[#222] outline-none"
              >
                {MINUTES.map(item => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <SettingsTextArea value={lateText} onChange={event => setLateText(event.target.value)} placeholder="دلیل دیر پاسخ دادن یا راه ارتباطی دیگر را بنویسید" />
          </>
        )}
      </SettingsSection>
      <Note>این پیام‌ها با نام شما برای بیمار فرستاده می‌شوند.</Note>
    </div>
  );
};

export default AutoReplyPanel;
