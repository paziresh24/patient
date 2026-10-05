import Button from '@/common/components/atom/button/button';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text/text';
import { useEffect, useRef, useState } from 'react';

const fetchIsIran = async (): Promise<boolean | null> => {
  try {
    // Called from the browser so the gateway sees the user's own (VPN) IP.
    const res = await fetch('https://apigw.paziresh24.com/ipwho/', { cache: 'no-store' });
    const data = await res.json();
    return data?.success && data?.country_code ? data.country_code === 'IR' : null;
  } catch {
    return null;
  }
};

/**
 * Bank gateways reject non-Iranian IPs, so a foreign IP at checkout means the VPN is
 * almost certainly on. Right before going to the gateway, show a one-time hint asking
 * to turn it off. Unknown region (lookup failed or slow) never blocks payment.
 *
 * `guard(proceed)` resolves after `proceed` ran, or without running it when the user
 * dismissed the sheet (so callers' pending/loading state can always be cleared).
 */
export const useVpnPaymentHint = () => {
  const [open, setOpen] = useState(false);
  const isIran = useRef<boolean | null>(null);
  const shown = useRef(false);
  const pending = useRef<{ proceed: () => unknown; resolve: () => void } | null>(null);

  useEffect(() => {
    fetchIsIran().then(v => (isIran.current = v));
  }, []);

  // Never waits on the lookup: if it hasn't answered yet, the click proceeds immediately.
  const guard = async (proceed: () => unknown) => {
    if (isIran.current !== false || shown.current) return void (await proceed());
    shown.current = true;
    return new Promise<void>(resolve => {
      pending.current = { proceed, resolve };
      setOpen(true);
    });
  };

  const settle = async (run: boolean) => {
    setOpen(false);
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    try {
      if (run) await p.proceed();
    } finally {
      p.resolve();
    }
  };

  const sheet = (
    <Modal name="vpn-hint" bindHistory={false} isOpen={open} onClose={() => settle(false)} title="فیلترشکن خود را خاموش کنید" bodyClassName="!p-5">
      <div className="flex flex-col gap-5">
        <Text className="text-slate-600">
          به نظر می‌رسد فیلترشکن (VPN) شما روشن است. درگاه‌های بانکی با فیلترشکن باز نمی‌شوند؛ لطفاً قبل از پرداخت آن را خاموش کنید.
        </Text>
        <Button onClick={() => settle(true)}>خاموش کردم، ادامهٔ پرداخت</Button>
      </div>
    </Modal>
  );

  return { guard, sheet };
};
