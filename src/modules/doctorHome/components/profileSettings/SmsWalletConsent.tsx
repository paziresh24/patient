import Button from '@/common/components/atom/button';
import { MessageSquareText, Wallet } from 'lucide-react';
import { useRef, useState } from 'react';
import { hasSmsWalletConsent, recordSmsWalletConsent } from '../../../../lib/plus/plusClient';

import { DsDrawer } from '../DsDrawer';

const storageKey = (userId?: string | number) => `p24-sms-wallet-consent:${userId ?? ''}`;

const agreed = (userId?: string | number) => {
  try {
    return window.localStorage.getItem(storageKey(userId)) === '1';
  } catch {
    return false;
  }
};

/**
 * Before the first automatic SMS is switched on, the doctor agrees that each message sent is paid from their wallet.
 * The agreement is recorded in Plus (wording, time, device); nothing is switched on until Plus has stored it. This
 * device remembers it afterwards, so it is asked once per account. `ask()` resolves true once it is recorded.
 */
export const useSmsWalletConsent = (userId?: string | number) => {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<((ok: boolean) => void) | null>(null);

  const remember = () => {
    try {
      window.localStorage.setItem(storageKey(userId), '1');
    } catch {
      // private mode: Plus is asked again next time, nothing else breaks
    }
  };

  const finish = (ok: boolean) => {
    pending.current?.(ok);
    pending.current = null;
    setOpen(false);
  };

  const agree = async () => {
    setSaving(true);
    setError('');
    const stored = await recordSmsWalletConsent();
    setSaving(false);
    if (!stored) return setError('ثبت نشد. اتصال را بررسی کنید و دوباره بزنید.');
    remember();
    finish(true);
  };

  const ask = async (): Promise<boolean> => {
    if (agreed(userId)) return true;
    // agreed earlier on another device
    if (await hasSmsWalletConsent()) {
      remember();
      return true;
    }
    pending.current?.(false);
    setError('');
    setOpen(true);
    return new Promise(resolve => {
      pending.current = resolve;
    });
  };

  const sheet = (
    <SmsWalletConsentSheet open={open} saving={saving} error={error} onAgree={agree} onCancel={() => !saving && finish(false)} />
  );
  return { ask, sheet };
};

/** The ask itself: a message flowing from the wallet, one plain sentence, agree or not now. */
export const SmsWalletConsentSheet = ({
  open,
  saving = false,
  error = '',
  onAgree,
  onCancel,
}: {
  open: boolean;
  saving?: boolean;
  error?: string;
  onAgree: () => void;
  onCancel: () => void;
}) => (
  <DsDrawer
    open={open}
    onOpenChange={next => !next && onCancel()}
    title="هزینهٔ پیامک‌ها"
    description="هزینهٔ هر پیامک از کیف پول کم می‌شود"
  >
    <div className="flex flex-col items-center px-5 pb-5 pt-4 text-center">
      <div aria-hidden className="flex items-center gap-2.5">
        <span className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-gradient-to-b from-[#4f7bff] to-[#2f5bea] text-white shadow-[0_8px_18px_-8px_rgba(47,91,234,0.7)]">
          <Wallet size={28} strokeWidth={1.9} />
        </span>
        <span className="flex gap-1">
          {[0, 1, 2].map(i => (
            <span
              key={i}
              className="h-1.5 w-1.5 rounded-full bg-[#c7cdd8]"
              style={{ animation: `sms-flow 1.2s ease-in-out ${i * 0.18}s infinite` }}
            />
          ))}
        </span>
        <span className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-gradient-to-b from-[#3cc96b] to-[#22a65a] text-white shadow-[0_8px_18px_-8px_rgba(34,166,90,0.7)]">
          <MessageSquareText size={28} strokeWidth={1.9} />
        </span>
        <style>{`@keyframes sms-flow { 0%,100% { opacity: .35; transform: scale(.8) } 50% { opacity: 1; transform: scale(1.15); background: #2f5bea } } @media (prefers-reduced-motion: reduce) { [style*="sms-flow"] { animation: none !important } }`}</style>
      </div>
      <h2 className="mt-5 text-[19px] font-bold leading-8 text-[#1c1c1e]">پیامک‌ها از کیف پول شما پرداخت می‌شوند</h2>
      <p className="mt-2 max-w-[320px] text-[14px] leading-6 text-[#6e6e73] [text-wrap:balance]">
        با روشن‌کردن پیامک خودکار، هزینهٔ هر پیامکی که فرستاده می‌شود از کیف پول شما کم می‌شود.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-[13px] leading-5 text-[#d92d20]">
          {error}
        </p>
      )}
      <div className="mt-6 flex w-full flex-col gap-2">
        <Button block size="lg" loading={saving} disabled={saving} onClick={onAgree}>
          موافقم، روشن شود
        </Button>
        <Button block size="lg" variant="text" onClick={onCancel}>
          فعلاً نه
        </Button>
      </div>
    </div>
  </DsDrawer>
);
