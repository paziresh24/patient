import { SettingsActionRow, SettingsDone, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Download, ShieldCheck, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { apiMessage, disableTwoFa, getTwoFa, setupTwoFa, twoFaKey, verifyTwoFaSetup } from '../../apis/chatSettings';
import { Latin } from '@/common/components/settings/settingsList';
import { LoadFailed, Note, RowsSkeleton } from './chatSettingsUi';

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    document.execCommand('copy');
    field.remove();
  }
};

const downloadQr = (dataUrl: string) => {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = 'paziresh24-two-factor-qr.png';
  document.body.appendChild(link);
  link.click();
  link.remove();
};

/**
 * Profile «تأیید دومرحله‌ای گفت‌وگو»: an authenticator-app code asked before the chat opens.
 * Off → scan the QR (or type the key) and confirm one code; on → one code turns it off.
 */
export const TwoFactorPanel = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const status = useQuery(twoFaKey, getTwoFa, { retry: false, staleTime: 0 });
  const [setup, setSetup] = useState<{ qrDataUrl: string; secretBase32: string } | null>(null);
  const [turningOff, setTurningOff] = useState(false);
  const [code, setCode] = useState('');

  const start = useMutation(setupTwoFa, {
    onSuccess: setSetup,
    onError: error => toast.error(apiMessage(error, 'راه‌اندازی انجام نشد.')),
  });
  const done = (enabled: boolean) => {
    queryClient.setQueryData(twoFaKey, enabled);
    toast.success(enabled ? 'تأیید دومرحله‌ای روشن شد.' : 'تأیید دومرحله‌ای خاموش شد.');
    onClose();
  };
  const confirm = useMutation(() => verifyTwoFaSetup(code), {
    onSuccess: () => done(true),
    onError: error => toast.error(apiMessage(error, 'کد نامعتبر است.')),
  });
  const disable = useMutation(() => disableTwoFa(code), {
    onSuccess: () => done(false),
    onError: error => toast.error(apiMessage(error, 'کد نامعتبر است.')),
  });

  if (status.isLoading) return <RowsSkeleton rows={2} />;
  if (status.isError) return <LoadFailed onRetry={() => status.refetch()} />;
  const enabled = !!status.data;
  const codeField = (
    <SettingsSection footer="عددی که الان در برنامهٔ احراز هویت نشان داده می‌شود را وارد کنید. هر ۳۰ ثانیه عوض می‌شود؛ اگر رد شد، عدد تازه را بزنید.">
      <SettingsInput
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="۶ رقم"
        aria-label="کد تأیید"
        value={code}
        onValueChange={setCode}
      />
    </SettingsSection>
  );

  if (setup) {
    return (
      <div className="flex flex-col gap-3">
        <SettingsDone
          label="تأیید"
          disabled={code.replace(/\D/g, '').length < 6}
          loading={confirm.isLoading}
          onClick={() => confirm.mutate()}
        />
        <SettingsSection
          title="۱. حساب را به برنامهٔ احراز هویت اضافه کنید"
          footer="برنامه‌ای مثل Google Authenticator یا Microsoft Authenticator نصب کنید. اگر برنامه روی همین گوشی است، QR را دانلود و از گالری در برنامه وارد کنید، یا کلید را کپی کنید و دستی بچسبانید."
        >
          <div className="flex flex-col items-center gap-3 px-4 py-4">
            <img src={setup.qrDataUrl} alt="کد QR تأیید دومرحله‌ای" width={176} height={176} className="rounded-lg bg-white" />
            <Latin>
              <code className="select-all break-all rounded-lg bg-[#F2F2F2] px-3 py-1.5 text-[13px] text-[#222]">{setup.secretBase32}</code>
            </Latin>
          </div>
          <SettingsActionRow
            icon={Download}
            title="دانلود تصویر QR"
            onClick={() => {
              downloadQr(setup.qrDataUrl);
              toast.success('تصویر QR دانلود شد.');
            }}
          />
          <SettingsActionRow
            icon={Copy}
            title="کپی کلید راه‌اندازی"
            onClick={async () => {
              await copyText(setup.secretBase32);
              toast.success('کلید کپی شد.');
            }}
          />
        </SettingsSection>
        <SettingsSection title="۲. کد را وارد کنید" footer="بعد از اضافه شدن حساب، برنامه یک عدد ۶ رقمی نشان می‌دهد.">
          <SettingsInput
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="۶ رقم"
            aria-label="کد تأیید"
            value={code}
            onValueChange={setCode}
          />
        </SettingsSection>
      </div>
    );
  }

  if (turningOff) {
    return (
      <div className="flex flex-col gap-3">
        <SettingsDone
          label="خاموش کردن"
          disabled={code.replace(/\D/g, '').length < 6}
          loading={disable.isLoading}
          onClick={() => disable.mutate()}
        />
        {codeField}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <SettingsSection footer="با روشن بودن، هنگام ورود به گفت‌وگوها یک کد از برنامهٔ احراز هویت پرسیده می‌شود.">
        <SettingsRow
          icon={enabled ? ShieldCheck : ShieldOff}
          iconColor={enabled ? 'bg-green-500' : 'bg-slate-400'}
          title="تأیید دومرحله‌ای"
          value={enabled ? 'روشن' : 'خاموش'}
        />
      </SettingsSection>
      <SettingsSection>
        {enabled ? (
          <SettingsRow icon={ShieldOff} tone="danger" title="خاموش کردن" onClick={() => setTurningOff(true)} />
        ) : (
          <SettingsActionRow icon={ShieldCheck} title="روشن کردن" loading={start.isLoading} onClick={() => start.mutate()} />
        )}
      </SettingsSection>
      <Note>این تنظیم فقط برای ورود به گفت‌وگوها است؛ ورود به حساب پذیرش۲۴ تغییری نمی‌کند.</Note>
    </div>
  );
};

export default TwoFactorPanel;
