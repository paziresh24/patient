import { useAuthMe } from '../../apis/doctorAccount';
import { getTwoFa, isForbidden, twoFaKey } from '../../apis/chatSettings';
import { SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, ShieldCheck } from 'lucide-react';

/** Profile «حریم خصوصی و امنیت»: how this account signs in — the fixed password and the chat's second step. */
export const SecurityPanel = ({ onOpen }: { onClose: () => void; onOpen?: (screen: 'password' | 'twoFactor') => void }) => {
  const authMe = useAuthMe();
  const twoFa = useQuery(twoFaKey, getTwoFa, { retry: false, staleTime: 0 });
  return (
    <SettingsSection footer="رمز عبور ثابت به‌جای کد پیامکی برای ورود است. تأیید دومرحله‌ای یک لایهٔ جدا برای ورود به گفت‌وگوها است.">
      <SettingsRow
        icon={KeyRound}
        iconColor="bg-amber-500"
        title="رمز عبور ثابت"
        subtitle="ورود با رمز به‌جای کد پیامکی"
        value={authMe.data ? (authMe.data.is_static_password_enabled ? 'فعال' : 'غیرفعال') : undefined}
        onClick={() => onOpen?.('password')}
      />
      {!isForbidden(twoFa.error) && (
        <SettingsRow
          icon={ShieldCheck}
          iconColor="bg-green-500"
          title="تأیید دومرحله‌ای گفت‌وگو"
          subtitle="کد برنامهٔ احراز هویت هنگام ورود به گفت‌وگوها"
          value={twoFa.data === undefined ? undefined : twoFa.data ? 'روشن' : 'خاموش'}
          onClick={() => onOpen?.('twoFactor')}
        />
      )}
    </SettingsSection>
  );
};

export default SecurityPanel;
