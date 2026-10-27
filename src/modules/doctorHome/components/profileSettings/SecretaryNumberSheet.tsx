import { SETTINGS_PAGE_BG, SettingsButton, SettingsInput, SettingsSection } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { normalizeDigitInput } from '@/common/utils/normalizeDigitInput';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { isValidMobile, secretaryNumberKey, toLocalMobile, updateSecretaryNumber } from '../../apis/secretaryNumber';
import { DsDrawer } from '../DsDrawer';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The number saved now, to start from. */
  current?: string;
  /** Called after the server accepted the number. */
  onSaved?: (number: string) => void;
};

const ErrorText = ({ children }: { children: string }) => <span className="text-red-500">{children}</span>;

/**
 * Asks for (or edits) the secretary's mobile and saves it; one sheet shared by the SMS settings and the account screen.
 * The field is the same SettingsInput (and the same phone behaviour) as «تغییر شمارهٔ ورود» — no private input style.
 */
export const SecretaryNumberSheet = ({ open, onOpenChange, current = '', onSaved }: Props) => {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(current);
  const [touched, setTouched] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setValue(current);
    setTouched(false);
    const timer = setTimeout(() => input.current?.focus(), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const normalized = toLocalMobile(value);
  const valid = isValidMobile(normalized);

  const save = useMutation(updateSecretaryNumber, {
    onSuccess: (_data, number) => {
      const saved = toLocalMobile(number);
      queryClient.setQueryData(secretaryNumberKey, saved);
      onOpenChange(false);
      onSaved?.(saved);
    },
    onError: () => toast.error('ذخیرهٔ شماره انجام نشد؛ دوباره تلاش کنید'),
  });

  const submit = () => {
    setTouched(true);
    if (!valid || save.isLoading) return;
    save.mutate(normalized);
  };

  return (
    <DsDrawer open={open} onOpenChange={onOpenChange} title="شمارهٔ منشی" description="شمارهٔ موبایل منشی برای پیامک نوبت">
      <div className={classNames('flex flex-col gap-3 px-3 pb-4 pt-3', SETTINGS_PAGE_BG)}>
        <SettingsSection
          title="شمارهٔ موبایل منشی"
          footer={touched && !valid ? <ErrorText>شمارهٔ موبایل را درست وارد کنید (مثل ۰۹۱۲۳۴۵۶۷۸۹)</ErrorText> : 'پیامک نوبت‌ها به این شماره می‌رود'}
        >
          <SettingsInput
            ref={input}
            aria-label="شمارهٔ موبایل منشی"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={11}
            value={value}
            placeholder="09123456789"
            error={touched && !valid}
            onKeyDown={event => event.key === 'Enter' && submit()}
            onValueChange={next => {
              setValue(normalizeDigitInput(next, 11));
              setTouched(false);
            }}
          />
        </SettingsSection>
        <SettingsButton onClick={submit} loading={save.isLoading}>
          ذخیره
        </SettingsButton>
      </div>
    </DsDrawer>
  );
};

export default SecretaryNumberSheet;
