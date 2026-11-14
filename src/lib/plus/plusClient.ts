import getConfig from "next/config";
import { resolveApiGatewayPath } from "@/common/utils/apiGatewayBaseUrl";

type PlusSdk = {
  init: (config: {
    baseUrl: string;
    getUserId: () => string | Promise<string | null>;
    getUserName?: () => string | undefined;
    mode?: string;
    paymentReturnUrl?: string;
    paywall?: { usageNote?: string; showPrice?: boolean };
  }) => void;
  resumeIfNeeded: () => Promise<unknown>;
};

declare global {
  interface Window {
    plus?: PlusSdk;
  }
}

const PLUS_BASE_URL =
  process.env.NEXT_PUBLIC_PLUS_API_BASE?.trim() || "https://plus.paziresh24.com";

const PLUS_SDK_URL =
  process.env.NEXT_PUBLIC_PLUS_SDK_URL?.trim() ||
  `${PLUS_BASE_URL.replace(/\/$/, "")}/sdk/plus.js?v=sheet-55-free-promo`;

function resolveAuthMeUrl(): string {
  const { publicRuntimeConfig } = getConfig() ?? {};
  return resolveApiGatewayPath("/v1/auth/me", publicRuntimeConfig?.API_GATEWAY_BASE_URL);
}

let sdkLoadPromise: Promise<PlusSdk> | null = null;
let initPromise: Promise<PlusSdk> | null = null;

async function loadPlusSdk(): Promise<PlusSdk> {
  if (typeof window === "undefined") {
    throw new Error("Plus SDK is browser-only");
  }
  if (window.plus) return window.plus;
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise<PlusSdk>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-plus-sdk="true"]'
    );
    if (existing) {
      existing.addEventListener("load", () => {
        if (window.plus) resolve(window.plus);
        else reject(new Error("Plus SDK loaded without window.plus"));
      });
      existing.addEventListener("error", () =>
        reject(new Error("Failed to load Plus SDK"))
      );
      return;
    }

    const script = document.createElement("script");
    script.src = PLUS_SDK_URL;
    script.async = true;
    script.dataset.plusSdk = "true";
    script.onload = () => {
      if (window.plus) resolve(window.plus);
      else reject(new Error("Plus SDK loaded without window.plus"));
    };
    script.onerror = () => reject(new Error("Failed to load Plus SDK"));
    document.head.appendChild(script);
  }).catch(error => {
    sdkLoadPromise = null;
    throw error;
  });

  return sdkLoadPromise;
}

/**
 * The user id in an apigw `/v1/auth/me` answer. The real shape is `{ users: [{ id, ... }] }`; the flat shapes are
 * kept for older gateways. Without the `users[0]` case every doctor looked logged out to Plus.
 */
export function userIdFromAuthMe(payload: any): string | null {
  const id = payload?.users?.[0]?.id ?? payload?.id ?? payload?.user_id ?? payload?.user?.id ?? null;
  return id == null || id === "" ? null : String(id);
}

async function resolveUserId(): Promise<string | null> {
  try {
    const response = await fetch(resolveAuthMeUrl(), {
      credentials: "include",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) return null;
    return userIdFromAuthMe(await response.json());
  } catch {
    return null;
  }
}

/** Always load the script so iframe children can detect a Plus-capable parent. */
export async function ensurePlusSdkLoaded(): Promise<PlusSdk> {
  return loadPlusSdk();
}

/**
 * Init as early as possible (not only after zustand isLogin).
 * Host-query must succeed before Nelson's first upgrade click.
 */
export async function ensurePlusHostReady(): Promise<PlusSdk> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const sdk = await loadPlusSdk();
    const base = PLUS_BASE_URL.replace(/\/$/, "");
    sdk.init({
      baseUrl: base,
      mode: "live",
      paymentReturnUrl: `${base}/payment/return`,
      getUserId: resolveUserId,
      // The paywall names the SMS gift credit and, for now, no subscription price.
      paywall: { usageNote: SMS_GIFT_LINE, showPrice: false },
    });
    try {
      await sdk.resumeIfNeeded();
    } catch {
      /* ignore resume errors on boot */
    }
    return sdk;
  })().catch(error => {
    initPromise = null;
    throw error;
  });

  return initPromise;
}

