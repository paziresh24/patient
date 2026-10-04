import Button from '@/common/components/atom/button/button';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text/text';
import { useCallback, useEffect, useRef, useState } from 'react';

const fetchIsIran = async (): Promise<boolean | null> => {
  try {
    const res = await fetch('/api/network/region/', { cache: 'no-store' });
    return (await res.json())?.isIran ?? null;
  } catch {
    return null;
  }
};

/**
 * Bank gateways reject non-Iranian IPs, so a foreign IP at checkout means the VPN is
 * almost certainly on. Before payment, show a one-time hint asking to turn it off.
 * Unknown region (IPv6, errors) never blocks payment.
 */
export const useVpnPaymentHint = () => {
  const [isIran, setIsIran] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const shown = useRef(false);
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    fetchIsIran().then(setIsIran);
  }, []);

  const guard = useCallback(
    (proceed: () => void) => {
      if (isIran !== false || shown.current) return proceed();
      shown.current = true;
      pending.current = proceed;
      setOpen(true);
    },
    [isIran],
  );

  const continuePayment = () => {
    setOpen(false);
    const proceed = pending.current;
    pending.current = null;
    proceed?.();
  };

  const sheet = (
    <Modal name="vpn-hint" bindHistory={false} isOpen={open} onClose={() => setOpen(false)} title="فیلترشکن خود را خاموش کنید" bodyClassName="!p-5">
      <div className="flex flex-col gap-5">
        <Text className="text-slate-600">
          به نظر می‌رسد فیلترشکن (VPN) شما روشن است. درگاه‌های بانکی با فیلترشکن باز نمی‌شوند؛ لطفاً قبل از پرداخت آن را خاموش کنید.
        </Text>
        <Button onClick={continuePayment}>خاموش کردم، ادامهٔ پرداخت</Button>
      </div>
    </Modal>
  );

  return { guard, sheet };
};
