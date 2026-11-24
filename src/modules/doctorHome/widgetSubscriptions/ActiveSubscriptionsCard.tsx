import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { ChevronDown, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DsCollapsible } from '../components/dsCollapsible';
import { DsCard, ds } from '../designSystem';
import { dsFocusRing } from '../utils/a11y';
import { sendDoctorHomeEvent } from '../utils/analytics';
import { subscriptionStatusLine, useMyWidgetSubscriptions, type MyWidgetSubscription } from './api';
import { useWidgetSubscriptionCancelStore } from './cancelStore';

const COLLAPSED_KEY = 'p24-widget-subscriptions-collapsed';
/** The widgets the doctor had when they closed the card; it stays closed until a new one starts renewing. */
const CLOSED_KEY = 'p24-widget-subscriptions-closed';

const readClosed = (): string[] | null => {
  try {
    const raw = window.localStorage.getItem(CLOSED_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.map(String) : null;
  } catch {
    return null;
  }
};

const readCollapsed = () => {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
};

export const SubscriptionRow = ({
  sub,
  isFirst,
  onCancel,
}: {
  sub: MyWidgetSubscription;
  isFirst?: boolean;
  onCancel: (sub: MyWidgetSubscription) => void;
}) => (
  <div className={classNames('flex items-center gap-3', ds.layout.rowPaddingWide, !isFirst && 'border-t border-slate-100')}>
    <span className="min-w-0 flex-1">
      <p className={classNames(ds.type.cardTitleSemibold, 'line-clamp-1')}>{sub.app_name}</p>
      <p className={classNames(ds.type.caption, 'mt-0.5 line-clamp-1')}>{subscriptionStatusLine(sub)}</p>
    </span>
    <button
      type="button"
      onClick={() => onCancel(sub)}
      className={classNames('shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-red-600 active:bg-red-50', dsFocusRing)}
    >
      لغو اشتراک
    </button>
  </div>
);

/**
 * Doctor home: the widgets the doctor pays for that renew by themselves, kept in sight with a way out of each.
 * The doctor can fold it to its header, or close it altogether (×); both are remembered on this phone. A closed card
 * comes back only when a widget that was not there at closing starts renewing. Nothing shows without such a subscription.
 */
export const ActiveSubscriptionsCard = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  const { data } = useMyWidgetSubscriptions({ enabled: !!userId });
  const ask = useWidgetSubscriptionCancelStore(state => state.ask);
  const [collapsed, setCollapsed] = useState(false);
  const [closedFor, setClosedFor] = useState<string[] | null>(null);
  useEffect(() => {
    setCollapsed(readCollapsed());
    setClosedFor(readClosed());
  }, []);

  const renewing = (data ?? []).filter(sub => sub.auto_renew);
  if (renewing.length === 0) return null;
  if (closedFor && renewing.every(sub => closedFor.includes(sub.app_key))) return null;

  const close = () => {
    const keys = renewing.map(sub => sub.app_key);
    setClosedFor(keys);
    sendDoctorHomeEvent(userId, 'widget_subscriptions_close', { count: keys.length });
    try {
      window.localStorage.setItem(CLOSED_KEY, JSON.stringify(keys));
    } catch {
      // private mode: closed only for now
    }
  };

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    sendDoctorHomeEvent(userId, 'widget_subscriptions_toggle', { collapsed: next });
    try {
      window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // private mode: folds only for now
    }
  };

  return (
    <section dir="rtl" aria-label="اشتراک‌های فعال" data-preview="doctor-home-widget-subscriptions">
      <DsCard padding="none" className="relative overflow-hidden">
        {/* × sits in the card's corner, the same place and size as on the widget promo card of this page */}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-controls="widget-subscriptions-list"
          className={classNames('flex w-full items-center text-start pe-11', ds.layout.rowPaddingWide, dsFocusRing)}
        >
          <span className="min-w-0">
            <span className="flex items-center gap-1">
              <span className={ds.type.cardTitle}>اشتراک‌های فعال</span>
              <ChevronDown
                size={16}
                aria-hidden
                className={classNames('shrink-0 text-slate-400 transition-transform duration-200', !collapsed && 'rotate-180')}
              />
            </span>
            <span className={classNames(ds.type.caption, 'mt-0.5 block')}>
              {`${renewing.length.toLocaleString('fa-IR')} ابزارک با تمدید خودکار`}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={close}
          aria-label="بستن"
          className={classNames('absolute end-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 active:bg-slate-100', dsFocusRing)}
        >
          <X size={16} aria-hidden />
        </button>
        <DsCollapsible open={!collapsed} id="widget-subscriptions-list">
          {renewing.map(sub => (
            <SubscriptionRow key={sub.app_key} sub={sub} onCancel={ask} />
          ))}
        </DsCollapsible>
      </DsCard>
    </section>
  );
};
