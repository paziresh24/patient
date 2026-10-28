import { SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useQuery } from '@tanstack/react-query';
import { Bot, MessageCircleReply, MessageSquareQuote, PhoneCall, PhoneIncoming, ShieldCheck, Sparkles, Timer } from 'lucide-react';
import { autoReplyKey, getAutoReply, getVoiceCall, isForbidden, voiceCallKey } from '../../apis/chatSettings';
import { syncCopilot, syncVoiceCall } from '../../utils/settingsSyncHandlers';
import { RowsSkeleton, RowSwitch } from './chatSettingsUi';
import { useSecureCall } from './SecureCall';

type Props = { onClose: () => void; onOpen?: (screen: 'autoReply' | 'chatClose' | 'smartAssistant' | 'quickReplies') => void };

/** Profile «گفت‌وگو با مراجعین»: how the Paziresh24 chat behaves for this doctor. */
export const ChatSettingsPanel = ({ onOpen }: Props) => {
  const secureCall = useSecureCall(true);
  const auto = useQuery(autoReplyKey, getAutoReply, { retry: false, staleTime: 0 });
  const voice = useQuery(voiceCallKey, getVoiceCall, { retry: false, staleTime: 0 });

  if (auto.isLoading) return <RowsSkeleton rows={4} />;
  if (isForbidden(auto.error)) {
    return (
      <div className="flex flex-col gap-3">
        <SettingsSection footer="تنظیمات گفت‌وگو برای این حساب فعال نیست.">
          <SettingsRow icon={MessageCircleReply} title="گفت‌وگو" value="غیرفعال" />
        </SettingsSection>
      </div>
    );
  }

  const copilot = auto.data?.clinical_copilot_enabled !== false;
  return (
    <div className="flex flex-col gap-3">
      {secureCall.failed && (
        <SettingsSection title="تماس صوتی" footer="اطلاعات تماس امن از سرور نیامد. اگر چند بار تکرار شد، بعداً دوباره امتحان کنید.">
          <SettingsRow
            icon={ShieldCheck}
            iconColor="bg-slate-400"
            title="تماس امن"
            subtitle="بارگذاری نشد؛ برای تلاش دوباره بزنید"
            onClick={secureCall.retry}
          />
        </SettingsSection>
      )}
      {secureCall.available && (
        <SettingsSection
          title="تماس صوتی"
          footer="با روشن بودن، بیمار می‌تواند از طریق خط امن پذیرش۲۴ با شما تماس بگیرد و شمارهٔ شخصی شما دیده نمی‌شود. تماس‌ها برای پیگیری کیفیت ضبط می‌شوند."
        >
          <SettingsRow
            icon={PhoneCall}
            iconColor="bg-green-500"
            title="تماس امن"
            subtitle={secureCall.active ? 'روشن است' : 'خاموش است'}
            onClick={() => secureCall.setActive(!secureCall.active)}
            end={<RowSwitch checked={secureCall.active} label="تماس امن" onChange={secureCall.setActive} />}
          />
          {secureCall.active && voice.data !== undefined && voice.data !== null && (
            <SettingsRow
              icon={PhoneIncoming}
              iconColor="bg-green-500"
              title="بیمار بتواند تماس بگیرد"
              subtitle={voice.data ? 'بیمار می‌تواند به شما زنگ بزند' : 'فقط شما می‌توانید به بیمار زنگ بزنید'}
              onClick={() => syncVoiceCall({ on: !voice.data })}
              end={<RowSwitch checked={!!voice.data} label="بیمار بتواند تماس بگیرد" onChange={on => syncVoiceCall({ on })} />}
            />
          )}
        </SettingsSection>
      )}
      <SettingsSection title="پاسخ‌دهی به بیمار">
        <SettingsRow
          icon={MessageSquareQuote}
          iconColor="bg-amber-500"
          title="پاسخ‌های سریع"
          subtitle="متن‌های آماده برای پیام‌هایی که زیاد تکرار می‌شوند"
          onClick={() => onOpen?.('quickReplies')}
        />
        {auto.data && (
          <SettingsRow
            icon={Bot}
            iconColor="bg-violet-500"
            title="دستیار بالینی"
            subtitle="پاسخ هوشمند کنار پاسخ‌های سریع"
            onClick={() => syncCopilot({ enabled: !copilot })}
            end={
              <RowSwitch checked={copilot} label="دستیار بالینی" onChange={on => syncCopilot({ enabled: on })} />
            }
          />
        )}
      </SettingsSection>

      <SettingsSection title="مدیریت گفت‌وگو">
        <SettingsRow
          icon={MessageCircleReply}
          iconColor="bg-blue-500"
          title="پاسخ خودکار"
          subtitle="پیام ثابت در شروع گفت‌وگو و زمانی که پاسخ نمی‌دهید"
          onClick={() => onOpen?.('autoReply')}
        />
        <SettingsRow
          icon={Sparkles}
          iconColor="bg-violet-500"
          title="دستیار هوشمند"
          subtitle="پرسش‌های اولیه از بیمار پیش از ورود شما"
          onClick={() => onOpen?.('smartAssistant')}
        />
        <SettingsRow
          icon={Timer}
          iconColor="bg-red-500"
          title="بستن گفت‌وگو"
          subtitle="زمان بسته شدن و رفتار بعد از آن"
          onClick={() => onOpen?.('chatClose')}
        />
      </SettingsSection>
    </div>
  );
};

export default ChatSettingsPanel;
