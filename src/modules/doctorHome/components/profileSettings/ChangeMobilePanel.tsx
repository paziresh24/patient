import { getMe } from '@/common/apis/services/auth/me';
import Skeleton from '@/common/components/atom/skeleton';
import { SettingsActionBar, SettingsButton, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { normalizeDigitInput } from '@/common/utils/normalizeDigitInput';
import { normalizeMobileNumber } from '@/modules/login/components/mobileNumber/normalizeMobileNumber';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useQueryClient } from '@tanstack/react-query';
import { RotateCw, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  authMeQueryKey,
  confirmChangeMobileNumber,
  requestChangeUsernameOtp,
  useAuthMe,
  verifyDoctorForMobileChange,
} from '../../apis/doctorAccount';

/** Change login mobile (port of Nelson ProfileChangeMobileModal + profile «شماره ورود درمانگر»). */

const MOBILE_REGEX = /^09\d{9}$/;
const MOBILE_PLACEHOLDER = 'مثال: 09123456789';
const MOBILE_INVALID_MESSAGE = 'شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.';
const RESEND_COOLDOWN_SEC = 60;
const OTP_TOAST_MS = 20_000;

type Step = 'phone' | 'otp';

const ErrorText = ({ children }: { children: string }) => <span className="text-red-500">{children}</span>;

export const ChangeMobilePanel = ({ onClose }: { onClose: () => void }) => {
  const info = useUserInfoStore(state => state.info);
  const setUserInfo = useUserInfoStore(state => state.setUserInfo);
  const queryClient = useQueryClient();
  const storeMobile = normalizeMobileNumber(String(info.username || info.cell || ''));
  const authMe = useAuthMe();
  const currentMobile = storeMobile || normalizeMobileNumber(String(authMe.data?.username || authMe.data?.cell || ''));
  const nationalCode = String(info.national_code || authMe.data?.national_code || '');

  const [step, setStep] = useState<Step>('phone');
  const [mobile, setMobile] = useState('');
  const [mobileError, setMobileError] = useState('');
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (step !== 'otp' || cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown(prev => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [step, cooldown]);

  /** doctor-verify then change-username, same as Nelson. */
  const sendOtp = async (phone: string) => {
    setSending(true);
    try {
      const verify = await verifyDoctorForMobileChange(normalizeDigitInput(nationalCode), phone);
      if (verify.message) toast[verify.success ? 'success' : 'error'](verify.message);
      if (!verify.success) return false;

      const otpResult = await requestChangeUsernameOtp(phone);
      if (otpResult.message) toast[otpResult.success ? 'success' : 'error'](otpResult.message, { duration: OTP_TOAST_MS });
      return otpResult.httpStatus === 200;
    } finally {
      setSending(false);
    }
  };

  const handleSubmitMobile = async () => {
    if (sending) return;
    const phone = normalizeDigitInput(mobile, 11);
    if (!MOBILE_REGEX.test(phone)) {
      setMobileError(MOBILE_INVALID_MESSAGE);
      toast.error(MOBILE_INVALID_MESSAGE);
      return;
    }
    if (phone === currentMobile) return;
    setMobileError('');
    if (await sendOtp(phone)) {
      setOtp('');
      setOtpError('');
      setCooldown(RESEND_COOLDOWN_SEC);
      setStep('otp');
    }
  };

  const handleResend = async () => {
    if (sending || confirming || cooldown > 0) return;
    setOtpError('');
    if (await sendOtp(mobile)) {
      setCooldown(RESEND_COOLDOWN_SEC);
      setOtp('');
    }
  };

  const handleConfirm = async () => {
    if (confirming || sending) return;
    const code = normalizeDigitInput(otp, 8);
    if (!code) {
      setOtpError('کد تایید را وارد کنید');
      return;
    }
    setConfirming(true);
    try {
      const result = await confirmChangeMobileNumber(code, mobile);
      if (result.message) toast[result.success ? 'success' : 'error'](result.message);
      // Nelson treats any 200 as done; `status` only picks the toast tone.
      if (result.httpStatus !== 200) return;
      try {
        const me = await getMe();
        if (me) setUserInfo({ ...useUserInfoStore.getState().info, ...me });
      } catch {
        setUserInfo({ username: mobile, cell: mobile });
      }
      queryClient.invalidateQueries(authMeQueryKey);
      onClose();
    } finally {
      setConfirming(false);
    }
  };

  const canResend = cooldown <= 0 && !sending && !confirming;

  return (
    <div className="flex flex-1 flex-col gap-3">
      <SettingsSection>
        <SettingsRow
          icon={Smartphone}
          title={
            currentMobile ? (
              digitsEnToFa(currentMobile)
            ) : authMe.isLoading ? (
              <Skeleton w="7rem" h="0.875rem" rounded="md" className="my-1" />
            ) : (
              <span className="text-[#a3a3a3]">—</span>
            )
          }
          subtitle="شماره ورود درمانگر"
        />
      </SettingsSection>

      {step === 'phone' ? (
        <>
          <SettingsSection
            footer={mobileError ? <ErrorText>{mobileError}</ErrorText> : 'برای ثبت و تایید شماره جدید، روی ذخیره کلیک کنید'}
          >
            <SettingsInput
              aria-label="شماره ورود درمانگر"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={11}
              value={mobile}
              placeholder={MOBILE_PLACEHOLDER}
              error={Boolean(mobileError)}
              onValueChange={value => {
                setMobile(normalizeDigitInput(value, 11));
                setMobileError('');
              }}
            />
          </SettingsSection>
          <SettingsActionBar>
            <SettingsButton
              loading={sending}
              disabled={!mobile || normalizeDigitInput(mobile) === currentMobile || (!nationalCode && authMe.isLoading)}
              onClick={handleSubmitMobile}
            >
              ذخیره تغییرات
            </SettingsButton>
          </SettingsActionBar>
        </>
      ) : (
        <>
          <SettingsSection
            title="کد تایید"
            footer={
              otpError ? (
                <ErrorText>{otpError}</ErrorText>
              ) : (
                <>
                  کد تایید ارسال‌شده به شماره <span className="text-[#222]">{digitsEnToFa(mobile)}</span> را وارد کنید.
                </>
              )
            }
          >
            <SettingsInput
              aria-label="کد تایید"
              type="tel"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={otp}
              placeholder="کد تایید را وارد کنید"
              disabled={confirming}
              error={Boolean(otpError)}
              onValueChange={value => {
                setOtp(normalizeDigitInput(value, 8));
                setOtpError('');
              }}
            />
            <SettingsRow
              icon={RotateCw}
              title={sending ? 'در حال ارسال…' : 'ارسال مجدد کد'}
              tone={canResend ? 'accent' : 'default'}
              value={cooldown > 0 ? <span className="text-[#8a8a8a]">{digitsEnToFa(cooldown)} ثانیه</span> : undefined}
              onClick={canResend ? handleResend : undefined}
            />
          </SettingsSection>
          <SettingsActionBar>
            <SettingsButton loading={confirming} disabled={sending} onClick={handleConfirm}>
              تایید شماره موبایل
            </SettingsButton>
          </SettingsActionBar>
        </>
      )}
    </div>
  );
};

export default ChangeMobilePanel;
