/**
 * The sort names come from the search API (`order_items`). The price sort reads «به‌صرفه‌ترین ویزیت آنلاین» on the site
 * (owner 2026-11-16) instead of the API's «ارزان‌ترین ویزیت آنلاین». Text only: the sort key and its order are the API's.
 */
export const PRICE_SORT_KEY = 'clinic_doctor_price';
export const PRICE_SORT_LABEL = 'به‌صرفه‌ترین ویزیت آنلاین';

export function sortLabels<T extends Record<string, unknown>>(orderItems: T): T {
  if (!orderItems || typeof orderItems[PRICE_SORT_KEY] !== 'string') return orderItems;
  return { ...orderItems, [PRICE_SORT_KEY]: PRICE_SORT_LABEL };
}
