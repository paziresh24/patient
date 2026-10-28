import axios from 'axios';
import Skeleton from '@/common/components/atom/skeleton';
import { SettingsDone, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, KeyRound, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { authMeQueryKey, useAuthMe } from '../../apis/doctorAccount';

const MIN_LENGTH = 6;
const MAX_LENGTH = 64;
const REMOVE_URL = 'https://apigw.paziresh24.com/gozargah/removepassword';

/** The server's own message when it sent one (400 weak password, 429 too many tries…), else a plain fallback. */
const failureText = (error: unknown, fallback: string) => {
  const status = (error as { response?: { status?: number } })?.response?.status ?? 0;
  const serverMessage = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (status >= 500) return 'سرور الان آمادهٔ ذخیره نیست؛ چند دقیقهٔ دیگر دوباره تلاش کنید';
  return typeof serverMessage === 'string' && serverMessage ? serverMessage : (error as Error)?.message || fallback;
};

/** Static password: set or change (gozargah/setpassword) and remove (gozargah/removepassword); the status comes from auth/me. */
export const StaticPasswordPanel = ({ onClose }: { onClose: () => void }) => {
  const authMe = useAuthMe();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const enabled = authMe.data?.is_static_password_enabled === true;
  const setEnabled = (on: boolean) =>
    queryClient.setQueryData(authMeQueryKey, (old: any) => ({ ...(old ?? {}), is_static_password_enabled: on }));

  // Same call as the profile.paziresh24.com page (gozargah-profile): form body with only the password, cookies only.
  const setPasswordMutation = useMutation(
    async (value: string) => {
      const body = new FormData();
      body.append('password', value);
      return axios.post('https://apigw.paziresh24.com/gozargah/setpassword', body, { withCredentials: true });
    },
    {
      onSuccess: ({ data }) => {
        if (String(data?.success) !== 'true') return setError(data?.message || 'خطا در ذخیره رمز عبور');
        setEnabled(true);
        queryClient.invalidateQueries(authMeQueryKey);
        onClose();
      },
      onError: err => setError(failureText(err, 'خطا در ذخیره رمز عبور')),
    },
  );

  // The status flips at once; a refusal puts it back and says why under the row.
  const removeMutation = useMutation(() => axios.post(REMOVE_URL, undefined, { withCredentials: true }), {
    onMutate: () => {
      setError('');
      setConfirmRemove(false);
      setEnabled(false);
    },
    onError: err => {
      setEnabled(true);
      setError(failureText(err, 'حذف رمز عبور انجام نشد.'));
    },
    onSettled: () => queryClient.invalidateQueries(authMeQueryKey),
  });

  const problem =
    password.length > 0 && password.length < MIN_LENGTH
      ? `رمز عبور باید حداقل ${MIN_LENGTH} کاراکتر باشد.`
      : password.length > MAX_LENGTH
      ? `رمز عبور حداکثر ${MAX_LENGTH} کاراکتر می‌تواند باشد.`
      : password !== password.trim()
      ? 'رمز عبور نباید در ابتدا یا انتها فاصله داشته باشد.'
      : password2.length > 0 && password !== password2
      ? 'رمز عبور و تکرار آن یکسان نیست.'
      : '';
  const canSave = !problem && password.length >= MIN_LENGTH && password === password2;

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
        {enabled && (
          <SettingsRow
            icon={Trash2}
            title={confirmRemove ? 'برای حذف دوباره بزنید؛ ورود با پیامک می‌شود' : 'حذف رمز عبور (ورود با پیامک)'}
            tone="danger"
            onClick={() => (confirmRemove ? removeMutation.mutate() : setConfirmRemove(true))}
          />
        )}
      </SettingsSection>

      <SettingsSection
        footer={
          error || problem ? (
            <span className="text-red-500">{error || problem}</span>
          ) : (
            `رمز عبور ${MIN_LENGTH} تا ${MAX_LENGTH} کاراکتر باشد.`
          )
        }
      >
        <SettingsInput
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          aria-label="رمز عبور جدید"
          placeholder="رمز عبور جدید"
          value={password}
          onValueChange={value => {
            setPassword(value);
            setError('');
          }}
          end={eyeButton}
        />
        <SettingsInput
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          aria-label="تکرار رمز عبور جدید"
          placeholder="تکرار رمز عبور جدید"
          value={password2}
          onValueChange={value => {
            setPassword2(value);
            setError('');
          }}
        />
      </SettingsSection>

      <SettingsDone
        label="ذخیره رمز عبور"
        disabled={!canSave}
        loading={setPasswordMutation.isLoading}
        onClick={() => setPasswordMutation.mutate(password)}
      />
    </div>
  );
};

export default StaticPasswordPanel;
