import Button from '@/common/components/atom/button/button';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text/text';
import { useEffect, useRef, useState } from 'react';

// Max wait for the region lookup when the user clicks before it resolves.
const REGION_WAIT_MS = 1500;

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
  const region = useRef<Promise<boolean | null>>();
  const shown = useRef(false);
  const pending = useRef<{ proceed: () => unknown; resolve: () => void } | null>(null);

  useEffect(() => {
    region.current = fetchIsIran();
  }, []);

  const guard = async (proceed: () => unknown) => {
    if (shown.current) return void (await proceed());
    const timeout = new Promise<null>(r => setTimeout(() => r(null), REGION_WAIT_MS));
    const isIran = await Promise.race([region.current ?? Promise.resolve(null), timeout]);
    if (isIran !== false || shown.current) return void (await proceed());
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
