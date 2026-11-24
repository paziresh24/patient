import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { ds } from '../designSystem';
import { dsFocusRing } from '../utils/a11y';
import { subscriptionOf, subscriptionStatusLine, useMyWidgetSubscriptions } from './api';
import { useWidgetSubscriptionCancelStore } from './cancelStore';

/** Top of a widget's own page: its subscription in one line, with the way to cancel it. Hidden without one. */
export const WidgetSubscriptionBar = ({ appKey }: { appKey: string }) => {
  const userId = useUserInfoStore(state => state.info?.id);
  const { data } = useMyWidgetSubscriptions({ enabled: !!userId && !!appKey });
  const ask = useWidgetSubscriptionCancelStore(state => state.ask);
  const sub = subscriptionOf(data, appKey);
  if (!sub) return null;

  return (
    <div
      dir="rtl"
      data-preview="widget-subscription-bar"
      className="flex shrink-0 items-center gap-3 border-b border-slate-100 bg-white px-4 py-2"
    >
      <p className={classNames(ds.type.caption, 'min-w-0 flex-1 line-clamp-1')}>{subscriptionStatusLine(sub)}</p>
      <button
        type="button"
        onClick={() => ask(sub)}
        className={classNames('shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-red-600 active:bg-red-50', dsFocusRing)}
      >
        لغو اشتراک
      </button>
    </div>
  );
};
