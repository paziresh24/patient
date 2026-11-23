import { useEffect, useState } from 'react';

/**
 * کارتِ تازه‌ی پزشک در نتایجِ جستجو («حالت ۱»: هم ویزیت آنلاین هم حضوری) — فقط با فلگِ مرورگرِ ?doctor_card_v2=1 (پیش‌فرض برای همه خاموش).
 *
 * محمد محمدی 1405-08-17 (2026-11-08): «توی دوتا پروفایل مشخص این دوتا رو پیاده کن تا بعدا راجبش تصمیم بگیرم
 * کدومش مرجع اصلی باشه». هر پزشک یک نسخه می‌گیرد:
 *   (طرحِ اول، `text`/`icon`، 2026-11-22 حذف شد — پایین‌تر را ببینید؛ امروز هر ورودی «زیرِ هم» یا `wide` است)
 * هر پزشکی که این‌جا نیست، یا کارتش دو دکمه‌ی «ویزیت آنلاین» + «نوبت‌دهی» ندارد، همان کارتِ قبلی را می‌بیند.
 */
// 'icon' = طرحِ اول (ویزیت آنلاین و حضوری کنارِ هم)، 'stack' = طرحِ دوم (دو کارتِ افقیِ زیرِ هم)؛ هر دو با برچسبِ آیکونی.
// 'text' = طرحِ اول با برچسبِ متنی. محمد 2026-11-09: «پیشفرض بج هارو … همون ایکون ها … دوتا طرح … کاملا جدا».
// 'wide' = طرحِ سوم (محمد 2026-11-09: «یه دیزاین … کاملا متفاوت و زیبا برای دکستاپ»): در دسکتاپ دو ستون — مشخصات در راست،
// پنلِ نوبت‌گیری با عرضِ ثابت در چپ؛ در موبایل مثلِ طرحِ دوم.
// «کنار هم» (`icon`، و `text` که همان طرح با برچسبِ متنی است) 2026-11-22 حذف شد (محمد: «کنار هم بره»؛ عکس‌هایش پیش از حذف
// گرفته شد): هیچ راهی دیگر به آن نمی‌رسد؛ پیش‌نمایش‌های طرحِ اول (`=1`، `=text`، مقدارِ ذخیره‌شده‌ی قدیمی) «زیرِ هم» نشان می‌دهند.
// `text` در نوع می‌ماند چون شاخه‌های مشترکِ کامپوننت (با `wide`) هنوز آن را می‌شناسند؛ هیچ ورودی‌ای آن را برنمی‌گرداند.
export type DoctorCardV2Variant = 'text' | 'stack' | 'wide';

// محمد 2026-11-09: «هیچکسی این رو نبینه … فقط خودمون و هرکسی که بخواد» — هیچ پزشکی برای همه روشن نیست؛ فقط فلگِ مرورگر.
// روشن‌کردن برای یک پزشک (همه‌ی بازدیدکننده‌هایش می‌بینند) تصمیمِ جدای محمد است.
export const DOCTOR_CARD_V2_SLUGS: Readonly<Record<string, DoctorCardV2Variant>> = {};

