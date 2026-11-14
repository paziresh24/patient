import Button from '@/common/components/atom/button';
import { useRef, useState } from 'react';
import { SMS_WALLET_CONSENT, hasSmsWalletConsent, recordSmsWalletConsent } from '../../../../lib/plus/plusClient';

import { DsDrawer } from '../DsDrawer';
import { SmsConsentPreview } from './ChannelPreviews';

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
 * The agreement is recorded in Plus (wording, time, device); nothing is switched on until Plus has stored it. Plus is
 * asked every time, so an agreement taken back in the admin panel is asked again; this device's memory is only used
 * when Plus cannot be reached. `ask()` resolves true once an agreement is in force.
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

  const forget = () => {
    try {
      window.localStorage.removeItem(storageKey(userId));
    } catch {
      // nothing to forget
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

  // the text of the very SMS being switched on, shown at the top of the sheet
  const [sample, setSample] = useState<string | undefined>();

  const ask = async (smsText?: string): Promise<boolean> => {
    // Plus decides: an agreement taken back in the admin panel must be asked again, even on a device that remembers it.
    const inForce = await hasSmsWalletConsent();
    if (inForce === true) {
      remember();
      return true;
    }
    if (inForce === false) forget();
    // Plus unreachable: trust what this device remembers rather than block the doctor.
    else if (agreed(userId)) return true;
    pending.current?.(false);
    setError('');
    setSample(smsText);
    setOpen(true);
    return new Promise(resolve => {
      pending.current = resolve;
    });
  };

  const sheet = (
    <SmsWalletConsentSheet
      open={open}
      saving={saving}
      error={error}
      sample={sample}
      onAgree={agree}
      onCancel={() => !saving && finish(false)}
    />
  );
  return { ask, sheet };
};

/**
 * The ask itself: first what they are switching on (a real appointment text), then one short question and one line on
 * who pays, then switch on or not now.
 * The words come from SMS_WALLET_CONSENT, the same text Plus records with the agreement.
 */
export const SmsWalletConsentSheet = ({
  open,
  saving = false,
  error = '',
  sample,
  onAgree,
  onCancel,
}: {
  open: boolean;
  saving?: boolean;
  error?: string;
  /** the text of the SMS being switched on; a doctor's appointment text when not given */
  sample?: string;
  onAgree: () => void;
  onCancel: () => void;
}) => (
  <DsDrawer open={open} onOpenChange={next => !next && onCancel()} title="هزینهٔ پیامک‌ها" description={SMS_WALLET_CONSENT.text}>
    <div className="flex flex-col items-center px-6 pb-5 pt-5 text-center">
      <SmsConsentPreview text={sample} />
      <h2 className="mt-6 text-[20px] font-bold leading-8 tracking-tight text-[#1c1c1e]">{SMS_WALLET_CONSENT.title}</h2>
      <p className="mt-2 max-w-[300px] text-[15px] leading-7 text-[#6e6e73] [text-wrap:balance]">{SMS_WALLET_CONSENT.text}</p>
      {error && (
        <p role="alert" className="mt-3 text-[13px] leading-5 text-[#d92d20]">
          {error}
        </p>
      )}
      <div className="mt-7 flex w-full flex-col gap-1">
        <Button block size="lg" loading={saving} disabled={saving} onClick={onAgree}>
          روشن شود
        </Button>
        <Button block size="lg" variant="text" onClick={onCancel}>
          فعلاً نه
        </Button>
      </div>
    </div>
  </DsDrawer>
);
