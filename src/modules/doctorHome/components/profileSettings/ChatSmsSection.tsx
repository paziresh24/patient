import { SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useQuery } from '@tanstack/react-query';
import { MessageSquareText } from 'lucide-react';
import { chatSmsKey, getChatSms, isForbidden } from '../../apis/chatSettings';
import { syncChatSms } from '../../utils/settingsSyncHandlers';
import { RowSwitch } from './chatSettingsUi';

/** Section in the «اعلان‌ها» screen: the SMS sent when a new chat message arrives (independent of the phone's notifications). */
export const ChatSmsSection = () => {
  const sms = useQuery(chatSmsKey, getChatSms, { retry: false, staleTime: 0 });
  if (sms.data === undefined || isForbidden(sms.error)) return null;
  return (
    <SettingsSection
      title="پیامک گفت‌وگو با بیمار"
      footer={sms.data ? 'با پیام تازهٔ بیمار در گفت‌وگو، پیامکی هم برای خودتان می‌آید.' : 'پیام بیمار را فقط داخل اپ می‌بینید.'}
    >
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