type PlusGateSdk = PlusSdk & {
  getStatus?: () => Promise<{ active?: boolean }>;
  openPaywall?: () => Promise<unknown>;
};

/** Same gate as Nelson's requireUpgrade: true when Plus is active, else opens the paywall first. */
export async function requirePlusUpgrade(): Promise<boolean> {
  const plus = (await ensurePlusHostReady()) as PlusGateSdk;
  if (!plus.getStatus || !plus.openPaywall) return true;
  try {
    if ((await plus.getStatus()).active) return true;
  } catch {
    /* fall through to the paywall */
  }
  await plus.openPaywall();
  return Boolean((await plus.getStatus()).active);
}

/**
 * Takes Pro right away, without the SDK's own paywall: during the gift period the SDK hands out the subscription in
 * one call; after it, the SDK shows its invoice sheet. True once Pro is active.
 */
export async function activatePlus(): Promise<boolean> {
  const plus = (await ensurePlusHostReady()) as PlusGateSdk & { startCheckout?: () => Promise<unknown> };
  if (!plus.startCheckout || !plus.getStatus) return requirePlusUpgrade();
  await plus.startCheckout();
  return Boolean((await plus.getStatus()).active);
}

/** Appointment SMS: pay as you go, per message, apart from the Pro subscription. */
export const SMS_PRICE_TOMAN = 150;
/** What doctors are told about SMS cost for now: a gift credit, not the per-message price. */
export const SMS_GIFT_CREDIT_TOMAN = 200_000;
export const SMS_GIFT_LINE = '۲۰۰ هزار تومان شارژ رایگان پیامک';

export type MyPlusSubscription = {
  active: boolean;
  /** null when this account never had Plus. */
  subscription: {
    id: string;
    /** active | ended | deactivated | refunded */
    state: 'active' | 'ended' | 'deactivated' | 'refunded';
    free: boolean;
    months: number | null;
    paid_amount: number | null;
    /** unix seconds */
    started: number;
    ends: number;
    remaining_days: number;
    auto_renew: boolean;
    receipt_id: string | null;
  } | null;
  features: Array<{ title: string; description: string }>;
  /** End (unix seconds) of the free period while it runs, else null — decides «فعال‌سازی رایگان» vs «دریافت اشتراک». */
  promo_until?: number | null;
  /** Catalog prices (toman), cheapest first — what Pro costs once the free period is over. */
  plans?: Array<{ months: number; amount: number }>;
  /** Toman of the SMS gift credit already spent; null/absent while no source reports it. */
  sms_used_toman?: number | null;
  /** The account Plus answered for (from the session cookie); `/v1/me/plus` only. */
  user_id?: string;
};

/** The old path: the SDK finds the customer, then the product, then the subscription and plans, one after another. */
async function fetchMyPlusSubscriptionViaSdk(): Promise<MyPlusSubscription | null> {
  try {
    const sdk = (await ensurePlusHostReady()) as PlusSdk & {
      getStatus?: () => Promise<{ active?: boolean; customerId?: string }>;
      getProduct?: () => Promise<{ id: string; metadata?: Record<string, string> }>;
      getPlans?: () => Promise<Array<{ months: number; amount: number }>>;
    };
    if (!sdk.getStatus || !sdk.getProduct) return null;
    const [status, product] = await Promise.all([sdk.getStatus(), sdk.getProduct()]);
    if (!status.customerId) return null;
    const base = PLUS_BASE_URL.replace(/\/$/, '');
    const [response, allPlans] = await Promise.all([
      fetch(
        `${base}/v1/subscriptions/mine?customer=${encodeURIComponent(status.customerId)}&product=${encodeURIComponent(product.id)}`,
        { credentials: 'include', headers: { Accept: 'application/json' } },
      ),
      sdk.getPlans ? sdk.getPlans().catch(() => []) : Promise.resolve([]),
    ]);
    if (!response.ok) return null;
    const data = (await response.json()) as MyPlusSubscription;
    if (!data || typeof data.active !== 'boolean') return null;
    const until = Number(product.metadata?.free_until);
    const plans = (allPlans || [])
      .filter(plan => plan.amount > 0)
      .map(plan => ({ months: plan.months, amount: plan.amount }))
      .sort((a, b) => a.months - b.months);
    return { ...data, promo_until: until && until > Date.now() / 1000 ? until : null, plans };
  } catch {
    return null;
  }
}

