// Katibe payment served by the center's own panel (n8n is out of the chain).
//
// Two small contracts with the center panel (see booking-knowledge «Katibe Panel Direct Routes»):
//  1. The panel sends the patient to /factor/v3 with `server=s{id}` + a panel-signed `payload`.
//     With `server` the page prices and splits through the per-server apigw routes
//     (/v1/server/{id}/book-price, /v1/server/{id}/split), which land on that center's panel.
//     WITHOUT `server` (centers still on server 1) nothing changes: the old global routes are used.
//  2. When the booking was made on a partner (white-label) site, the payment page of the center panel
//     lives on another domain, so the app hands its own origin over (`site`) and the panel returns the
//     patient to it after paying.

const APIGW = 'https://apigw.paziresh24.com';

export interface FactorPaymentRoutes {
  priceUrl: string;
  priceParams: Record<string, string | undefined>;
  /** Wallet-split address (a browser navigation); also the return link of a wallet top-up. */
  splitUrl: string;
}

type Query = Record<string, string | string[] | undefined> | undefined;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** `s132` -> `132`. Server 1 belongs to another team and never uses panel-direct payment, so it is rejected too. */
export const parsePanelServerId = (raw: string | string[] | undefined): string | null => {
  const match = /^s([1-9]\d{0,5})$/.exec(String(first(raw) ?? ''));
  if (!match || match[1] === '1') return null;
  return match[1];
};

export const getFactorPaymentRoutes = (query: Query): FactorPaymentRoutes => {
  const bookId = first(query?.bookId);
  const centerId = first(query?.centerId);
  const serverId = parsePanelServerId(query?.server);
  const payload = first(query?.payload);

  if (serverId && payload) {
    const prefix = `${APIGW}/v1/server/${serverId}`;
    return {
      priceUrl: `${prefix}/book-price`,
      priceParams: { book_id: bookId, center_id: centerId, payload },
      splitUrl: `${prefix}/split?book_id=${encodeURIComponent(bookId ?? '')}&center_id=${encodeURIComponent(centerId ?? '')}&payload=${encodeURIComponent(payload)}`,
    };
  }

  return {
    priceUrl: `${APIGW}/v1/book-price`,
    priceParams: { book_id: bookId, center_id: centerId },
    splitUrl: `${APIGW}/payment/v1/split?book_id=${bookId}&center_id=${centerId}`,
  };
};

/**
 * On a partner site, tell the center panel which site the patient came from. Paziresh24.com (no partnerKey)
 * and anything that is not a parsable absolute URL are returned untouched.
 */
export const withPartnerSite = (redirectUrl: string, partnerKey: string | undefined, origin: string | undefined): string => {
  if (!partnerKey || !origin || !/^https:\/\//.test(origin)) return redirectUrl;
  // plain string append, not `new URL(...).toString()`: the URL parser would normalize the path, and a factor ref
  // (bcrypt text with `.` and `/`) can contain a `/./` segment that it would silently remove
  if (!/^https?:\/\/[^/?#]+/.test(redirectUrl)) return redirectUrl;
  if (/[?&]site=/.test(redirectUrl)) return redirectUrl;
  const hashAt = redirectUrl.indexOf('#');
  const base = hashAt === -1 ? redirectUrl : redirectUrl.slice(0, hashAt);
  const hash = hashAt === -1 ? '' : redirectUrl.slice(hashAt);
  return `${base}${base.includes('?') ? '&' : '?'}site=${encodeURIComponent(origin)}${hash}`;
};

/** True only for the panel-direct (Katibe) flow: a valid `server` and a `payload`. Everything else keeps the old behaviour. */
export const isPanelDirectPayment = (query: Query): boolean => !!parsePanelServerId(query?.server) && !!first(query?.payload);

/** A second click within this window after the first one is the same intent (the first is still creating the gateway link or splitting). */
export const RAPID_CLICK_WINDOW_MS = 8000;

export const isRapidRepeatClick = (now: number, lastClickAt: unknown, windowMs: number = RAPID_CLICK_WINDOW_MS): boolean =>
  typeof lastClickAt === 'number' && lastClickAt > 0 && now - lastClickAt < windowMs;

/** Shown when the wallet top-up link could not be created: the patient never reached the bank, so nothing was charged. */
export const KATIBE_GATEWAY_LINK_FAILED = 'ساخت لینک پرداخت انجام نشد. مبلغی از حساب شما کسر نشده است؛ لطفاً دوباره تلاش کنید.';
