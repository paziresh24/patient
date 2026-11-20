/**
 * قیمتِ واقعیِ ویزیتِ حضوری روی کارتِ جستجو (محمد 2026-11-20: «برای مطب‌ها و پزشکانی که در رول اوت لوتولی هستند قیمت را
 * نشون بدیم، ابتدا برای محمدابراهیم قانع و بهرام اردانی»). همان قیمتی که صفحهٔ پروفایلِ همان پزشک نشان می‌دهد:
 *   - فقط در مرورگر و بعد از نخستین نقاشی: HTMLِ سرور، کشِ CDN و hydration همان امروز است (هیچ TTFB یا layout تازه‌ای در SSR نیست).
 *   - فقط پزشکِ فهرستِ GrowthBook (`search:visit-price-doctors`، پایین‌تر) — خالی یعنی خاموش برای همه.
 *   - شناسهٔ پزشک و سرور از `searchCardId` (`doctor_<owner>_<server>`، همان `_id` نتیجهٔ جستجو)؛ مرکز (`center_*`) هرگز.
 *   - فهرستِ قیمتِ عمومیِ لوتولی (بی کوکی، کشِ CDN، ۵ ثانیه مهلت، کشِ ۶۰ ثانیه در همان تب: realPrice.ts) فقط وقتی کارت مطبِ
 *     حضوری روی سرورِ ۱ دارد؛ نشان داده می‌شود فقط اگر لوتولی rolloutِ همان مطب را true گفته و آن مطب یکی از مطب‌های حضوریِ
 *     همین کارت باشد. عدد: ارزان‌ترین `in_person_visit` همان مطب، قیمتِ فهرست (بی برآوردِ بیمه).
 *   - شکست، کندی، rollout=false یا نبودنِ فیلد ⇒ هیچ چیز (هرگز عددِ نمونه).
 */
import { useFeatureValue } from '@growthbook/growthbook-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { getRealOfficeId, registerVisitFeeV2Doctor, subscribeRealPrice } from '@/modules/visitFeeV2/realPrice';
import { sampleVisitPrice, type VisitPrice } from '@/modules/visitPricePreview/visitPricePreview';

/**
 * فهرستِ پزشکانی که قیمتِ واقعی روی کارتشان می‌آید، از GrowthBook (محمد 2026-11-20: «فعلا از راه گروس بوک پیش میریم، هر
 * پزشکی که معلوم کنیم این قیمت رو داره»). مقدار: آرایه‌ی owner uuid، یا `{ "owners": [...] }`. فهرستِ خالی، فلگِ نبوده، GrowthBookِ
 * نیامده یا مقدارِ خراب ⇒ هیچ پزشکی (هیچ درخواست، هیچ قیمت). GrowthBook همین حالا در هر صفحه یک‌بار همه‌ی فلگ‌ها را می‌گیرد
 * (_app.tsx، autoRefresh)، پس این فلگ درخواستِ تازه‌ای ندارد و برداشتنِ پزشک به تب‌های باز هم می‌رسد.
 */
export const REAL_PRICE_FLAG = 'search:visit-price-doctors';
/** سقفِ فهرست: payloadِ GrowthBook را هر بازدیدکننده‌ای در هر صفحه می‌گیرد؛ بیشتر از این باید از راهِ جستجو/لوتولی بیاید. */
export const REAL_PRICE_MAX_OWNERS = 300;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMPTY: ReadonlySet<string> = new Set();

/** مقدارِ فلگ ⇒ مجموعه‌ی owner uuid (فقط uuidهای معتبر، حداکثر REAL_PRICE_MAX_OWNERS). */
export const parseOwnerList = (value: unknown): ReadonlySet<string> => {
  const raw = Array.isArray(value) ? value : value && typeof value === 'object' && Array.isArray((value as { owners?: unknown }).owners) ? (value as { owners: unknown[] }).owners : null;
  if (!raw) return EMPTY;
  const ids = raw.filter((v): v is string => typeof v === 'string' && UUID.test(v.trim())).map(v => v.trim().toLowerCase());
  return ids.length ? new Set(ids.slice(0, REAL_PRICE_MAX_OWNERS)) : EMPTY;
};

type CardCenter = { id?: string | number | null; user_center_id?: string | null; center_type?: number | string | null; server_id?: number | string | null };

