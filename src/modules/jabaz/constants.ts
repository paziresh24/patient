/**
 * What patients see as the product's name. «جاباز» is the internal code name only and is never shown;
 * change the shown name here.
 */
export const JABAZ_NAME = 'صف ثبت نوبت';

/**
 * Real payment through Paziresh24 Plus (see ./billing.ts): the queue's product on plus.paziresh24.com.
 * Empty = the prototype's instant purchase.
 */
export const JABAZ_PLUS_PRODUCT = 'patient_plus';

/**
 * The booking-queue service (repo Mohammadi/mohre, https://mohre.p24cloud.ir), reached through this site's
 * own origin (next.config.js rewrite) so the login cookie goes along. Empty = the queue lives on this device
 * only (prototype). See ./api.ts.
 */
export const JABAZ_API_URL = '/booking-queue/api';

/**
 * The appointment-odds service's widget (repo Mohammadi/appointment-odds, https://appointment-odds.p24cloud.ir),
 * through this site's own origin (next.config.js rewrite). It gives the line above the queue box (./demand.ts).
 * Trailing slash: the site has trailingSlash:true.
 */
export const JABAZ_ODDS_URL = '/booking-queue/odds/widget/';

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
