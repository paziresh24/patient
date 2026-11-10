/**
 * محمد 2026-11-10: «برای همه تلفنی رو نشون می‌دیم … بعضی پزشکان تلفنی رو ارائه نمی‌دن … متنی همیشه هست … برای تلفنی از راه‌هایی
 * می‌تونی بفهمی؛ توی پروفایل … باکسِ ویزیت آنلاین».
 *
 * پروفایل کانال‌ها را از `onlineVisit.channels` می‌خواند (روی سایت دیده شد: دکتر آرش امیری `["whatsapp","secure_call"]`، دکتر
 * خلعتبری بی `secure_call`)؛ همان داده در drprofile `GET /api/doctors/<slug>/online-channels` است (همانی که فاکتور می‌خواند).
 * خروجیِ جستجو کانال ندارد. پس:
 * - فقط برای کارتی که کادرِ ویزیت آنلاین دارد و روی صفحه آمده، یک بار برای هر پزشک تا بارگذاریِ دوباره‌ی صفحه (جابه‌جایی داخلِ
 *   سایت هم همان نگه‌داشته را می‌خواند؛ درخواست‌های هم‌زمان یکی‌اند)؛
 * - حداکثر ۳ ثانیه؛ خطا، تأخیر یا پاسخِ نامعلوم ⇒ «تلفنی» نمی‌آید (هرگز ادعای نادرست)، و پاسخِ ناموفق نگه داشته نمی‌شود.
 */
const ENDPOINT = 'https://drprofile.paziresh24.com/api/doctors/';
export const ONLINE_CHANNELS_WAIT_MS = 3000;

const NOT_FOUND = Symbol('not-found');
const known = new Map<string, boolean>();
const pending = new Map<string, Promise<boolean | null>>();
/**
 * Circuit breaker: after this many failed or slow answers in a row (network, timeout, 5xx, unreadable body; not a 404), no
 * card asks again until the page is reloaded. If the edge cache is ever off (every request reaching drprofile), a busy page stops adding load to it.
 */
export const ONLINE_CHANNELS_MAX_FAILURES = 3;
let failuresInRow = 0;

/**
 * At most this many requests at once; the rest wait their turn. With the breaker this bounds what one page can send to a
 * hung drprofile: 3 in flight, at most 5 in all (two queued ones may start as the first timeouts free their slots), then the
 * breaker is open and the rest of the queue is answered «unknown» without a request.
 */
export const ONLINE_CHANNELS_MAX_IN_FLIGHT = 3;
let inFlight = 0;
const waiting: (() => void)[] = [];
const takeSlot = (): Promise<void> => {
  if (inFlight < ONLINE_CHANNELS_MAX_IN_FLIGHT) {
    inFlight++;
    return Promise.resolve();
  }
  return new Promise(resolve => waiting.push(resolve)); // the slot is handed over by giveSlot
};
const giveSlot = () => {
  const next = waiting.shift();
  if (next) next();
  else inFlight--;
};

/** tests only */
export const __resetOnlineChannels = () => {
  known.clear();
  pending.clear();
  failuresInRow = 0;
  inFlight = 0;
  waiting.length = 0;
};

/** A slug that arrives already percent-encoded is the same doctor as the plain one: one key, one request, encoded once. */
const plainSlug = (slug: string) => {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
};

export const knownPhoneCall = (slug: string): boolean | undefined => known.get(plainSlug(slug));

const channelsOf = (payload: unknown): string[] | null => {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown })?.data)
      ? (payload as { data: unknown[] }).data
      : Array.isArray((payload as { online_visit_channel_types?: unknown })?.online_visit_channel_types)
        ? (payload as { online_visit_channel_types: unknown[] }).online_visit_channel_types
        : null;
  return list ? list.filter((x): x is string => typeof x === 'string') : null;
};

const ask = (key: string): Promise<boolean | null> => {
  // a request that waited its turn while the breaker tripped is not sent
  if (failuresInRow >= ONLINE_CHANNELS_MAX_FAILURES) return Promise.resolve(null);
  const abort = typeof AbortController === 'undefined' ? null : new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // the wait is bounded even where AbortController does not exist (the request is then left to finish on its own)
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      abort?.abort();
      reject(new Error('online-channels timeout'));
    }, ONLINE_CHANNELS_WAIT_MS);
  });
  // never throws into the card, whatever fetch does (a polyfill, a stub): any failure is «unknown»
  const answer = Promise.resolve()
    .then(() => fetch(`${ENDPOINT}${encodeURIComponent(key)}/online-channels`, abort ? { signal: abort.signal } : undefined))
    .then(r => {
      if (!r) throw new Error('no response');
      // 404 «User not found» is a fact about that one doctor (no channels to show, so no «تلفنی»), not the service failing:
      // remembered like any answer (404s are not edge-cached), and it neither counts toward the breaker nor resets it
      if (r.status === 404) return NOT_FOUND;
      if (!r.ok) throw new Error(`online-channels ${r.status}`);
      return r.json();
    });
  return Promise.race([answer, timeout])
    .then(body => {
      if (body === NOT_FOUND) {
        known.set(key, false);
        return false;
      }
      const list = channelsOf(body);
      if (!list) {
        failuresInRow++;
        return null;
      }
      failuresInRow = 0;
      const phone = list.includes('secure_call');
      known.set(key, phone);
      return phone;
    })
    .catch(() => {
      failuresInRow++;
      return null;
    })
    .finally(() => clearTimeout(timer));
};

/** true / false from the doctor's own channels; null when it could not be known (nothing is shown then). */
export const fetchPhoneCall = (slug: string): Promise<boolean | null> => {
  const key = plainSlug(slug);
  if (known.has(key)) return Promise.resolve(known.get(key)!);
  const already = pending.get(key);
  if (already) return already;
  if (typeof fetch === 'undefined' || failuresInRow >= ONLINE_CHANNELS_MAX_FAILURES) return Promise.resolve(null);
  const p = takeSlot()
    .then(() => ask(key))
    .finally(() => {
      giveSlot();
      pending.delete(key);
    });
  pending.set(key, p);
  return p;
};