const normalize = (slug?: string | null) => {
  if (!slug) return '';
  let value = String(slug)
    .trim()
    .replace(/^\/dr\//, '')
    .replace(/\/$/, '');
  try {
    value = decodeURIComponent(value);
  } catch {
    // slugِ خراب: همان متنِ خام
  }
  return value;
};

export const doctorCardV2Variant = (slug?: string | null): DoctorCardV2Variant | undefined => {
  const key = normalize(slug);
  return key && Object.prototype.hasOwnProperty.call(DOCTOR_CARD_V2_SLUGS, key) ? DOCTOR_CARD_V2_SLUGS[key] : undefined;
};

/**
 * Trying the new card on every doctor in one's own browser, before any rollout: `?doctor_card_v2=1`, `=2` or `=text`
 * (all `stack`, design 2 — design 1 was removed 2026-11-22) or `=3` (`wide`) on any page turns it on for this browser (localStorage), `?doctor_card_v2=0` turns it off. Read only
 * after mount, so the server render and everyone else's page stay exactly as before.
 */
const FLAG_KEY = 'doctor_card_v2';

export const readDoctorCardV2Flag = (
  search: string,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): DoctorCardV2Variant | null => {
  // any error (a broken «%» in the URL, storage full or blocked) = off; it must never break the page
  try {
    const m = search.match(/[?&]doctor_card_v2=([^&#]*)/);
    if (m && storage) {
      const v = decodeURIComponent(m[1]);
      if (v === '0' || v === 'off') storage.removeItem(FLAG_KEY);
      else
        storage.setItem(
          FLAG_KEY,
          v === '3' || v === 'wide' ? 'wide' : 'stack',
        );
    }
    const stored = storage?.getItem(FLAG_KEY);
    // a browser that stored «کنار هم» (`icon`/`text`, before 2026-11-22) gets «زیرِ هم»
    return stored === 'wide' ? 'wide' : stored === 'stack' || stored === 'icon' || stored === 'text' ? 'stack' : null;
  } catch {
    return null;
  }
};

let cachedFlag: DoctorCardV2Variant | null | undefined;

export const useDoctorCardV2Flag = (): DoctorCardV2Variant | null => {
  const [flag, setFlag] = useState<DoctorCardV2Variant | null>(null);
  useEffect(() => {
    // read once per page, and again when the URL carries the parameter (turning it on/off during client navigation)
    if (cachedFlag === undefined || window.location.search.includes('doctor_card_v2=')) {
      let storage: Storage | null = null;
      try {
        storage = window.localStorage;
      } catch {
        storage = null;
      }
      cachedFlag = readDoctorCardV2Flag(window.location.search, storage);
    }
    // off (everyone but an opted-in browser): no state update at all
    if (cachedFlag) setFlag(cachedFlag);
  }, []);
  return flag;
};

/** tests only */
export const __resetDoctorCardV2Flag = () => {
  cachedFlag = undefined;
};

/**
 * نسخه‌ی واقعیِ کارت برای rollout (محمد 2026-11-09: «دوتا جدید میاری بالا که انگار واقعی هست … روی یه کوکی دیگه … جدا از
 * کنونی‌ها»): `?doctor_card_live=1` طرحِ اول، `=2` طرحِ دوم، `=0` خاموش. کلیدِ جدا از `doctor_card_v2`؛ وقتی روشن است بر آن و بر
 * پیش‌نمایشِ قیمتِ آقای قانع مقدم است و همه‌چیز فقط از داده‌ی خودِ جستجو می‌آید. مثلِ بقیه فقط بعد از mount خوانده می‌شود.
 */
const LIVE_KEY = 'doctor_card_live';

export const readDoctorCardLiveFlag = (
  search: string,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): DoctorCardV2Variant | null => {
  try {
    const m = search.match(/[?&]doctor_card_live=([^&#]*)/);
    if (m && storage) {
      const v = decodeURIComponent(m[1]);
      if (v === '0' || v === 'off') storage.removeItem(LIVE_KEY);
      else storage.setItem(LIVE_KEY, 'stack');
    }
    const stored = storage?.getItem(LIVE_KEY);
    // «کنار هم» (`icon`, `=1`) is gone: a browser that stored it gets «زیرِ هم»
    return stored === 'icon' || stored === 'stack' ? 'stack' : null;
  } catch {
    return null;
  }
};

let cachedLive: DoctorCardV2Variant | null | undefined;

export const useDoctorCardLiveFlag = (): DoctorCardV2Variant | null => {
  const [flag, setFlag] = useState<DoctorCardV2Variant | null>(null);
  useEffect(() => {
    if (cachedLive === undefined || window.location.search.includes('doctor_card_live=')) {
      let storage: Storage | null = null;
      try {
        storage = window.localStorage;
      } catch {
        storage = null;
      }
      cachedLive = readDoctorCardLiveFlag(window.location.search, storage);
    }
    if (cachedLive) setFlag(cachedLive);
  }, []);
  return flag;
};

/** tests only */
export const __resetDoctorCardLiveFlag = () => {
  cachedLive = undefined;
};
