import { SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareText } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { apiMessage, chatSmsKey, getChatSms, isForbidden, setChatSms } from '../../apis/chatSettings';
import { RowSwitch } from './chatSettingsUi';

/** Section in the «اعلان‌ها» screen: the SMS sent when a new chat message arrives (independent of the phone's notifications). */
export const ChatSmsSection = () => {
  const queryClient = useQueryClient();
  const sms = useQuery(chatSmsKey, getChatSms, { retry: false, staleTime: 0 });
  const save = useMutation(setChatSms, {
    onMutate: (enabled: boolean) => {
      const previous = queryClient.getQueryData(chatSmsKey);
      queryClient.setQueryData(chatSmsKey, enabled);
      return { previous };
    },
    onSuccess: enabled => {
      queryClient.setQueryData(chatSmsKey, enabled);
    },
    onError: (error, _on, context) => {
      queryClient.setQueryData(chatSmsKey, context?.previous);
      toast.error(apiMessage(error, 'ذخیره نشد.'));
    },
  });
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
        onClick={() => save.mutate(!sms.data)}
        end={<RowSwitch checked={sms.data} label="پیامک پیام جدید گفت‌وگو" onChange={on => save.mutate(on)} />}
      />
    </SettingsSection>
  );
};

export default ChatSmsSection;
