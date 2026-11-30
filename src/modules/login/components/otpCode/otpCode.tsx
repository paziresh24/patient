import { useResetPassword } from '@/common/apis/services/auth/resetPassword';
import { normalizeDigitInput } from '@/common/utils/normalizeDigitInput';
import Button from '@/common/components/atom/button';
import Text from '@/common/components/atom/text';
import Timer from '@/common/components/atom/timer';
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import { getErrorMessage } from '@/common/utils/errorHandler';
import useTranslation from 'next-translate/useTranslation';
import { Dispatch, SetStateAction, useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import PinInput from 'react-pin-input';
import { useLogin } from '../../hooks/useLogin';
import { UserInfo } from '../../store/userInfo';
import { StepLoginForm } from '../../views/loginForm';
import LoginTitleBar from '../titleBar';
import { splunkInstance } from '@/common/services/splunk';
import { isEqual } from 'lodash';
import { useLoginKeyboardFix } from '../../hooks/useLoginKeyboardFix';
interface OtpCodeProps {
  setStep: Dispatch<SetStateAction<StepLoginForm>>;
  mobileNumberValue: string;
  postLogin?: (userInfo: UserInfo) => void;
  setRetryGetPasswordNumber: Dispatch<SetStateAction<number>>;
  retryGetPasswordNumber: number;
}

export const OtpCode = (props: OtpCodeProps) => {
  const { variant: kbVariant } = useLoginKeyboardFix();
  const { mobileNumberValue, setStep, postLogin, retryGetPasswordNumber, setRetryGetPasswordNumber } = props;
  const { t } = useTranslation('login');
  const { login, isLoading } = useLogin();
  const resetPassword = useResetPassword();
  const [password, setPassword] = useState('');
  const [shouldShowResetButton, setShouldShowResetButton] = useState(false);

  const pinInputRef = useRef<any>(null);
  const otpAutofillRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const pastedText = e.clipboardData?.getData('text');
      if (pastedText && pinInputRef.current?.elements) {
        const converted = normalizeDigitInput(pastedText, 4);
        if (converted.length === 4) {
          e.preventDefault();
          e.stopPropagation();
          setPassword(converted);
          pinInputRef.current.value = converted;
          const valueArr = converted.split('');
          for (let i = 0; i < pinInputRef.current.elements.length; i++) {
            pinInputRef.current.elements[i]?.update(valueArr[i] || '', true);
          }
        }
      }
    };

    const container = containerRef.current;
    if (container) {
      container.addEventListener('paste', handlePaste);
      return () => {
        container.removeEventListener('paste', handlePaste);
      };
    }
  }, []);

  useEffect(() => {
    const abortController = new AbortController();

    const getOtpFromSms = async () => {
      if ('OTPCredential' in window && 'credentials' in navigator) {
        try {
          const content = await (navigator.credentials.get as any)({
            otp: { transport: ['sms'] },
            signal: abortController.signal,
          });

          if (content && content.code) {
            const code = normalizeDigitInput(content.code.toString(), 4);
            setPassword(code);
            if (pinInputRef.current) {
              pinInputRef.current.value = code;

              const valueArr = code.split('');

              if (isEqual(valueArr, pinInputRef.current.values)) return;

              for (let i = 0; i < pinInputRef.current.elements.length; i++) {
                pinInputRef.current.elements[i].update(valueArr[i] || '', true);
              }
            }
          }
        } catch (err) {
          console.warn('Web OTP API error:', err);
        }
      }
    };

    getOtpFromSms();

    return () => abortController.abort();
  }, []);

  // Measures (once, after the keyboard has had time to open) whether the submit button sits below the visible area —
  // the "keyboard covers the login sheet" report. Compared per kb_variant in Splunk.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const buttons = rootRef.current?.querySelectorAll('button');
      const submit = buttons?.[buttons.length - 1];
      if (!submit) return;
      const vv = window.visualViewport;
      const visibleBottom = Math.min(window.innerHeight, vv ? vv.offsetTop + vv.height : window.innerHeight);
      const rect = submit.getBoundingClientRect();
      splunkInstance('gozargah').sendEvent({
        group: 'legacy-login-steps',
        type: 'otp-submit-visibility',
        event: {
          kb_variant: kbVariant,
          submit_hidden: rect.bottom > visibleBottom + 1,
          submit_bottom: Math.round(rect.bottom),
          visible_bottom: Math.round(visibleBottom),
          inner_height: window.innerHeight,
          vv_height: vv ? Math.round(vv.height) : null,
        },
      });
    }, 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = async (password: string) => {
    try {
      const data = await login({
        username: mobileNumberValue,
        password,
      });
      splunkInstance('gozargah').sendEvent({
        group: 'legacy-login-steps',
        type: 'login-with-otp-code',
        event: { kb_variant: kbVariant },
      });
      window?.clarity?.('event', 'login_done');

      postLogin && postLogin(data);
    } catch (error) {
      toast.error((error as any)?.message || 'خطایی پیش آمده است. لطفاً دوباره تلاش کنید.');
    }
  };

  const handleReset = async () => {
    if (!shouldShowResetButton) return;
    setShouldShowResetButton(false);

    try {
      const { data: resetPasswordRes } = await resetPassword.mutateAsync({
        cell: +mobileNumberValue,
        number_reset_password: retryGetPasswordNumber + 1,
      });

      splunkInstance('gozargah').sendEvent({
        group: 'legacy-login-steps',
        type: 'resend-otp-code',
        event: {
          kb_variant: kbVariant,
          number_reset_password: retryGetPasswordNumber + 1,
        },
      });

      setRetryGetPasswordNumber(prev => ++prev);

      if (resetPasswordRes.status === ClinicStatus.SUCCESS) {
        return;
      }

      if (resetPasswordRes.status === 39) {
        const errorMessage = resetPasswordRes.message || 'خطا در ارسال مجدد کد تایید';
        toast.error(errorMessage);
        return setStep('otp_code');
      }

      const errorMessage = resetPasswordRes.message || 'خطا در ارسال مجدد کد تایید';
      toast.error(errorMessage);
    } catch (error) {
      const errorMessage = getErrorMessage(error);
      toast.error(errorMessage);
    }
  };

  return (
    <div ref={rootRef} className="flex flex-col space-y-2">
      <div className="relative flex flex-col">
        <LoginTitleBar title={t('steps.otpCode.title')} description={t('steps.otpCode.description', { mobileNumber: mobileNumberValue })} />
        <button className="absolute top-0 self-end px-5 py-1 rounded-md bg-slate-100" onClick={handleReset}>
          {shouldShowResetButton ? (
            <Text fontWeight="semiBold" fontSize="sm">
              {retryGetPasswordNumber >= 1 ? t('steps.otpCode.voiceCallWay') : t('steps.otpCode.resend')}
            </Text>
          ) : (
            <Timer target={60} defaultTime="00:59" ended={() => setShouldShowResetButton(true)} className="!text-slate-500 font-medium" />
          )}
        </button>
      </div>
      <div ref={containerRef} className="patient-field-code relative flex justify-center">
        {/* Input مخفی برای iOS: autocomplete="one-time-code" سبب پیشنهاد کد پیامک در کیبورد می‌شود */}
        <input
          ref={otpAutofillRef}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          aria-hidden="true"
          tabIndex={-1}
          className="absolute opacity-0 w-0 h-0 pointer-events-none overflow-hidden"
        onInput={e => {
          const value = normalizeDigitInput((e.target as HTMLInputElement).value, 4);
          if (value.length === 4) {
            setPassword(value);
            if (pinInputRef.current?.elements) {
              pinInputRef.current.value = value;
              const valueArr = value.split('');
              for (let i = 0; i < pinInputRef.current.elements.length; i++) {
                pinInputRef.current.elements[i]?.update(valueArr[i] || '', true);
              }
              handleLogin(value);
            }
            (e.target as HTMLInputElement).value = '';
          }
        }}
        />
        <PinInput
        ref={pinInputRef}
        length={4}
        focus
        initialValue={''}
        onChange={value => setPassword(normalizeDigitInput(value, 4))}
        type="numeric"
        inputMode="number"
        style={{ padding: '10px', direction: 'ltr', alignSelf: 'center' }}
        inputStyle={{ borderColor: '#d4d4d4', borderRadius: '0.6rem', margin: '0 4px' }}
        inputFocusStyle={{ borderColor: '#3861fb' }}
        onComplete={value => handleLogin(normalizeDigitInput(value, 4))}
        autoSelect={true}
        validate={v => {
          if (!v) return '';
          const en = normalizeDigitInput(v, 1);
          const c = en.charCodeAt(0);
          return c >= 48 && c <= 57 ? en : '';
        }}
        regexCriteria={/^[ A-Za-z0-9_@./#&+-]*$/}
        />
      </div>
      <Button size="sm" variant="text" className="underline !text-slate-500" onClick={() => setStep('mobile_number')}>
        {t('steps.otpCode.changeMobileNumber')}
      </Button>

      <Button onClick={() => handleLogin(password)} loading={isLoading}>
        {t('steps.otpCode.action')}
      </Button>
    </div>
  );
};

export default OtpCode;
