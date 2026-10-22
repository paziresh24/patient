import axios from 'axios';
import Skeleton from '@/common/components/atom/skeleton';
import { SettingsDone, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { authMeQueryKey, useAuthMe } from '../../apis/doctorAccount';

/** Static password (port of Nelson profile «رمز عبور ثابت» section). */
export const StaticPasswordPanel = ({ onClose }: { onClose: () => void }) => {
  const authMe = useAuthMe();
  const queryClient = useQueryClient();
  // Same call as the profile.paziresh24.com page (gozargah-profile): form body with only the password, cookies only.
  const setPasswordMutation = useMutation(async (value: string) => {
    const body = new FormData();
    body.append('password', value);
    return axios.post('https://apigw.paziresh24.com/gozargah/setpassword', body, { withCredentials: true });
  });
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
      const { data } = await setPasswordMutation.mutateAsync(password);
      if (String(data?.success) !== 'true') throw new Error(data?.message || 'خطا در ذخیره رمز عبور');
      toast.success('رمز عبور با موفقیت تغییر کرد');
      setPassword('');
      setPassword2('');
      queryClient.invalidateQueries(authMeQueryKey);
      onClose();
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status ?? 0;
      const serverMessage = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      const text = typeof serverMessage === 'string' && serverMessage ? serverMessage : (error as Error)?.message;
      toast.error(status >= 500 ? 'سرور الان آمادهٔ ذخیره نیست؛ چند دقیقهٔ دیگر دوباره تلاش کنید' : text || 'خطا در ذخیره رمز عبور');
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

      <SettingsDone label="ذخیره رمز عبور" loading={setPasswordMutation.isLoading} onClick={savePass} />
    </div>
  );
};

export default StaticPasswordPanel;
