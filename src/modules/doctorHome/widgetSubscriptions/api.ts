import { useQuery } from '@tanstack/react-query';
import axios from 'axios';

/**
 * hamdast-payments through the same public path the subscribe flow uses: the Hamdast nginx sends
 * /api/v1/apps/<key>/billing/… to /v1/hamdast/apps/<key>/… (session cookie). The list is not per widget,
 * so any key will do there.
 */
export const HAMDAST_BILLING_URL = 'https://hamdast.paziresh24.com/api/v1/apps';

export interface MyWidgetSubscription {
  app_key: string;
  app_name: string;
  subscription_id: string;
  plan_title: string | null;
  /** rial */
  plan_amount: number | null;
  interval: string | null;
  is_trial: boolean;
  subscription_at: string | null;
  ending_at: string | null;
  auto_renew: boolean;
  /** amount in rial; `until` = last moment the money can still come back */
  refund: { eligible: boolean; amount: number | null; until: string | null };
}

export interface CancelWidgetSubscriptionResult {
  app_key: string;
  canceled: boolean;
  refunded: boolean;
  refund_amount: number | null;
}

export const MY_WIDGET_SUBSCRIPTIONS_KEY = ['my-widget-subscriptions'] as const;

export const fetchMyWidgetSubscriptions = async (): Promise<MyWidgetSubscription[]> => {
  const { data } = await axios.get<{ items: MyWidgetSubscription[] }>(`${HAMDAST_BILLING_URL}/all/billing/my-subscriptions`, {
    withCredentials: true,
  });
  return Array.isArray(data?.items) ? data.items : [];
};

export const cancelMyWidgetSubscription = async (appKey: string): Promise<CancelWidgetSubscriptionResult> => {
  const { data } = await axios.post<CancelWidgetSubscriptionResult>(
    `${HAMDAST_BILLING_URL}/${encodeURIComponent(appKey)}/billing/subscriptions/cancel`,
    {},
    { withCredentials: true },
  );
  return data;
};

/** One request shared by the home card, the widget list and each widget's page. */
export const useMyWidgetSubscriptions = (options?: { enabled?: boolean }) =>
  useQuery(MY_WIDGET_SUBSCRIPTIONS_KEY, fetchMyWidgetSubscriptions, {
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

export const subscriptionOf = (items: MyWidgetSubscription[] | undefined, appKey: string) =>
  items?.find(item => item.app_key === appKey) ?? null;

const tomanFormat = new Intl.NumberFormat('fa-IR');

/** rial → «۱۲۰٬۰۰۰ تومان» */
export const formatToman = (rial: number) => `${tomanFormat.format(Math.round(rial / 10))} تومان`;

/** «۳۰ آذر». ending_at is the end of the paid day in UTC (23:59:59.999Z), so read the day in UTC — in Tehran it is already the next morning. */
export const formatEndDay = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);
};

/** One short status line: «تمدید خودکار · ۳۰ آذر» or «تا ۳۰ آذر». */
export const subscriptionStatusLine = (sub: MyWidgetSubscription) => {
  const day = formatEndDay(sub.ending_at);
  if (sub.auto_renew) return day ? `تمدید خودکار در ${day}` : 'تمدید خودکار روشن';
  return day ? `اشتراک تا ${day}` : 'اشتراک فعال';
};
