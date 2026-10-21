import { useSetPassword } from '@/common/apis/services/auth/setPassword';
import Skeleton from '@/common/components/atom/skeleton';
import { SettingsActionBar, SettingsButton, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { authMeQueryKey, useAuthMe } from '../../apis/doctorAccount';

/** Static password (port of Nelson profile «رمز عبور ثابت» section). */
export const StaticPasswordPanel = ({ onClose }: { onClose: () => void }) => {
  const authMe = useAuthMe();
  const queryClient = useQueryClient();
  const setPasswordMutation = useSetPassword();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [visible, setVisible] = useState(false);
  const enabled = authMe.data?.is_static_password_enabled === true;

  const savePass = async () => {
    if (!password || password !== password2) {
      toast.error('رمز عبور و تکرار آن یکسان نیست');
      return;
    }
    try {
      const { data } = await setPasswordMutation.mutateAsync({ password });
      if (data?.success === false || data?.success === 'false') throw new Error(data?.message);
      toast.success('رمز عبور با موفقیت تغییر کرد');
      setPassword('');
      setPassword2('');
      queryClient.invalidateQueries(authMeQueryKey);
      onClose();
    } catch {
      toast.error('خطا در ذخیره رمز عبور');
    }
  };

  const EyeIcon = visible ? EyeOff : Eye;
  const eyeButton = (
    <button
      type="button"
      onClick={() => setVisible(prev => !prev)}
      aria-label={visible ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
      className="-me-2 flex h-9 w-9 items-center justify-center rounded-full text-[#6d7883] active:bg-black/[0.06]"
    >
      <EyeIcon size={20} strokeWidth={1.8} aria-hidden />
    </button>
  );

  return (
    <div className="flex flex-1 flex-col gap-3">
      <SettingsSection>
        <SettingsRow
          icon={KeyRound}
          title="رمز عبور ثابت"
          value={authMe.isLoading ? <Skeleton w="3rem" h="0.875rem" rounded="md" /> : enabled ? 'فعال' : 'غیرفعال'}
        />
      </SettingsSection>

      <SettingsSection>
        <SettingsInput
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          aria-label="رمز عبور جدید"
          placeholder="رمز عبور جدید"
          value={password}
          onValueChange={setPassword}
          end={eyeButton}
        />
        <SettingsInput
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          aria-label="تکرار رمز عبور جدید"
          placeholder="تکرار رمز عبور جدید"
          value={password2}
          onValueChange={setPassword2}
        />
      </SettingsSection>

      <SettingsActionBar>
        <SettingsButton loading={setPasswordMutation.isLoading} onClick={savePass}>
          ذخیره رمز عبور
        </SettingsButton>
      </SettingsActionBar>
    </div>
  );
};

export default StaticPasswordPanel;