/**
 * The doctor's own Pro (Plus) subscription for the settings row and page. Also answers for someone with none, so the
 * menu can invite them (the page then shows what Pro includes and an activate button). Null only when the account is
 * logged out or Plus can't be reached — the row is then simply not shown.
 *
 * One request: Plus knows the doctor from the session cookie (`/v1/me/plus`), no SDK needed. Only a Plus that does
 * not have that address yet (404) falls back to the SDK chain.
 */
export async function fetchMyPlusSubscription(): Promise<MyPlusSubscription | null> {
  try {
    const response = await fetch(`${PLUS_BASE_URL.replace(/\/$/, '')}/v1/me/plus`, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (response.status === 404) return fetchMyPlusSubscriptionViaSdk();
    if (!response.ok) return null;
    const data = (await response.json()) as MyPlusSubscription;
    if (!data || typeof data.active !== 'boolean') return null;
    return { ...data, promo_until: data.promo_until ?? null, plans: data.plans ?? [] };
  } catch {
    return null;
  }
}

const cacheKey = (userId: string | number) => `p24-plus:${userId}`;

/**
 * The last answer Plus gave for this doctor, kept on the device so the Pro badge shows the moment a page opens; the
 * query refreshes it right after. A subscription whose end has passed reads as not active even before that refresh.
 */
export function readCachedPlusSubscription(
  userId: string | number | undefined,
): { data: MyPlusSubscription; at: number } | undefined {
  if (!userId || typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as { data?: MyPlusSubscription; at?: number };
    if (!saved?.data || typeof saved.data.active !== 'boolean' || typeof saved.at !== 'number') return undefined;
    const ends = saved.data.subscription?.ends;
    const data = saved.data.active && ends && ends * 1000 < Date.now() ? { ...saved.data, active: false } : saved.data;
    return { data, at: saved.at };
  } catch {
    return undefined;
  }
}

export function writeCachedPlusSubscription(userId: string | number | undefined, data: MyPlusSubscription | null) {
  if (!userId || !data || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify({ data, at: Date.now() }));
  } catch {
    /* storage full or blocked: the badge just waits for Plus */
  }
}

/**
 * The wording the doctor agrees to before any automatic SMS. The sheet shows exactly these lines, and the same lines,
 * joined, are stored with the agreement in Plus, so what was shown and what was recorded cannot drift apart.
 */
export const SMS_WALLET_CONSENT = {
  title: 'پیامک خودکار نوبت روشن شود؟',
  text: 'هزینهٔ هر پیامک از کیف پول‌تان برداشته می‌شود و هر وقت بخواهید خاموشش می‌کنید',
} as const;
export const SMS_WALLET_CONSENT_TEXT = `${SMS_WALLET_CONSENT.title} ${SMS_WALLET_CONSENT.text}`;

const consentUrl = (path: string) => `${PLUS_BASE_URL.replace(/\/$/, '')}${path}`;

/**
 * Whether this account has an agreement in force to pay its SMS from the wallet, as Plus records it (an agreement
 * taken back from the admin panel is not in force). Null when Plus could not be asked.
 */
export async function hasSmsWalletConsent(): Promise<boolean | null> {
  try {
    const response = await fetch(consentUrl('/v1/consents/mine?kind=sms_wallet_charge'), {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { consent?: unknown };
    return !!data?.consent;
  } catch {
    return null;
  }
}

/** Records the agreement in Plus with the exact wording shown; true only once Plus has stored it. */
export async function recordSmsWalletConsent(): Promise<boolean> {
  try {
    const response = await fetch(consentUrl('/v1/consents'), {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'sms_wallet_charge', text: SMS_WALLET_CONSENT_TEXT }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
