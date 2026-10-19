/**
 * What patients see as the product's name. «جاباز» is the internal code name only and is never shown;
 * change the shown name here.
 */
export const JABAZ_NAME = 'صف ثبت نوبت';

/**
 * Real payment through Hamdast billing (see ./billing.ts). Both empty = the prototype's instant purchase.
 * Set them to the queue app's key and its one-month plan key once the app exists on Hamdast.
 */
export const JABAZ_HAMDAST_APP_KEY = '';

/**
 * The booking-queue service (repo `booking-queue`), e.g. 'https://booking-queue.paziresh24.com'. Empty =
 * the queue lives on this device only (prototype). See ./api.ts.
 */
export const JABAZ_API_URL = '';
export const JABAZ_HAMDAST_PLAN_KEY = '';

/** Monthly subscription price (toman). With real billing the plan's own price is shown instead. */
export const JABAZ_PRICE_TOMAN = 49_000;

/** Length of one subscription. */
export const JABAZ_SUBSCRIPTION_DAYS = 30;

/** How long a released appointment is held for the patient before it passes to the next person in line. */
export const JABAZ_HOLD_MINUTES = 20;

/** People already waiting before the patient joins, until the service reports the real number. */
export const JABAZ_QUEUE_AHEAD = 12;

/** Same support channel the booking receipt opens. */
export const JABAZ_SUPPORT_URL = 'https://support.paziresh24.com/chats/new?department=3';

export const JABAZ_ROUTES = {
  checkout: '/booking-queue/checkout/',
  receipt: '/booking-queue/receipt/',
  myTurns: '/patient/appointments/',
} as const;

export const faNumber = (value: number) => value.toLocaleString('fa-IR');
/** «۴۹,۰۰۰» — the comma grouping used across the booking pages. */
export const faPrice = (value: number) => value.toLocaleString('fa-IR').replace(/٬/g, ',');
