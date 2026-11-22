/**
 * قیمتِ واقعیِ ویزیتِ حضوری روی کارتِ جستجو (محمد 2026-11-20: «برای مطب‌ها و پزشکانی که در رول اوت لوتولی هستند قیمت را
 * نشون بدیم، ابتدا برای محمدابراهیم قانع و بهرام اردانی»). همان قیمتی که صفحهٔ پروفایلِ همان پزشک نشان می‌دهد:
 *   - فقط در مرورگر و بعد از نخستین نقاشی: HTMLِ سرور، کشِ CDN و hydration همان امروز است (هیچ TTFB یا layout تازه‌ای در SSR نیست).
 *   - فقط کارتی که جستجو برایش `fee_liberation_status: "rollout"` فرستاده (semantic-search، فهرستِ پزشکانِ rolloutِ حق ویزیت
 *     آزاد). عضویت در rollout فقط از همین فیلدِ جستجو می‌آید (تصمیمِ owner 2026-11-22؛ فلگِ GrowthBookِ
 *     `search:visit-price-doctors` برداشته شد). فیلد نیست یا چیزِ دیگری است ⇒ هیچ درخواست.
 *   - شناسهٔ پزشک و سرور از `searchCardId` (`doctor_<owner>_<server>`، همان `_id` نتیجهٔ جستجو)؛ مرکز (`center_*`) هرگز.
 *   - فهرستِ قیمتِ عمومیِ لوتولی (بی کوکی، کشِ CDN، ۵ ثانیه مهلت، کشِ ۶۰ ثانیه در همان تب: realPrice.ts) فقط وقتی کارت مطبِ
 *     حضوری روی سرورِ ۱ دارد؛ نشان داده می‌شود فقط اگر لوتولی rolloutِ همان مطب را true گفته و آن مطب یکی از مطب‌های حضوریِ
 *     همین کارت باشد. عدد: ارزان‌ترین `in_person_visit` همان مطب، قیمتِ فهرست (بی برآوردِ بیمه).
 *   - شکست، کندی، rollout=false یا نبودنِ فیلد ⇒ هیچ چیز (هرگز عددِ نمونه).
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { getRealOfficeId, registerVisitFeeV2Doctor, subscribeRealPrice } from '@/modules/visitFeeV2/realPrice';
import { sampleVisitPrice, type VisitPrice } from '@/modules/visitPricePreview/visitPricePreview';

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

/** مقدارِ فیلدِ جستجو که می‌گوید پزشک در rolloutِ حق ویزیت آزاد است (semantic-search `searchia-fee-liberation-status.ts`). */
export const FEE_LIBERATION_ROLLOUT = 'rollout';

/** این کارت اصلاً فهرستِ قیمت را بخواند؟ (فیلدِ جستجو rollout، سرورِ ۱، دست‌کم یک مطبِ حضوری) */
export const cardWantsRealPrice = (searchCardId?: string | null, centers?: CardCenter[] | null, feeLiberationStatus?: string | null) => {
  if (feeLiberationStatus !== FEE_LIBERATION_ROLLOUT) return false;
  const os = ownerServerOfCard(searchCardId);
  return !!os && os.server === '1' && cardOfficeIds(centers).length > 0;
};

/** قیمتِ واقعی برای این کارت؛ null وقتی هر شرطی برقرار نیست. */
export const cardRealPrice = (
  slug: string,
  searchCardId?: string | null,
  centers?: CardCenter[] | null,
  feeLiberationStatus?: string | null,
): VisitPrice | null => {
  if (!slug || !cardWantsRealPrice(searchCardId, centers, feeLiberationStatus)) return null;
  const p = sampleVisitPrice(slug);
  if (!p?.real) return null; // نمونه هرگز
  const office = getRealOfficeId(p.real.slug);
  return office && cardOfficeIds(centers).includes(office) ? p : null;
};

/**
 * کارت: همان لحظهٔ mount پزشک را ثبت می‌کند (2026-11-20: صبر برای بیکاریِ مرورگر قیمت را تا ~۱۰ ثانیه عقب می‌انداخت؛ صفحه تا
 * ده‌ها ثانیه کارِ سنگین دارد) — فقط کارتِ واجدِ شرط (فقط کارتِ واجدِ شرط؛ بقیه هیچ درخواست و هیچ رندرِ اضافه‌ای ندارند)
 * و با رسیدنِ فهرست دوباره می‌سنجد. سرور و نخستین رندرِ مرورگر همیشه null.
 */
export const useCardRealPrice = (
  slug: string,
  searchCardId?: string | null,
  centers?: CardCenter[] | null,
  feeLiberationStatus?: string | null,
): VisitPrice | null => {
  const wants = cardWantsRealPrice(searchCardId, centers, feeLiberationStatus);
  const [ready, setReady] = useState(false);
  const os = wants ? ownerServerOfCard(searchCardId) : null;
  const owner = os?.owner;
  useEffect(() => {
    if (!owner || !slug) return;
    registerVisitFeeV2Doctor(slug, owner, '1');
    setReady(true);
  }, [slug, owner]);
  // the snapshot is a string (a new object every read would re-render forever); the object is rebuilt only when it changes
  const key = useSyncExternalStore(
    subscribeRealPrice,
    () => {
      const p = ready && wants ? cardRealPrice(slug, searchCardId, centers, feeLiberationStatus) : null;
      return p ? JSON.stringify(p) : '';
    },
    () => '',
  );
  return useMemo(() => (key ? (JSON.parse(key) as VisitPrice) : null), [key]);
};
