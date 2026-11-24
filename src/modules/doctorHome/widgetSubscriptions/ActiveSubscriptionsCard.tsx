import classNames from '@/common/utils/classNames';
import { useHamdastAppCatalog } from '@/modules/hamdast/apis/appList';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { WidgetAppIcon } from '../components/feedWidgets/widgetListRow';
import { DsCard, DsSectionHeader, ds } from '../designSystem';
import { dsFocusRing } from '../utils/a11y';
import { sendDoctorHomeEvent } from '../utils/analytics';
import { subscriptionStatusLine, useMyWidgetSubscriptions, type MyWidgetSubscription } from './api';
import { useWidgetSubscriptionCancelStore } from './cancelStore';

/** The widgets the doctor had when they closed the section; it stays closed until a new one starts renewing. */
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

/** One row, laid out like every other doctor-home list row: icon at the start, two lines, the action at the end. */
export const SubscriptionRow = ({
  sub,
  icon,
  isLast,
  onCancel,
}: {
  sub: MyWidgetSubscription;
  icon?: ReactNode;
  isLast?: boolean;
  onCancel: (sub: MyWidgetSubscription) => void;
}) => (
  <div className={classNames('flex items-center gap-3', ds.layout.rowPaddingWide, !isLast && 'border-b border-slate-100')}>
    <span className={classNames('h-10 w-10 shrink-0 overflow-hidden', ds.icon.containerAction, ds.radius.inner)}>{icon}</span>
    <span className="min-w-0 flex-1">
      <p className={classNames(ds.type.cardTitle, 'line-clamp-1')}>{sub.app_name}</p>
      <p className={classNames(ds.type.caption, 'mt-0.5 line-clamp-1')}>{subscriptionStatusLine(sub)}</p>
    </span>
    <button
      type="button"
      onClick={() => onCancel(sub)}
      className={classNames('shrink-0 text-xs font-semibold text-red-600', dsFocusRing)}
    >
      لغو اشتراک
    </button>
  </div>
);

/**
 * Doctor home: the widgets the doctor pays for that renew by themselves, with a way out of each. Built like the other
 * sections (title above the card, its one action as the text link on the title line): «بستن» hides the whole section
 * on this phone, until a widget that was not there at closing starts renewing. Nothing shows without such a subscription.
 */
export const ActiveSubscriptionsCard = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  const { data } = useMyWidgetSubscriptions({ enabled: !!userId });
  const renewing = useMemo(() => (data ?? []).filter(sub => sub.auto_renew), [data]);
  const { data: apps } = useHamdastAppCatalog({ enabled: renewing.length > 0 });
  const ask = useWidgetSubscriptionCancelStore(state => state.ask);
  const [closedFor, setClosedFor] = useState<string[] | null>(null);
  useEffect(() => setClosedFor(readClosed()), []);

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

  return (
    <section dir="rtl" aria-label="اشتراک‌های فعال" data-preview="doctor-home-widget-subscriptions">
      <DsSectionHeader
        title="اشتراک‌های فعال"
        subtitle={`${renewing.length.toLocaleString('fa-IR')} ابزارک با تمدید خودکار`}
        onPress={close}
        linkLabel="بستن"
        linkAriaLabel="بستن اشتراک‌های فعال"
      />
      <DsCard padding="none" className="overflow-hidden">
        {renewing.map((sub, index) => {
          const app = apps?.find(item => item.app_key === sub.app_key);
          return (
            <SubscriptionRow
              key={sub.app_key}
              sub={sub}
              icon={app ? <WidgetAppIcon app={app} size="compact" /> : null}
              isLast={index === renewing.length - 1}
              onCancel={ask}
            />
          );
        })}
      </DsCard>
    </section>
  );
};
