import { SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useQuery } from '@tanstack/react-query';
import { MessageSquareText } from 'lucide-react';
import { chatSmsKey, getChatSms, isForbidden } from '../../apis/chatSettings';
import { syncChatSms } from '../../utils/settingsSyncHandlers';
import { RowSwitch } from './chatSettingsUi';

/** The chat-SMS row alone, for the «پیامک‌ها» section of the notifications screen; null when unavailable. */
export const ChatSmsRow = () => {
  const sms = useQuery(chatSmsKey, getChatSms, { retry: false, staleTime: 0 });
  if (sms.data === undefined || isForbidden(sms.error)) return null;
  return (
    <SettingsRow
      icon={MessageSquareText}
      iconColor="bg-green-500"
      title="پیام تازهٔ گفت‌وگو"
      onClick={() => syncChatSms({ on: !sms.data })}
      end={<RowSwitch checked={sms.data} label="پیامک پیام جدید گفت‌وگو" onChange={on => syncChatSms({ on })} />}
    />
  );
};

/** Section in the «اعلان‌ها» screen: the SMS sent when a new chat message arrives (independent of the phone's notifications). */
export const ChatSmsSection = () => {
  const sms = useQuery(chatSmsKey, getChatSms, { retry: false, staleTime: 0 });
  if (sms.data === undefined || isForbidden(sms.error)) return null;
  return (
    <SettingsSection title="پیامک گفت‌وگو با بیمار" dividers={false}>
      <SettingsRow
        icon={MessageSquareText}
        iconColor="bg-teal-500"
        title="پیامک پیام جدید گفت‌وگو"
        onClick={() => syncChatSms({ on: !sms.data })}
        end={<RowSwitch checked={sms.data} label="پیامک پیام جدید گفت‌وگو" onChange={on => syncChatSms({ on })} />}
      />
    </SettingsSection>
  );
};

export default ChatSmsSection;
