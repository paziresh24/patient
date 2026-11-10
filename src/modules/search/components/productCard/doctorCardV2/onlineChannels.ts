/**
 * محمد 2026-11-10: «برای همه تلفنی رو نشون می‌دیم … بعضی پزشکان تلفنی رو ارائه نمی‌دن … متنی همیشه هست … برای تلفنی از راه‌هایی
 * می‌تونی بفهمی؛ توی پروفایل … باکسِ ویزیت آنلاین».
 *
 * پروفایل کانال‌ها را از `onlineVisit.channels` می‌خواند (روی سایت دیده شد: دکتر آرش امیری `["whatsapp","secure_call"]`، دکتر
 * خلعتبری بی `secure_call`)؛ همان داده در drprofile `GET /api/doctors/<slug>/online-channels` است (همانی که فاکتور می‌خواند).
 * خروجیِ جستجو کانال ندارد. همان تابعِ مشترکِ سایت (`getDoctorOnlineChannels`، که پروفایل و فاکتور هم می‌خوانند) صدا زده
 * می‌شود؛ این فایل فقط نوبت و نگه‌داشتن را اضافه می‌کند. پس:
 * - فقط برای کارتی که کادرِ ویزیت آنلاین دارد و روی صفحه آمده، یک بار برای هر پزشک تا بارگذاریِ دوباره‌ی صفحه (جابه‌جایی داخلِ
 *   سایت هم همان نگه‌داشته را می‌خواند؛ درخواست‌های هم‌زمان یکی‌اند)؛
 * - حداکثر ۳ ثانیه؛ خطا، تأخیر یا پاسخِ نامعلوم ⇒ «تلفنی» نمی‌آید (هرگز ادعای نادرست)، و پاسخِ ناموفق نگه داشته نمی‌شود.
 */
export const ONLINE_CHANNELS_WAIT_MS = 3000;

const known = new Map<string, boolean>();
const pending = new Map<string, Promise<boolean | null>>();
/**
 * Circuit breaker: after this many failed or slow answers in a row (network, timeout, 5xx; not a 404), no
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

/** A slug that arrives already percent-encoded is the same doctor as the plain one: one key, one request, encoded once (by the shared reader). */
const plainSlug = (slug: string) => {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
};

export const knownPhoneCall = (slug: string): boolean | undefined => known.get(plainSlug(slug));

const isNotFound = (e: unknown) => (e as { response?: { status?: number } })?.response?.status === 404;

const ask = (key: string): Promise<boolean | null> => {
  // a request that waited its turn while the breaker tripped is not sent
  if (failuresInRow >= ONLINE_CHANNELS_MAX_FAILURES) return Promise.resolve(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('online-channels timeout')), ONLINE_CHANNELS_WAIT_MS);
  });
  // the site's shared reader (drProfileClient + its normalizer); whatever it does, the card only ever gets true/false/null
  // loaded on first use: a card that never asks never pulls the API client in
  const answer = import('@/common/apis/services/doctor/getDoctorOnlineChannels').then(m => m.getDoctorOnlineChannels(key));
  return Promise.race([answer, timeout])
    .then(list => {
      failuresInRow = 0;
      const phone = Array.isArray(list) && list.includes('secure_call');
      known.set(key, phone);
      return phone;
    })
    .catch(e => {
      // 404 «User not found» is a fact about that one doctor (no channels, so no «تلفنی»), not the service failing:
      // remembered (404s are not edge-cached), and it neither counts toward the breaker nor resets it
      if (isNotFound(e)) {
        known.set(key, false);
        return false;
      }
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
  if (failuresInRow >= ONLINE_CHANNELS_MAX_FAILURES) return Promise.resolve(null);
  const p = takeSlot()
    .then(() => ask(key))
    .finally(() => {
      giveSlot();
      pending.delete(key);
    });
  pending.set(key, p);
  return p;
};
