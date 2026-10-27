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

/** Asks for (or edits) the secretary's mobile and saves it; one sheet shared by the SMS settings and the account screen. */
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
      <div className="px-5 pb-5 pt-1">
        <p className="text-[13px] leading-6 text-[#6b6b6b]">پیامک نوبت‌ها به این شماره می‌رود.</p>
        <input
          ref={input}
          dir="ltr"
          inputMode="numeric"
          type="tel"
          maxLength={14}
          value={value}
          placeholder="09123456789"
          onChange={event => setValue(event.target.value)}
          onKeyDown={event => event.key === 'Enter' && submit()}
          className="mt-3 h-12 w-full rounded-[12px] border border-[#d9d9d9] bg-white px-4 text-center text-[17px] tracking-wider text-[#222] outline-none focus:border-primary"
          aria-label="شمارهٔ موبایل منشی"
        />
        {touched && !valid && <p className="mt-1.5 text-[12px] text-red-600">شمارهٔ موبایل را درست وارد کنید (مثل ۰۹۱۲۳۴۵۶۷۸۹).</p>}
        <button
          type="button"
          onClick={submit}
          disabled={save.isLoading}
          className="mt-4 h-11 w-full rounded-[12px] bg-primary text-[15px] font-semibold text-white active:opacity-90 disabled:opacity-60"
        >
          {save.isLoading ? 'در حال ذخیره…' : 'ذخیره'}
        </button>
      </div>
    </DsDrawer>
  );
};

export default SecretaryNumberSheet;
