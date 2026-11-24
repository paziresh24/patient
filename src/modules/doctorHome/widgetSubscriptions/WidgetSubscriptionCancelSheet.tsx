import classNames from '@/common/utils/classNames';
import { useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { DsDrawer } from '../components/DsDrawer';
import { DsButton } from '../designSystem';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { sendDoctorHomeEvent } from '../utils/analytics';
import { MY_WIDGET_SUBSCRIPTIONS_KEY, cancelMyWidgetSubscription, formatToman, type MyWidgetSubscription } from './api';
import { useWidgetSubscriptionCancelStore } from './cancelStore';

/** What cancelling does for this subscription, in the words the sheet shows. */
export const cancelCopy = (sub: MyWidgetSubscription) => {
  if (sub.is_trial) {
    return 'اشتراک آزمایشی همین حالا بسته می‌شود و دیگر تمدید نمی‌شود.';
  }
  if (sub.refund.eligible) {
    const amount = sub.refund.amount ? formatToman(sub.refund.amount) : 'مبلغی که پرداخت کرده‌اید';
    return `${amount} کامل برمی‌گردد و اشتراک همین حالا بسته می‌شود.`;
  }
  return 'اشتراک همین حالا بسته می‌شود و دیگر تمدید نمی‌شود. از خریدتان بیش از ۱۵ روز گذشته، برای همین مبلغی برنمی‌گردد.';
};

const errorMessage = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { error?: { message?: string } } | undefined)?.error?.message;
    if (message && /[؀-ۿ]/.test(message)) return message;
  }
  return 'لغو اشتراک انجام نشد؛ دوباره امتحان کنید.';
};

/** The one confirm sheet for cancelling a widget subscription, mounted once for the whole doctor home. */
export const WidgetSubscriptionCancelSheet = () => {
  const target = useWidgetSubscriptionCancelStore(state => state.target);
  const close = useWidgetSubscriptionCancelStore(state => state.close);
  const userId = useUserInfoStore(state => state.info?.id);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    if (!target || busy) return;
    setBusy(true);
    sendDoctorHomeEvent(userId, 'widget_subscription_cancel', { app_key: target.app_key, refund: target.refund.eligible });
    try {
      const result = await cancelMyWidgetSubscription(target.app_key);
      toast.success(result.refunded ? 'اشتراک لغو شد و مبلغ برمی‌گردد.' : 'اشتراک لغو شد.');
      close();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
      void queryClient.invalidateQueries(MY_WIDGET_SUBSCRIPTIONS_KEY);
      // the server also takes the app's widget off the profile, so the widget lists must reload
      void queryClient.invalidateQueries(['getWidgets']);
    }
  };

  return (
    <DsDrawer
      level={3}
      open={!!target}
      onOpenChange={open => {
        if (!open && !busy) close();
      }}
      title={target ? `اشتراک ${target.app_name} لغو شود؟` : ''}
    >
      {target ? (
        <div dir="rtl" data-preview="widget-subscription-cancel" className="px-4 pb-4">
          <h3 aria-hidden className="text-base font-bold text-slate-800">{`اشتراک ${target.app_name} لغو شود؟`}</h3>
          <p className="mt-2 text-sm leading-6 text-slate-600">{cancelCopy(target)}</p>
          <div className="mt-4 flex gap-2">
            <DsButton
              variant="primary"
              className={classNames('h-11 flex-1 !border-red-500 !bg-red-500 hover:!bg-red-600', busy && 'pointer-events-none opacity-60')}
              onClick={confirm}
            >
              {busy ? 'در حال لغو…' : 'لغو اشتراک'}
            </DsButton>
            <DsButton variant="secondary" className="h-11 flex-1" onClick={() => !busy && close()}>
              انصراف
            </DsButton>
          </div>
        </div>
      ) : null}
    </DsDrawer>
  );
};