/** `doctor_<owner uuid>_<server>` ⇒ {owner, server}؛ هر شکلِ دیگر (مرکز، چت‌بات، خالی) ⇒ null. */
export const ownerServerOfCard = (searchCardId?: string | null): { owner: string; server: string } | null => {
  const m = /^doctor_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_(\d+)$/i.exec(String(searchCardId ?? ''));
  return m ? { owner: m[1].toLowerCase(), server: m[2] } : null;
};

/** مطب‌های حضوریِ مسیرِ تازه: مطب (نوع ۱)، نه مرکزِ ویزیتِ آنلاین (5532)، روی سرورِ ۱، با user_center_id. */
export const cardOfficeIds = (centers?: CardCenter[] | null): string[] =>
  (centers ?? [])
    .filter(
      c =>
        !!c &&
        typeof c.user_center_id === 'string' &&
        !!c.user_center_id &&
        String(c.id ?? '') !== '5532' &&
        String(c.center_type ?? '') === '1' &&
        String(c.server_id ?? '1') === '1',
    )
    .map(c => c.user_center_id as string);

/** این کارت اصلاً فهرستِ قیمت را بخواند؟ (پزشکِ فهرست، سرورِ ۱، دست‌کم یک مطبِ حضوری) */
export const cardWantsRealPrice = (owners: ReadonlySet<string>, searchCardId?: string | null, centers?: CardCenter[] | null) => {
  if (!owners.size) return false;
  const os = ownerServerOfCard(searchCardId);
  return !!os && os.server === '1' && owners.has(os.owner) && cardOfficeIds(centers).length > 0;
};

/** قیمتِ واقعی برای این کارت؛ null وقتی هر شرطی برقرار نیست. */
export const cardRealPrice = (
  owners: ReadonlySet<string>,
  slug: string,
  searchCardId?: string | null,
  centers?: CardCenter[] | null,
): VisitPrice | null => {
  if (!slug || !cardWantsRealPrice(owners, searchCardId, centers)) return null;
  const p = sampleVisitPrice(slug);
  if (!p?.real) return null; // نمونه هرگز
  const office = getRealOfficeId(p.real.slug);
  return office && cardOfficeIds(centers).includes(office) ? p : null;
};

const idle = (fn: () => void) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  if (w.requestIdleCallback) {
    const id = w.requestIdleCallback(fn, { timeout: 2000 });
    return () => w.cancelIdleCallback?.(id);
  }
  const t = window.setTimeout(fn, 200);
  return () => window.clearTimeout(t);
};

/**
 * کارت: پس از mount و در زمانِ بیکاریِ مرورگر پزشک را ثبت می‌کند (فقط کارتِ واجدِ شرط؛ بقیه هیچ درخواست و هیچ رندرِ اضافه‌ای ندارند)
 * و با رسیدنِ فهرست دوباره می‌سنجد. سرور و نخستین رندرِ مرورگر همیشه null.
 */
export const useCardRealPrice = (slug: string, searchCardId?: string | null, centers?: CardCenter[] | null): VisitPrice | null => {
  const flag = useFeatureValue<string[] | { owners?: string[] } | null>(REAL_PRICE_FLAG, null);
  const owners = useMemo(() => parseOwnerList(flag), [JSON.stringify(flag ?? null)]); // eslint-disable-line react-hooks/exhaustive-deps
  const wants = cardWantsRealPrice(owners, searchCardId, centers);
  const [ready, setReady] = useState(false);
  const os = wants ? ownerServerOfCard(searchCardId) : null;
  const owner = os?.owner;
  useEffect(() => {
    if (!owner || !slug) return;
    return idle(() => {
      registerVisitFeeV2Doctor(slug, owner, '1');
      setReady(true);
    });
  }, [slug, owner]);
  // the snapshot is a string (a new object every read would re-render forever); the object is rebuilt only when it changes
  const key = useSyncExternalStore(
    subscribeRealPrice,
    () => {
      const p = ready && wants ? cardRealPrice(owners, slug, searchCardId, centers) : null;
      return p ? JSON.stringify(p) : '';
    },
    () => '',
  );
  return useMemo(() => (key ? (JSON.parse(key) as VisitPrice) : null), [key]);
};
