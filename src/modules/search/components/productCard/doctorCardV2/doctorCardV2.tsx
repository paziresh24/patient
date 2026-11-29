import { Toman } from '@/common/components/atom/toman/toman';
import useCustomize from '@/common/hooks/useCustomize';
import type { DoctorPresenceState } from '@/modules/search/hooks/useDoctorPresence';
import { viewPageLink } from '@/modules/search/functions/viewPageLink';
import { BookingTapMark, personShare, sampleVisitPrice, type PersonIns } from '@/modules/visitPricePreview/visitPricePreview';
import {
  Bookmark,
  Building2,
  ChevronLeft,
  ExternalLink,
  Info,
  MapPin,
  MessageCircleMore,
  MessagesSquare,
  Phone,
  Share2,
  Star,
  User,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { compactTopTitle } from '../topTitle';
import { openProfileOnPlainClick } from '../profileClickThrough';
import type { DoctorCardV2Variant } from './config';
import { ensureDesktopGrid } from './desktopGrid';
import { fetchPhoneCall, knownPhoneCall } from './onlineChannels';
import { DESKTOP_CARD_QUERY, markCardsReady } from './experiment';
import { useCardRealPrice } from './realCardPrice';
import { useCardNurseRole } from '@/modules/profile/hooks/useCardNurseRole';
import { NurseAvatarLabel } from '@/modules/profile/components/roleAvatarFrame/roleAvatarFrame';
import {
  isOnline,
  type DoctorCardV2Action,
  type DoctorCardV2Center,
  type DoctorCardV2Kind,
  type RismanDoctor,
} from './gate';

/**
 * کارتِ تازه‌ی پزشک در نتایجِ جستجو، خط به خط از طرحِ محمد (`code_artifact (4).tsx`، 2026-11-08)، با همه‌ی حالت‌های
 * نوعِ خدمت (۱ تا ۷ِ طرح). کلاس‌ها همان کلاس‌های طرح‌اند با دو تفاوتِ ناگزیر:
 *  - رنگ‌ها hex نوشته شده‌اند، همان رنگِ sRGBِ پالتِ Tailwind 4ِ طرح (`slate-500` = `#62748e`، `blue-500` = `#2b7fff`):
 *    در این ریپو `slate` به خاکستریِ خنثی بازتعریف شده (tailwind.config.js) و `oklch` را مرورگرهای قدیمیِ موبایل نمی‌شناسند؛
 *  - کلاس‌هایی که Tailwind 3ِ این ریپو ندارد (`w-18`، `p-4.5`، `w-4.5`، `shadow-xs`، `shadow-2xs`، `leading-4.5`،
 *    `no-scrollbar`) با مقدارِ دقیقشان نوشته شده‌اند.
 * اصلاح‌های محمد روی طرح (2026-11-08): ستاره‌ی امتیاز هم‌ترازِ عدد؛ آیکونِ «ویزیت آنلاین» گفتگو، نه گوشی‌ِ پزشکی
 * («شبیه لوگو دکترتو هست»)؛ ردیف‌های اسکرولیِ تخصص و کلیدواژه با سایه‌ی محوِ ته وقتی ادامه دارند.
 * قیمتِ ویزیتِ حضوری و سهمِ بیمه هنوز داده‌ی واقعی ندارند (پزشک نمی‌تواند قیمتِ حضوری بگذارد): ردیفشان فقط در
 * «پیش‌نمایشِ قیمت» (`visitPricePreview`) و با همان عددهای نمونه‌ی آن‌جا می‌آید.
 */

const NO_SCROLLBAR = '[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden';
// محمد 2026-11-09: «یه شدویی … پشت کارت‌های هر پزشک … یکم کمترش کن» (فقط سایه‌ی کارتِ پزشک).
const SHADOW_SM = 'shadow-[0_1px_2px_0_rgb(0_0_0_/_0.06),0_1px_1px_-1px_rgb(0_0_0_/_0.05)]';
const SHADOW_XS = 'shadow-[0_1px_2px_0_rgb(0_0_0_/_0.05)]';
const SHADOW_2XS = 'shadow-[0_1px_rgb(0_0_0_/_0.05)]';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Desktop designs (محمد 2026-11-11، از طرح‌های پیشنهادیِ جمنای: «دوس ستونه قبلی عدد 1»، «باکس های کنار هم پایین عدد 2»):
 * `stack` → `columns` (owner 2026-11-23, replaces design «و» of 2026-11-22): two columns split by a 1px line — the profile
 * on the right (top-aligned, one address line), on the left a 340px column with the phone card's own boxes (online light
 * blue, in-person white), vertically centred.
 * Only a real desktop (wide window AND a mouse): a phone held sideways is wider than 768px but has no hover. Drawn in CSS
 * (Tailwind variant `desk:`, tailwind.config.js), keyed on `data-dcard-cols` on the card: the server HTML already holds
 * the desktop card, so nothing waits for JavaScript and nothing switches after the first paint (owner 2026-11-23: no CLS,
 * no late load). On a phone those classes never match, so the phone card looks exactly as before.
 */
export const DESKTOP_LAYOUT_QUERY = DESKTOP_CARD_QUERY;
// «کنار هم» (`icon` → `split`) removed 2026-11-22 (owner: «کنار هم بره»; screenshots of it kept before removal)
export type DesktopLayout = 'columns';
export const desktopLayoutFor = (variant: DoctorCardV2Variant): DesktopLayout | null => (variant === 'stack' ? 'columns' : null);

// ذخیره و اشتراک همان منطقِ کارتِ فعلی را دارند (لاگین، API، رویدادِ Splunk) و مثلِ آن فقط سمتِ کلاینت بار می‌شوند.
// تا وقتی بار نشده‌اند، همان دو آیکون بی‌کلیک سرِ جایشان هستند تا چیزی جابه‌جا نشود.
const StaticActions = () => {
  const { customize } = useCustomize();
  return (
    <div className="flex items-center gap-2 text-[#90a1b9] shrink-0 pt-0.5">
      {customize.bookMark && <Bookmark className="w-4 h-4" strokeWidth={1.75} />}
      <Share2 className="w-4 h-4" strokeWidth={1.75} />
    </div>
  );
};
const CardActionsV2 = dynamic<{ slug: string; title?: string }>(() => import('./cardActionsV2').then(m => m.CardActionsV2), {
  ssr: false,
  loading: StaticActions,
});

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const toFaDigits = (value: string) => value.replace(/\d/g, d => FA_DIGITS[Number(d)]);
/** «۷۵۰٬۰۰۰»: رقمِ فارسی با «٬»، دستی تا Node و مرورگر یکی بسازند. */
const faMoney = (n: number) => toFaDigits(String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '٬'));

/** همان عددی که کارتِ فعلی از درصدِ رضایت می‌سازد (PlasmicProductCard: درصد ÷ ۲۰، یک رقمِ اعشار). */
export const ratingText = (satisfactionPercent?: number) => {
  const p = Number(satisfactionPercent);
  if (!Number.isFinite(p) || satisfactionPercent == null) return '';
  const value = p % 20 === 0 ? p / 20 : Math.round((p / 20) * 10) / 10;
  return toFaDigits(String(value));
};

type TraitIcon = 'award' | 'friendly' | 'fast' | 'star' | 'closed';
type TraitTone = 'blue' | 'neutral';
/**
 * محمد 2026-11-09: «همه بج‌ها رو نذاشتی مثلاً قبلاً نوبت گرفتید؛ باید یه ستاره باشه … رنگشم همون یکم آبی … منتخب هم همینطور».
 * «قبلاً نوبت …» (برچسبِ شخصیِ جستجو برای کاربرِ واردشده) ستاره‌ی آبیِ ملایم با متنِ خودش؛ منتخب روزتِ آبی؛ بقیه خاکستری.
 */
const TRAITS: Array<{ match: RegExp; text?: string; icon: TraitIcon; tone: TraitTone; iconOnly: boolean }> = [
  { match: /قبل(ا|اً)[\s‌]*نوبت/, icon: 'star', tone: 'blue', iconOnly: false },
  // محمد 2026-11-09: «چرا منتخب و قبلاً نوبت گرفته‌اید آیکونش یه جور … می‌خوام دوتاش درست باشه». منتخب نشانِ خودش (روزتِ
  // تیک‌دار) را دارد، «قبلاً نوبت» ستاره؛ هر دو آبیِ ملایم.
  // محمد 2026-11-10: «منتخب پذیرش۲۴ رو چرا با متن کردی … فقط ایکون باشه» — فقط آیکون (متن در تولتیپ)، بعد از «قبلاً نوبت».
  { match: /منتخب\s*پذیرش\s*(24|۲۴)/, text: 'منتخب پذیرش۲۴', icon: 'award', tone: 'blue', iconOnly: true },
  { match: /خوش[\s‌]*برخورد/, text: 'خوش‌برخورد', icon: 'friendly', tone: 'neutral', iconOnly: true },
  { match: /کمترین[\s‌]*معطلی/, text: 'کمترین معطلی', icon: 'fast', tone: 'neutral', iconOnly: true },
];
/**
 * محمد 2026-11-09: «ما یه سری دیگه بج هم داریم تو پذیرش24 اونارم در نظر بگیر». کارتِ فعلی (PlasmicProductCard) هر برچسبِ جستجو
 * را با `icon`ِ خودش نشان می‌دهد: smile-icon، clock-icon، forbidden-icon (تقویم) و star-icon/null (ستاره). برچسبی که عنوانش این‌جا
 * نیست با همان نوعِ آیکون و عنوانِ خودش می‌آید، نه این‌که حذف شود.
 */
const ICON_OF: Record<string, TraitIcon> = { 'smile-icon': 'friendly', 'clock-icon': 'fast', 'forbidden-icon': 'closed', 'star-icon': 'star' };

export const traitsFromBadges = (badges?: Array<{ title?: string; icon?: string | null }>) => {
  const out: Array<{ text: string; icon: TraitIcon; known: boolean; tone: TraitTone; iconOnly: boolean }> = [];
  for (const badge of badges ?? []) {
    const title = String(badge?.title ?? '').trim();
    if (!title) continue;
    const known = TRAITS.find(trait => trait.match.test(title));
    const trait = known
      ? { text: known.text ?? title, icon: known.icon, known: true, tone: known.tone, iconOnly: known.iconOnly }
      : { text: title, icon: ICON_OF[String(badge?.icon)] ?? 'star', known: false, tone: 'neutral' as TraitTone, iconOnly: false };
    if (!out.some(t => t.text === trait.text)) out.push(trait);
  }
  // ترتیب (محمد 2026-11-10: «قبلاً نوبت گرفتید اول باید نشون بده با اولین جلوتر نه آخرِ کار»): اول «قبلاً نوبت …»، بعد آیکون‌های تنها
  // (منتخب، خوش‌برخورد، کمترین معطلی)، بعد برچسب‌های ناآشنا با متن. ردیف اسکرولی است؛ آیکونی که روی گوشیِ باریک جا نشود با کشیدن دیده می‌شود.
  const rank = (t: { text: string; iconOnly: boolean }) => {
    const i = TRAITS.findIndex(k => k.match.test(t.text));
    if (i === 0) return -2; // «قبلاً نوبت …» اول
    if (i === 1) return -1; // بعد آیکونِ «منتخب پذیرش۲۴»
    return (t.iconOnly ? 0 : 100) + (i === -1 ? TRAITS.length : i);
  };
  return out.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i).map(x => x.t);
};

/**
 * محمد 2026-11-09: «ایکون ها هنوز خوب نیستن». آیکون‌های خطیِ ۱۲px در دایره‌ی ۲۰px نازک و شلوغ دیده می‌شدند؛ این سه
 * نشانه‌ی توپُر برای همین اندازه کشیده شده‌اند: منتخب = مُهر با ستاره، خوش‌برخورد = قلب با دستِ دست‌داده، کمترین معطلی = برق.
 */
const TraitGlyph = ({ icon }: { icon: TraitIcon }) => (
  <svg viewBox="0 0 24 24" className="block w-[13px] h-[13px] md:w-[14px] md:h-[14px]" aria-hidden>
    {icon === 'award' ? (
      // محمد 2026-11-10: تاج «حسِ خوبی نمی‌ده»؛ روزتِ قبلی «زیرش یه چیزی داشت». مُهرِ دندانه‌دارِ متقارن با ستاره‌ی سفید: «برگزیده».
      // نه ستاره‌ی تنها («قبلاً نوبت» و کارتِ امروز)، نه تیک (تیکِ آبیِ تأییدِ کنارِ عکس)، و هیچ زائده‌ای زیرش نیست.
      <>
        <path d="M12.00 1.00L14.41 3.02L17.50 2.47L18.58 5.42L21.53 6.50L20.98 9.59L23.00 12.00L20.98 14.41L21.53 17.50L18.58 18.58L17.50 21.53L14.41 20.98L12.00 23.00L9.59 20.98L6.50 21.53L5.42 18.58L2.47 17.50L3.02 14.41L1.00 12.00L3.02 9.59L2.47 6.50L5.42 5.42L6.50 2.47L9.59 3.02z" fill="currentColor" strokeLinejoin="round" />
        <path d="M12 6.9l1.55 3.15 3.45.5-2.5 2.44.59 3.44L12 14.8l-3.09 1.63.59-3.44L7 10.55l3.45-.5z" fill="#fff" />
      </>
    ) : icon === 'friendly' ? (
      // محمد 2026-11-10: «دیزاین ایکون خوش برخورد اصلا خوب نشده». قلب با دستِ دست‌داده: برخوردِ گرم و محترمانه با بیمار
      // (نه چهره‌ی راضی که «رضایت» را می‌رساند، نه حبابِ گفت‌وگو)
      <>
        <path
          d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
          fill="currentColor"
        />
        <path
          d="M12 5 9.04 7.96a2.17 2.17 0 0 0 0 3.08c.82.82 2.13.85 3 .07l2.07-1.9a2.82 2.82 0 0 1 3.79 0l2.96 2.66M18 15l-2-2M15 18l-2-2"
          fill="none"
          stroke="#fff"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ) : icon === 'star' ? (
      <path d="M12 2.6l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" fill="currentColor" strokeLinejoin="round" />
    ) : icon === 'closed' ? (
      // تقویم با ضربدر (همان forbidden-icon/CalendarIcon کارتِ فعلی)
      <>
        <rect x="3" y="4.5" width="18" height="16.5" rx="3" fill="currentColor" />
        <path d="M8 2.8v3.4M16 2.8v3.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M9.6 12.1l4.8 4.8M14.4 12.1l-4.8 4.8" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      </>
    ) : (
      // برق با گوشه‌های گرد: «سریع»، نه ساعت (ساعت «دیر» را می‌رساند)
      <path
        d="M13.4 2.2 5 13.1c-.4.5 0 1.2.6 1.2h5.2l-1.2 7c-.1.7.8 1.1 1.2.5L19 10.9c.4-.5 0-1.2-.6-1.2h-5.2l1.4-6.9c.1-.7-.8-1.1-1.2-.6z"
        fill="currentColor"
      />
    )}
  </svg>
);

/** تولتیپِ برچسب وسطِ آیکون (-50%)؛ نزدیکِ لبه‌ی ردیف به داخل هل داده می‌شود تا از کارت بیرون نزند. */
export const tooltipShift = (x: number, rowWidth: number, half = 48) =>
  rowWidth && x < half ? `-${Math.max(0, Math.round(x - 6))}px` : rowWidth && rowWidth - x < half ? `calc(-100% + ${Math.max(0, Math.round(rowWidth - x - 6))}px)` : '-50%';

const plain = (html?: string | null) =>
  String(html ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** «<span>اولین نوبت: <b>کمتر از سه ساعت دیگر</b></span>» → { label: «اولین نوبت: », value: «تا ۳ ساعت دیگر» } */
export const splitTopTitle = (html?: string | null) => {
  const text = plain(compactTopTitle(html ?? ''));
  if (!text) return null;
  const match = text.match(/^([^:]+):\s*(.+)$/);
  return match ? { label: `${match[1]}: `, value: match[2] } : { label: '', value: text };
};

/**
 * «حدود ۴ ساعت پیش آنلاین بوده» → «آخرین بازدید: ۴ ساعت پیش» (همان کوتاه‌سازیِ topTitle.formatLastSeenTopTitle).
 * محمد 2026-11-09: «برای واژه انلاین بنویس اخرین بازدید : فلان».
 */
export const lastSeenValue = (lastSeen?: string | null) => {
  const raw = String(lastSeen ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return null;
  if (!/پیش|دیروز/.test(raw)) return { label: '', value: raw };
  return {
    label: 'آخرین بازدید: ',
    value: raw
      .replace(/حدود\s+/g, '')
      .replace(/\s*آنلاین بوده\s*$/, '')
      .trim(),
  };
};

import { onlineFirstTurn } from '../firstTurn';
export { onlineFirstTurn };

/** متنِ داخلِ یک ReactNode (برچسبِ قیمتِ «ویزیت آنلاین: <TomanPrice>۶۱۸٬۰۰۰</TomanPrice>»). */
export const nodeText = (node: React.ReactNode): string => {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (React.isValidElement(node)) return nodeText((node.props as { children?: React.ReactNode }).children);
  return '';
};

/** فقط عددِ مبلغ («۶۱۸٬۰۰۰»)؛ اگر برچسب عدد ندارد (مثلاً قیمتِ سازمانی)، null. */
export const priceAmount = (price: React.ReactNode) => {
  const match = nodeText(price).match(/[\d۰-۹][\d۰-۹٬,.]*/);
  return match ? toFaDigits(match[0]) : null;
};

/** «تهران,بلوار …» (شهر و آدرس با ویرگولِ لاتین از جستجو) → «تهران، بلوار …» مثلِ طرح. */
export const displayAddress = (address?: string | null) =>
  String(address ?? '')
    .trim()
    .replace(/^([^,،]+?)\s*,\s*/, '$1، ');

/**
 * The one address line of the desktop `columns` layout (owner 2026-11-23): a centre search sends as «نام مرکز|آدرس» (a
 * hospital or a clinic) shows only its name; otherwise the address with a repeated piece dropped («تهران، تهران، …» →
 * «تهران، …»). Empty in ⇒ ''.
 */
export const deskAddress = (address?: string | null) => {
  const raw = String(address ?? '').trim();
  if (!raw) return '';
  const bar = raw.indexOf('|');
  if (bar > 0) return raw.slice(0, bar).trim();
  const pieces = raw.split(/\s*[,،]\s*/).filter(Boolean);
  return pieces.filter((piece, i) => i === 0 || piece !== pieces[i - 1]).join('، ');
};
/** The full address for the line's `title`: «نام مرکز|آدرس» reads «نام مرکز، آدرس». */
export const deskAddressTitle = (address?: string | null) => displayAddress(String(address ?? '').replace(/\s*\|\s*/, '، '));

/**
 * محمد 2026-11-09: «ادرس ها … هیچ کجا … نباید کامل باشن و یه تیکه این حتی دراز ها». یک تکه‌ی کوتاه تا مرزِ کلمه؛ کاملش در تولتیپ.
 */
export const shortAddress = (address: string, max = 28) => {
  const text = address.trim();
  if (text.length <= max) return { text, cut: false };
  const head = text.slice(0, max);
  const lastSpace = head.lastIndexOf(' ');
  return { text: (lastSpace > max * 0.6 ? head.slice(0, lastSpace) : head).replace(/[\s،,.-]+$/, ''), cut: true };
};

/** محمد ۲۰۲۵-۱۱-۲۵: یک متنِ تخصص زیرِ نام — لینک به پروفایلِ خودِ پزشک مثلِ کارتِ فعلی، با همان کلاسی که پیش‌تر روی
 *  `<span>` بود (پس عرض، رنگ، فاصله و اسکرولِ افقی ردیف عوض نمی‌شود). کلاس‌ها را صداکننده می‌دهد (`dk` آنجاست).
 *  بدونِ پروفایل همان `<span>` قبلی. */
/** محمد ۲۰۲۵-۱۱-۲۵: یک متنِ تخصص زیرِ نام — لینک به پروفایلِ خودِ پزشک مثلِ کارتِ فعلی (`linkSubtitle`): همان آدرسی که لینکِ
 *  نام دارد (با هر پارامتری مثل `?ref=…`) و همان رویداد `subTitle`. کلاس‌ها را صداکننده می‌دهد (`dk` آنجاست)، پس عرض، رنگ،
 *  فاصله و اسکرولِ افقی ردیف عوض نمی‌شود. بدونِ پروفایل همان `<span>` قبلی. */
const SpecialtyText = ({
  specialty,
  className,
  href,
  onClick,
}: {
  specialty: string;
  className: string;
  /** the profile address; falsy = no profile → plain text */
  href?: string;
  onClick?: (elementName: string, elementContent: string) => void;
}) =>
  // `className` is the class the old <span> / <p> child carried; empty = it had none (the first specialty)
  href ? (
    <Link href={href} className={className || undefined} onClick={() => onClick?.('subTitle', specialty)}>
      {specialty}
    </Link>
  ) : className ? (
    <span className={className}>{specialty}</span>
  ) : (
    <span>{specialty}</span>
  );

const cleanLink = (url?: string) => (url?.startsWith('/center/https') ? url.slice(8, -1) : url) ?? '#';

/** عکسِ پیش‌فرضِ جستجو («noimage») یعنی پزشک عکس ندارد: آواتارِ خاکستریِ طرح. */
const realAvatar = (src?: string) => (src && !/noimage/i.test(src) ? src : undefined);

export {
  cardKind,
  isExpertName,
  mayBeExternal,
  useRisman,
  type DoctorCardV2Action,
  type DoctorCardV2Center,
  type DoctorCardV2Kind,
  type RismanDoctor,
} from './gate';

export const rismanBridgeLink = (d: RismanDoctor) =>
  'https://risman-bridge.paziresh24.com/?source=search&provide=page&display_name=' +
  d.fullName +
  '&uri=' +
  encodeURIComponent(d.destination?.url ?? '') +
  '&platform=' +
  d.destination?.platform +
  '&doctor_id=' +
  d.doctorId;

/** «نوبت‌دهی در دکترتو» → «دکترتو». */
export const platformName = (btnText?: string) =>
  String(btnText ?? '')
    .replace(/^\s*نوبت[\s‌]*دهی\s*در\s*/, '')
    .trim();

/* ---------- ردیفِ اسکرولی با سایه‌ی ته ---------- */

/**
 * محمد 2026-11-08: «اون اسکرول کشویی تخصص خوب نیست طبیعی نیست … یکم به تهش سایه بده تا معلوم باشه». ردیف همان چیدمانِ
 * طرح است؛ وقتی متن ادامه دارد، تهِ ردیف (سمتِ چپ در راست‌به‌چپ) با سایه‌ی سفید محو می‌شود و با رسیدن به ته برمی‌دارد.
 */
const ScrollRow = ({ className, children }: { className: string; children: React.ReactNode }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [more, setMore] = useState(false);
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    // RTL: scrollLeft is 0 at the start and goes negative (Chrome/Safari/Firefox today)
    setMore(el.scrollWidth - el.clientWidth - Math.abs(el.scrollLeft) > 1);
  };
  useIsoLayoutEffect(measure);
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !ref.current) return;
    const ro = new ResizeObserver(measure);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="relative min-w-0">
      {/* overflow-x:auto makes overflow-y auto too: the rating row (icons taller than its 16px line) then scrolled 6px up and down
          under the finger (محمد 2026-11-10: «این بخش اسکرول میخوره … رفت زیر اون»). Sideways only. */}
      <div
        ref={ref}
        onScroll={measure}
        className={`${className} overflow-x-auto overflow-y-hidden overscroll-x-contain ${NO_SCROLLBAR} whitespace-nowrap`}
      >
        {children}
      </div>
      {more && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-white to-transparent" />
      )}
    </div>
  );
};

/**
 * A short address piece that still does not fit (a narrow box on a small phone) fades out at its end, like the scroll
 * rows, instead of a cut letter or a «…» right before the «⋯» chip. RTL: the text ends on the left, so the fade is on the left.
 */
const FitText = ({ text }: { text: string }) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [cut, setCut] = useState(false);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (el) setCut(el.scrollWidth > el.clientWidth + 1);
  });
  return (
    <span
      ref={ref}
      className={`overflow-hidden whitespace-nowrap min-w-0 ${
        cut
          ? '[mask-image:linear-gradient(to_right,transparent,#000_14px)] [-webkit-mask-image:linear-gradient(to_right,transparent,#000_14px)]'
          : ''
      }`}
    >
      {text}
    </span>
  );
};

/* ---------- کارت ---------- */

export interface DoctorCardV2Props {
  /** Clinic page (owner 2026-11-17: «بک گراند نباشه برای این»): the in-person and info boxes without a background. */
  flatBoxes?: boolean;
  vfInPersonPrice?: {
    member?: boolean;
    matched_pay_irr?: number | null;
    list_min_irr?: number | null;
    supp_invoice?: boolean;
    refused?: boolean;
  };
  variant: DoctorCardV2Variant;
  kind: DoctorCardV2Kind;
  rootRef?: React.Ref<HTMLDivElement>;
  slug: string;
  title?: string;
  subTitle?: string;
  url?: { destination?: string; title?: string; openInNewTab?: string };
  avatarSrc?: string;
  avatarAltText?: string;
  avatarVerifiedTick?: boolean;
  /**
   * The rollout's ring split (design arms only, Mohammad 2026-11-14): `blue` = the avatar ring and verified tick in the
   * blue they had before 2026-11-14; anything else = today's grey. Not used on the DR-56 landing (its own colours).
   */
  ringTone?: 'blue' | 'grey' | null;
  rateCount?: number;
  satisfactionPercent?: number;
  badges?: Array<{ title?: string; icon?: string | null }>;
  keywordTags?: { user_priority_1?: string[] };
  address?: string;
  centers?: DoctorCardV2Center[];
  price?: React.ReactNode;
  actionButtons: DoctorCardV2Action[];
  presence?: DoctorPresenceState;
  /** the earliest free online visit (search `consult_freeturn`, unix seconds), for «اولین نوبت: …» in the online box */
  consultFreeturn?: number | string | null;
  /** this doctor is in the «اولین نوبت» share (`firstTurnDoctor`): the online box shows the search time, not «آخرین بازدید» */
  firstTurn?: boolean;
  /** when the server drew this page (ms): the clock of the first draw, so the browser draws the same text */
  drawnAt?: number;
  inPersonView?: boolean;
  /** «پیش‌نمایشِ قیمت» روشن است: ردیفِ قیمتِ حضوری با عددهای نمونه و بیمه‌ی خودِ بیننده */
  pricePreview?: boolean;
  /** نسخه‌ی واقعی برای rollout: فقط داده‌ی جستجو؛ بی قیمتِ نمونه، بی تخفیف، بی «اولین نوبت: نامشخص». */
  live?: boolean;
  /** «پیشنهاد ویزیت آنلاین پذیرش۲۴»: برچسبِ بالای کارتِ پیشنهادی (کارتِ عادی ندارد). */
  topLabel?: string;
  viewerIns?: PersonIns;
  /** `doctor_<owner>_<server>` نتیجه‌ی جستجو: قیمتِ واقعیِ حضوری (realCardPrice.ts) */
  searchCardId?: string;
  /** `fee_liberation_status` نتیجه‌ی جستجو (`rollout` | `none`): پزشک در rolloutِ حق ویزیت آزاد است (realCardPrice.ts) */
  feeLiberationStatus?: string;
  /** نتیجه‌ی ریسمان برای حالتِ ۵ (فقط وقتی kind === 'external') */
  external?: RismanDoctor;
  /**
   * پزشک تماسِ تلفنیِ ویزیت آنلاین (`secure_call`) دارد. داده نشده ⇒ کارت خودش از کانال‌های پزشک می‌خواند (onlineChannels.ts)؛
   * «تلفنی» فقط وقتی می‌آید که آن داده بگوید دارد (۶ از ۴۵ پزشکِ آنلاین ندارند). «متنی» را همه دارند.
   */
  phoneCall?: boolean;
  /** ریسمان هنوز جواب نداده: جای باکس‌ها نگه داشته می‌شود */
  boxesLoading?: boolean;
  /** Set only by the DR-56 city landing rows (landingRows.tsx `cardDesign`): the card sits in a narrow sideways strip. */
  cardDesign?: DoctorCardV2Variant;
  /** DR-56, Mohammad's «درمانگران آنلاین» row: the online box alone, no «مشاهده صفحه» under it */
  onlineBoxOnly?: boolean;
  eventTrigger?: (elementName: string, elementContent: string) => void;
}

export const DoctorCardV2 = (props: DoctorCardV2Props) => {
  const { variant, slug, actionButtons, kind } = props;
  // DR-56 landing strip (mobile review 2026-11-11): a 20rem card in a sideways row, never the wide desktop layouts;
  // no save/share (they are on the profile, and a strip is swiped, not studied), at most two symptom tags.
  const onLanding = !!props.cardDesign;
  // the site's font is variable and its CSS pins "wght" with font-variation-settings, so font-weight alone draws nothing
  // lighter (Mohammad 2026-11-14: «وزن فونت ویزیت حضوری و اون امروز 6 عصر که فرقی نکرده»)
  const LIGHT_TITLE = "font-medium [font-variation-settings:'wght'_500]";
  const LIGHT_TIME = "font-normal [font-variation-settings:'wght'_400]";
  // desktop two-column layout (owner 2026-11-23): known on the server (the variant), drawn by CSS on a real desktop only
  const deskCols = !onLanding && desktopLayoutFor(variant) === 'columns';
  /** ` desk:…` classes, only on a card that has the desktop layout (no class added to any other card) */
  const dk = (classes: string) => (deskCols ? ` ${classes}` : '');
  // measured rollout: the list a design arm hid before the first paint is shown once a new card is really drawn
  // desktop grid first, in the same frame, so a revealed list never paints one column and then two
  useIsoLayoutEffect(() => ensureDesktopGrid(), []);
  // a card whose boxes still wait for risman is pending (CARD_PENDING_ATTR on its root): the list waits for it
  // every commit: a new search re-hides the list while this very card may stay mounted (same position in the list)
  useIsoLayoutEffect(() => {
    if (!props.boxesLoading) markCardsReady();
  });
  const [openTip, setOpenTip] = useState<string | null>(null);
  // قیمتِ واقعیِ حضوری (لوتولی، پزشکانِ rollout): فقط در مرورگر و بعد از نخستین نقاشی — realCardPrice.ts
  const realInPerson = useCardRealPrice(slug, props.searchCardId, props.centers, props.feeLiberationStatus);
  // «اولین نوبت: تا نیم ساعت دیگر» depends on the clock: a page the server drew is first drawn with the server's time (the
  // same text, so hydration matches), then with this phone's (a CDN copy may be older than the visit).
  const [nowMs, setNowMs] = useState(() => props.drawnAt ?? Date.now());
  useEffect(() => {
    if (props.drawnAt) setNowMs(Date.now());
  }, [props.drawnAt]);
  const [traitTip, setTraitTip] = useState({ x: 0, w: 0 });

  // طرح: کلیک هر جای صفحه تولتیپِ باز را می‌بندد.
  // iOS Safari sends no document «click» for a tap on a plain element, so a press anywhere outside a tooltip or its
  // trigger closes it too (the trigger toggles it itself).
  const ownRoot = useRef<HTMLDivElement | null>(null);
  // a tap on the card's plain parts opens the profile through the name link (profileClickThrough)
  const nameLink = useRef<HTMLAnchorElement | null>(null);
  // a tap that only closes an open badge tooltip does not also open the profile
  const tipOpenAtPress = useRef(false);
  // «تلفنی» only from the doctor's own channels (onlineChannels.ts): read once the card with an online box is on screen
  const hasOnlineVisit = kind === 'both' || kind === 'expert_both' || kind === 'online_only';
  // keyed by the doctor: a card reused for another doctor (the promoted top card on a new search) never keeps the old answer
  const [phoneRead, setPhoneRead] = useState<{ slug: string; phone: boolean } | null>(null);
  const phoneFromData = !slug ? undefined : phoneRead?.slug === slug ? phoneRead.phone : knownPhoneCall(slug);
  useEffect(() => {
    if (props.phoneCall !== undefined || !hasOnlineVisit || !slug || phoneFromData !== undefined) return;
    const node = ownRoot.current;
    let alive = true;
    const read = () =>
      void fetchPhoneCall(slug).then(v => {
        if (alive && v !== null) setPhoneRead({ slug, phone: v });
      });
    if (!node || typeof IntersectionObserver === 'undefined') {
      read();
      return () => {
        alive = false;
      };
    }
    const io = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          io.disconnect();
          read();
        }
      },
      { rootMargin: '300px 0px' },
    );
    io.observe(node);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [slug, hasOnlineVisit, props.phoneCall, phoneFromData]);
  const phoneCall = props.phoneCall ?? phoneFromData === true;
  useEffect(() => {
    if (!openTip) return;
    const close = () => setOpenTip(null);
    const closeOutside = (event: Event) => {
      const tip = event.target instanceof Element ? event.target.closest('[data-card-tip]') : null;
      if (!tip || !ownRoot.current?.contains(tip)) setOpenTip(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && setOpenTip(null);
    document.addEventListener('click', close);
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openTip]);
  const { rootRef } = props;
  const setRoot = useCallback(
    (node: HTMLDivElement | null) => {
      ownRoot.current = node;
      if (typeof rootRef === 'function') rootRef(node);
      else if (rootRef) (rootRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    },
    [rootRef],
  );

  const toggleTip = (key: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setOpenTip(current => (current === key ? null : key));
  };
  const keepTip = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const toggleTipByKey = (key: string) => (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    setOpenTip(current => (current === key ? null : key));
  };

  const online = actionButtons.find(isOnline);
  const inPerson = actionButtons.find(a => !isOnline(a));
  // محمد 2026-11-09: پیش‌فرضِ برچسب‌ها آیکون است؛ فقط نسخه‌ی «text» متن دارد
  const isIconOnlyTraits = variant !== 'text';
  const traits = traitsFromBadges(props.badges);
  const hasRating = !!Number(props.rateCount) && ratingText(props.satisfactionPercent) !== '';
  const specialties = String(props.subTitle ?? '')
    .split(/\s*[,،]\s*/)
    .filter((specialty, index, all) => !!specialty && all.indexOf(specialty) === index);
  const keywords = props.keywordTags?.user_priority_1 ?? [];
  // محمد 2026-11-09: «آنلاین: …» و «اولین نوبت: …» همیشه هستند؛ اگر داده نیست «نامشخص» (چیدمان به هم نمی‌ریزد).
  // حضور تا جوابِ n8n نیامده «…» است تا «نامشخص» یک لحظه هم دروغ نگوید. در نمای حضوری (`inPersonView`) مثلِ کارتِ فعلی بی «آنلاین».
  const UNKNOWN = 'نامشخص';
  // محمد 2026-11-09: «اگر پزشک انلاین و اماده مشاوره بود هم فقط همین جمله رو باید بنویسی بدون اخرین بازدید».
  // محمد 2026-11-11 (طرحِ عمودی): «آنلاین و آماده مشاوره» ← «آنلاین و آماده ویزیت».
  const isStack = variant === 'stack';
  const flat = !!props.flatBoxes;
  const LIVE = isStack ? 'آنلاین و آماده ویزیت' : 'آنلاین و آماده مشاوره';
  // محمد 2026-11-15: «انلاین و اماده مشاوره نمیخوام بزارش روی آماده شروع ویزیت، اگر تا یه ربع بعد بود اولین نوبتش» (کارت‌های خودش؛ DR-56 همان LIVE)
  const READY = 'آماده شروع ویزیت';
  // محمد 2026-11-13: «پاسخ رو بنویسه»، 2026-11-15: با برچسبِ «اولین نوبت: …» و زمانِ دقیق (`onlineFirstTurn`) — کارت‌های خودِ محمد (افقی و عمودی)، نه
  // «آخرین بازدید» از حضورِ حامی. داده از قبل در `top_title`ِ دکمه‌ی آنلاین است: بی درخواستِ تازه و بی «…» تا رسیدنِ جواب.
  // «پاسخ: آنلاین و آماده مشاوره» همان جمله‌ی سبزِ بی برچسب می‌ماند (11-09). صفحه‌ی DR-56 (`onLanding`) دست نخورده.
  const onlineReply = splitTopTitle(online?.top_title);
  // only when search shows a time at all (no «پاسخ» ⇒ no time: too old, or switched off by the site's own flag)
  const onlineFirstTime = onlineReply ? onlineFirstTurn(props.consultFreeturn, nowMs) : null;
  const onlineTime = props.inPersonView
    ? null
    : props.firstTurn
    ? onlineFirstTime === 'now' || (!onlineFirstTime && onlineReply && /آنلاین و آماده مشاوره/.test(onlineReply.value))
      ? { label: '', value: READY }
      : { label: 'اولین نوبت: ', value: onlineFirstTime ?? onlineReply?.value ?? UNKNOWN }
    : props.presence?.presence?.online
    ? { label: '', value: LIVE }
    : lastSeenValue(props.presence?.presence?.last_seen) ?? { label: 'آخرین بازدید: ', value: props.presence?.resolved ? UNKNOWN : '…' };
  // نسخه‌ی واقعی (`?doctor_card_live=`، محمد 2026-11-09): «چیزی به نام نامشخص نداریم … برای ویزیت حضوری». نوبتِ خالی هست ⇒
  // همان «اولین نوبت: …» جستجو؛ نیست ⇒ ردیف اصلاً نیست. «تکمیل نوبت» نمی‌آید: در داده‌ی جستجو پزشکی که نوبتش پر شده
  // با پزشکی که نوبت‌دهیِ اینترنتیِ حضوری ندارد یکی است (هر دو top_title خالی و presence_freeturn=null) و API تازه‌ای صدا نمی‌زنیم.
  // محمد 2026-11-12: «یه سری کارت پزشک … نه ساعت دارن نه هیچی ولی بازم دکمه ویزیت حضوری دارن» ⇒ «فعلاً نوبت اینترنتی ندارد»
  // (برای «پر است» و «نوبت‌دهیِ اینترنتی ندارد» هر دو درست؛ «فعلاً» چون داده‌ی جستجو کمی دیر به‌روز می‌شود) و لمس به صفحه‌ی
  // پزشک می‌رود، نه به نوبت‌گیری (که «نوبت پزشک پر شده» نشان می‌داد). فقط نسخه‌ی واقعی؛ پیش‌نمایش‌ها دست نخورده.
  // محمد 2026-11-16: «فعلاً» برداشته شد (برای «پر است» و «نوبت‌دهی ندارد» هر دو درست).
  const NO_SLOT = 'نوبت اینترنتی ندارد';
  const inPersonSlot = splitTopTitle(inPerson?.top_title);
  // صفحه‌ی تخصص و شهر (DR-56، `cardDesign`) مالِ آقای قانع است و دست نمی‌خورد (محمد 2026-11-11: «کاری به اون صفحه تخصص نداشته باش»).
  const noSlot = !!props.live && !props.cardDesign && !!inPerson && !inPersonSlot;
  const inPersonTime = inPersonSlot ?? (noSlot ? { label: '', value: NO_SLOT } : props.live ? null : { label: 'اولین نوبت: ', value: UNKNOWN });
  // محمد 2026-11-14: «امروز 5 عصر هم کلفته باید نازک تر بشه هم وزن اولین نوبت» (DR-56 دست نمی‌خورد)
  const inPersonTimeKnown = onLanding ? 'text-[#314158] font-semibold' : `text-[#314158] ${LIGHT_TIME}`;
  const timeValueClass = (value: string, known: string) =>
    value === UNKNOWN || value === '…' || value === NO_SLOT
      ? 'text-[#90a1b9] font-medium'
      : value === LIVE || value === READY
      ? 'text-[#059669] font-semibold'
      : known;
  // نقطه‌ی سبز فقط وقتی پزشک همین حالا آنلاین است
  const liveDot = (onlineTime?.value === LIVE || onlineTime?.value === READY) && (
    <i aria-hidden className="inline-block w-1.5 h-1.5 rounded-full bg-[#10b981] ml-1 align-middle ring-2 ring-[#d1fae5]" />
  );
  const amount = priceAmount(props.price);
  const profileHref = cleanLink(props.url?.destination);
  // محمد ۲۰۲۵-۱۱-۲۵: لینک‌های متنیِ تخصص فقط وقتی پروفایلی هست (cleanLink بدونِ url «#» می‌دهد)
  // محمد ۲۰۲۵-۱۱-۲۵: آدرسِ خامِ پروفایل برای لینک‌های متنیِ تخصص — همانِ لینکِ نام (با پارامترهایی مثل `?ref=…`).
  const specialtyHref = props.url?.destination?.startsWith('/center/https')
    ? props.url.destination.slice(8, -1)
    : props.url?.destination;
  const specialtyLinkHref = specialtyHref ? specialtyHref : undefined;
  // DR-56 cards (live 2026-11-12): a photo that fails to load showed its alt text (the doctor's name) inside the circle;
  // there the placeholder is drawn instead.
  const [avatarBroken, setAvatarBroken] = useState(false);
  const avatar = onLanding && avatarBroken ? undefined : realAvatar(props.avatarSrc);
  // محمد 2026-11-16: no text is added to the name (a «(کارشناس)» suffix was never asked for); the expert state (kind) only colours the boxes.
  const name = props.title;
  // Personal preview only (?role_badge_navid=1, owner 2026-11-19): a registry-verified nurse gets the blue ring and one
  // small «✓ پرستار» label in place of the corner tick.
  const nurseRole = useCardNurseRole(slug, props.title);
  const isNurse = nurseRole?.role === 'nurse';
  // محمد 2026-11-11 (طرحِ عمودی): «یکم وزن فونت اسم رو کمتر کن … فقط یکم» — فونتِ متغیر: ۸۰۰ ← ۷۵۰.
  // like the site's own weight classes (globals.css), the variable font's axis is set too, so no inherited weight wins.
  const nameWeight =
    isStack
      ? "font-[750] [font-variation-settings:'wght'_750]"
      : 'font-extrabold';

  // حالتِ ۴: آدرسِ داخلِ کادر نامِ بیمارستان است
  // محمد 2026-11-16: «لطفا ادرس رو همونی که سرچ میفرسته بزن» — every card shows search's own address, as today's card does.
  const address = displayAddress(props.address);

  const go = (a?: DoctorCardV2Action) => () => props.eventTrigger?.('action-button', a?.title ?? '');

  /* ----- تکه‌های مشترکِ طرح ----- */

  // آدرس: یک تکه‌ی کوتاه + «⋯» که معلوم باشد لمس‌شدنی است؛ لمس = تولتیپِ آدرسِ کامل (طرح). `end`: در ستونِ چپِ باکسِ تک.
  const renderInlineAddress = (keySuffix: string, opts: { end?: boolean; inline?: boolean; max?: number; className?: string } = {}) => {
    if (!address) return null;
    const tipKey = `addr-${keySuffix}`;
    // DR-56 landing strip (mobile review 2026-11-11): only the first piece (the neighbourhood or the street), never a word cut
    // in half by the narrow strip; the whole address stays one tap away on «⋯».
    const firstPiece = onLanding ? address.split(/\s*[،,]\s*/)[0] : '';
    const short =
      onLanding && firstPiece
        ? {
            text: shortAddress(firstPiece, opts.max).text,
            // «⋯» only when there is really more (not for a trailing «،»)
            cut: /[^\s،,.]/.test(address.trim().slice(firstPiece.length)) || shortAddress(firstPiece, opts.max).cut,
          }
        : shortAddress(address, opts.max);
    return (
      <div className={`relative min-w-0 ${opts.inline ? '' : 'mt-1 px-0.5'}${opts.className ?? ''}`}>
        {/* محمد 2026-11-09: «فقط در صورتی که روی سه نقطه کلیک میشه باید اون تولتیپه باز بشه؛ اگر روی متن زده بشه باید بره داخل
            بخش مورد نظر». متنِ آدرس تولتیپ نیست و لمسش به همان مقصدِ کادر می‌رود؛ فقط «…» تولتیپ را باز می‌کند. */}
        <span className="flex items-center gap-1 text-[10.5px] md:text-[11.5px] text-[#62748e] min-w-0">
          <MapPin className="w-3 h-3 text-[#90a1b9] shrink-0" strokeWidth={1.75} />
          <FitText text={short.text} />
          {short.cut && (
            <span
              role="button"
              tabIndex={0}
              aria-label={`آدرس کامل: ${address}`}
              aria-expanded={openTip === tipKey}
              data-card-tip=""
              onClick={toggleTip(tipKey)}
              onKeyDown={toggleTipByKey(tipKey)}
              title="مشاهده کامل آدرس"
              // محمد 2026-11-09: «سه نقطه مینی‌مال تر و بهتر، الان یکم کجه». سه نقطه‌ی هندسی (نه نویسه‌ی «⋯» که در فونتِ سایت
              // بالاتر از وسط می‌نشیند)، دقیقاً وسطِ یک قرصِ کمرنگ. سطحِ لمس بزرگ‌تر از خودِ قرص.
              data-address-more=""
              className="relative shrink-0 inline-flex items-center justify-center gap-[2px] h-3 px-[4px] rounded-full bg-[#f1f5f9] text-[#90a1b9] hover:text-[#314158] hover:bg-[#e2e8f0] transition-colors cursor-pointer before:absolute before:-inset-2 before:content-['']"
            >
              <i className="block w-[3px] h-[3px] rounded-full bg-current" />
              <i className="block w-[3px] h-[3px] rounded-full bg-current" />
              <i className="block w-[3px] h-[3px] rounded-full bg-current" />
            </span>
          )}
        </span>

        {openTip === tipKey && (
          <div
            data-card-tip=""
            onClick={keepTip}
            className={`absolute bottom-6 ${
              opts.end ? 'left-0' : 'right-0'
            } w-56 bg-[#0f172b] text-white rounded-lg p-2.5 text-[10.5px] leading-[18px] shadow-xl z-50 text-right border border-[#314158] whitespace-normal`}
          >
            <div className="flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#51a2ff] shrink-0 mt-0.5" />
              <span>{address}</span>
            </div>
          </div>
        )}
      </div>
    );
  };

  // محمد 2026-11-09: «هرجا که تخفیف هست باید یه i مینیمال و بهتر باشه» و «سمت راست قیمت خط خورده بزارش» — در همه‌ی طرح‌ها،
  // هم پاورقیِ طرحِ اول هم قیمتِ هم‌ردیفِ تیتر (تکی‌ها و طرحِ دوم). ترتیبِ راست‌به‌چپ: i، قیمتِ خط‌خورده، مبلغ، تومان.
  const PRICE_TIP = 'price';
  const discountInfo = (amountFree: number, share: number, tipSide: 'left' | 'right') => (
    <>
      <button
        type="button"
        data-card-tip=""
        onClick={toggleTip(PRICE_TIP)}
        title="جزئیات کسر بیمه"
        aria-label="جزئیات کسر بیمه"
        aria-expanded={openTip === PRICE_TIP}
        // محمد 2026-11-09: «دکمه i هنوزم بد هست». دایره‌ی توپُرِ کم‌رنگ (نه حلقه‌ی نازک)، «i» پررنگ‌تر و دقیقاً وسط؛ سطحِ لمسِ بزرگ‌تر.
        className={`relative shrink-0 w-[15px] h-[15px] md:w-4 md:h-4 rounded-full flex items-center justify-center transition-colors cursor-pointer before:absolute before:-inset-2 before:content-[''] ${
          openTip === PRICE_TIP ? 'bg-[#2563EB] text-white' : 'bg-[#e8eef6] text-[#62748e] hover:bg-[#dbeafe] hover:text-[#2563EB]'
        }`}
      >
        <svg viewBox="0 0 8 8" width="7" height="7" aria-hidden fill="currentColor">
          <circle cx="4" cy="1.15" r="1.05" />
          <rect x="3.1" y="3" width="1.8" height="5" rx="0.9" />
        </svg>
      </button>
      <s className="text-[10.5px] md:text-[11.5px] text-[#90a1b9] font-normal tracking-tight line-through decoration-[#62748e] [text-decoration-thickness:1px]">
        {faMoney(amountFree)}
      </s>
      {openTip === PRICE_TIP && (
        <div
          data-card-tip=""
          onClick={keepTip}
          className={`absolute bottom-6 ${
            tipSide === 'left' ? 'left-0' : 'right-0'
          } w-48 bg-[#0f172b] text-white rounded-lg p-2 text-[10.5px] leading-4 shadow-xl z-50 text-right border border-[#314158] font-normal`}
        >
          <i
            aria-hidden
            className={`absolute -bottom-[5px] ${tipSide === 'left' ? 'left-3' : 'right-1'} w-2.5 h-2.5 rotate-45 bg-[#0f172b] border-b border-r border-[#314158]`}
          />
          <div className="flex items-center justify-between text-[#cad5e2] border-b border-[#314158] pb-1 mb-1">
            <span>تعرفه آزاد:</span>
            <span className="font-bold text-white inline-flex items-center gap-0.5">
              {faMoney(amountFree)}
              <Toman />
            </span>
          </div>
          <div className="flex items-center justify-between text-[#00d492] font-bold">
            <span>سهم بیمه:</span>
            <span className="inline-flex items-center gap-0.5">
              {faMoney(amountFree - share)}-
              <Toman />
            </span>
          </div>
        </div>
      )}
    </>
  );
  // نشانه‌ی رسمیِ تومانِ پذیرش۲۴ (`atom/toman`)، نه واژه‌ی «تومان» — محمد 2026-11-09
  const tomanSign = <Toman className="text-[11px] md:text-[12px] text-[#90a1b9]" />;

  const vfServerSample =
    props.vfInPersonPrice?.member && props.vfInPersonPrice.matched_pay_irr != null
      ? {
          price: Math.round((props.vfInPersonPrice.list_min_irr ?? props.vfInPersonPrice.matched_pay_irr) / 10),
          share: Math.round(props.vfInPersonPrice.matched_pay_irr / 10),
          suppInvoice: Boolean(props.vfInPersonPrice.supp_invoice),
        }
      : null;

  // طرح: قیمتِ آزادِ خط‌خورده + «i» (تعرفه آزاد / سهم بیمه) + مبلغِ این بیمار. فقط در «پیش‌نمایشِ قیمت» داده دارد.
  const sample = props.pricePreview ? sampleVisitPrice(slug) : null;
  // قیمتِ واقعی بیرون از پیش‌نمایش: فقط در همان ردیفِ تیترِ «ویزیت حضوری» (بی خطِ تازه، پس بی جابه‌جاییِ صفحه)، قیمتِ فهرست
  // بی برآوردِ بیمه (هر کارت یک درخواستِ برآوردِ کوکی‌دار نمی‌فرستد).
  const inlineSample = vfServerSample ? { price: vfServerSample.price } : (sample ?? realInPerson);
  const inlineIns = sample ? props.viewerIns : undefined;
  const resolveInlineShare = (s: { price: number }) =>
    vfServerSample ? vfServerSample.share : personShare(s as any, inlineIns).share;
  // محمد 2026-11-20: «بجز کارد قدیمی کنار هم هم براش بزار» — کادرِ حضوریِ کنارِ هم همان پانویسِ قیمت را می‌گیرد (فقط پزشکِ فلگ).
  const renderInPersonPriceFooter = (borderClass: string, priceColor: string) => {
    if (!inlineSample) return null;
    const share = resolveInlineShare(inlineSample);
    return (
      <div
        className={`mt-1.5 pt-1 border-t ${borderClass} flex items-center justify-between px-0.5`}
        {...(sample || vfServerSample ? {} : { 'data-real-visit-price': '' })}
      >
        <div className="flex items-center gap-1 relative">
          {share < inlineSample.price && discountInfo(inlineSample.price, share, 'right')}
          {vfServerSample?.suppInvoice && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">فاکتوری</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <span className={`font-bold ${priceColor} text-[12.5px] md:text-[14px] tracking-tight`}>{faMoney(share)}</span>
          {tomanSign}
        </div>
      </div>
    );
  };

  // باکسِ تکِ حضوری: قیمت در همان ردیفِ تیتر (فقط پیش‌نمایشِ قیمت)
  const inlineInPersonPrice = (() => {
    if (!inlineSample) return null;
    const share = resolveInlineShare(inlineSample);
    return (
      <span className="relative flex items-center gap-1 shrink-0" {...(sample || vfServerSample ? {} : { 'data-real-visit-price': '' })}>
        {share < inlineSample.price && discountInfo(inlineSample.price, share, 'left')}
        <span className="font-bold text-[#0f172b] text-[12px] md:text-[13.5px] tracking-tight">{faMoney(share)}</span>
        {tomanSign}
      </span>
    );
  })();

  const chevronFilled = (
    <div
      className={`w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0 ${SHADOW_XS} group-hover:scale-105 transition-transform`}
    >
      <ChevronLeft className="w-3 h-3" strokeWidth={2.5} />
    </div>
  );
  const chevronPlain = (hover: string) => (
    <div className={`w-5 h-5 flex items-center justify-center shrink-0 text-[#90a1b9] ${hover} transition-colors`}>
      <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2.25} />
    </div>
  );
  const chatCall = (
    // محمد 2026-11-09: «عبارت چت و تماس خوب نیست … بنویس متنی تلفنی ایکون چتش رو بهتر کن»
    <div className="flex items-center gap-2 text-[10.5px] md:text-[11.5px] text-[#62748e] shrink-0">
      <span className="inline-flex items-center gap-1">
        <MessageCircleMore className="w-3 h-3 md:w-3.5 md:h-3.5 text-[#2563EB]" strokeWidth={2} />
        <span>متنی</span>
      </span>
      {/* محمد 2026-11-10: «برای همه تلفنی رو نشون می‌دیم … همه تلفنی ندارن». نمونه‌ی ۴۵ پزشکِ ویزیت آنلاین (drprofile
          online-channels): ۳۹ نفر `secure_call` داشتند و ۶ نفر نه؛ پیام‌رسان (متنی) را همه. داده‌ی جستجو کانال ندارد و خواندنش برای
          هر کارت درخواستِ تازه است (قاعده: بی API تازه)؛ پس «تلفنی» فقط وقتی می‌آید که `phoneCall` واقعاً از داده برسد. */}
      {phoneCall && (
        <>
          <span className="text-[#cad5e2]">•</span>
          <span className="inline-flex items-center gap-1">
            <Phone className="w-3 h-3 md:w-3.5 md:h-3.5 text-[#2563EB]" strokeWidth={2} />
            <span>تلفنی</span>
          </span>
        </>
      )}
    </div>
  );
  const onlineTitle = (
    <div className="flex items-center justify-between gap-1">
      {/* محمد 2026-11-10: «CTA ویزیت آنلاین یکم قابل‌توجه‌تر، ولی زیاد نشه» — عنوانش آبی، کادرش یک درجه پررنگ‌تر */}
      <div className="flex items-center gap-1.5 text-[13px] [@media(max-width:359px)]:text-[12px] md:text-[14px] font-bold text-[#1D4ED8] whitespace-nowrap min-w-0">
        <MessagesSquare className="w-3.5 h-3.5 text-[#2563EB] [@media(max-width:359px)]:hidden" strokeWidth={2} />
        <span>ویزیت آنلاین</span>
      </div>
      {chevronFilled}
    </div>
  );
  const onlinePriceRow = props.price ? (
    <div className="mt-1.5 pt-1 border-t border-[#bedaff99] flex items-center justify-end gap-1 px-0.5">
      {amount ? (
        <>
          <span className="font-bold text-[#1E3A8A] text-[12.5px] md:text-[14px] tracking-tight">{amount}</span>
          {tomanSign}
        </>
      ) : (
        <span className="font-bold text-[#1E3A8A] text-[12.5px] md:text-[14px] tracking-tight">{props.price}</span>
      )}
    </div>
  ) : null;
  const onlinePriceInline = props.price ? (
    <span className="flex items-center gap-1 shrink-0">
      {amount ? (
        <>
          <span className="font-bold text-[#1E3A8A] text-[12px] md:text-[13.5px] tracking-tight">{amount}</span>
          {tomanSign}
        </>
      ) : (
        <span className="font-bold text-[#1E3A8A] text-[12px] md:text-[13.5px] tracking-tight">{props.price}</span>
      )}
    </span>
  ) : null;
  const onlineTimeText = onlineTime && (
    <span className="text-[11px] md:text-[12px] text-[#62748e] truncate">
      {liveDot}
      {onlineTime.label && <span>{onlineTime.label}</span>}
      <strong className={timeValueClass(onlineTime.value, 'text-[#314158] font-semibold')}>{onlineTime.value}</strong>
    </span>
  );
  const titleLabel = (icon: React.ReactNode, label: string) => (
    <div
      className={`flex items-center gap-1.5 text-[13px] [@media(max-width:359px)]:text-[12px] md:text-[14px] whitespace-nowrap min-w-0 ${
        label === 'ویزیت آنلاین'
          ? 'font-bold text-[#1D4ED8]'
          : // محمد 2026-11-14: «یکم ضخامت تیتر ویزیت حضوری کمتر بشه» (DR-56 دست نمی‌خورد)
            `${label === 'ویزیت حضوری' && !onLanding ? LIGHT_TITLE : 'font-semibold'} text-[#314158]`
      }`}
    >
      {icon}
      <span>{label}</span>
    </div>
  );
  const firstTurn = inPersonTime && (
    <div className="text-right text-[11px] md:text-[12px] text-[#62748e] mt-1 px-0.5 truncate">
      {inPersonTime.label && (
        <span>
          {/^اولین\s/.test(inPersonTime.label) ? (
            <>
              <span className="[@media(max-width:359px)]:hidden">اولین </span>
              {inPersonTime.label.replace(/^اولین\s/, '')}
            </>
          ) : (
            inPersonTime.label
          )}
        </span>
      )}
      {/* محمد 2026-11-10: «کلمه‌ی تا ۵ ساعت دیگر رو آبی کردی چرا؟» — همان رنگِ «آخرین بازدید»، فقط پررنگ‌تر */}
      <strong className={timeValueClass(inPersonTime.value, inPersonTimeKnown)}>{inPersonTime.value}</strong>
    </div>
  );
  const inPersonTitle = (label: string, chevron: React.ReactNode) => (
    <div className="flex items-center justify-between gap-1">
      <div className={`flex items-center gap-1.5 text-[13px] [@media(max-width:359px)]:text-[12px] md:text-[14px] ${onLanding ? 'font-semibold' : LIGHT_TITLE} text-[#314158] whitespace-nowrap min-w-0`}>
        <Building2 className="w-3.5 h-3.5 text-[#2563EB] [@media(max-width:359px)]:hidden" strokeWidth={2} />
        <span>{label}</span>
      </div>
      {chevron}
    </div>
  );

  /* ----- باکس‌ها بر اساسِ حالت ----- */

  const onlineBox = (
    <Link
      href={cleanLink(online?.url)}
      onClick={go(online)}
      className={`rounded-lg px-2.5 py-2 border border-[#7DB0FA] bg-[#E8F0FF] hover:bg-[#DCE8FF] flex flex-col justify-between transition-all cursor-pointer group ${SHADOW_XS}`}
    >
      <div>
        {onlineTitle}
        {onlineTime && (
          <div className="text-right text-[11px] md:text-[12px] text-[#62748e] mt-1 px-0.5 truncate">
            {liveDot}
            {onlineTime.label && <span>{onlineTime.label}</span>}
            <strong className={timeValueClass(onlineTime.value, 'text-[#314158] font-semibold')}>{onlineTime.value}</strong>
          </div>
        )}
        <div className="mt-1 px-0.5">{chatCall}</div>
      </div>
      {onlinePriceRow}
    </Link>
  );

  const wide = variant === 'wide';
  // طرحِ دوم و سوم: خدمت‌ها زیرِ هم؛ در ستونِ نوبت‌گیریِ دسکتاپ دو باکسِ نوبتِ خارجی هم زیرِ هم
  const stacked = variant === 'stack' || wide;
  const gap =
    `grid grid-cols-2 gap-2 md:gap-3 mt-2.5${stacked ? ' md:grid-cols-1 md:gap-2' : ''}${dk('desk:mt-0')}`;
  // one box alone: in the side column it fills it; under the profile it keeps the width of one of the two boxes
  // `columns`: the box column is the card's left column, so no top margin
  const single = `mt-2.5${dk('desk:mt-0')}`;
  // آقای قانع، پیش‌نمایشِ قیمت (`?visit_price_preview=1`): دکمه‌ی حضوریِ کارت پروفایل را رد می‌کند و مثلِ دکمه‌ی پروفایل
  // مستقیم به نوبت‌گیری (یا برگه‌ی «انتخاب مرکز درمانی») می‌رود — همان `BookingTapMark` روی باکسِ حضوریِ این کارت.
  // نسخه‌ی واقعی هم (محمد 2026-11-09: «کاری که اون کرده رو پیدا کنی … همونو بیاری»): همان کدِ آقای قانع، بی‌تغییر.
  // بی نوبتِ خالی (`noSlot`) نوبت‌گیری نیست: لینکِ خودِ کادر (صفحه‌ی پزشک) کار می‌کند.
  const bookingTap = (props.pricePreview || props.live) && !noSlot;
  // محمد 2026-11-09: «وقتی میزنم روش دیگه این صفحه نمیره … تا ضربدر نزدم نمیره … دیگه نمیتونم مطبه رو انتخاب کنم». پنجره‌ی
  // «انتخاب مرکز درمانی» در درختِ React داخلِ لینکِ همین کادر است: کلیکِ هر مرکز به onClickِ لینک هم می‌رسید و Next به پروفایل
  // می‌رفت و رفتن به نوبت‌گیری را قطع می‌کرد (دکمه‌ها هم «مشغول» می‌ماندند). کلیک‌های پنجره همین‌جا می‌ایستند؛ کدِ آقای قانع دست نخورده.
  // With the booking tap (Mr. Ghane's `BookingTapMark`) the box's own click never runs: his native capture listener stops
  // it before the link. The card's click event (`search_click_position` through eventTrigger, the CTR of every arm) is
  // then sent in React's capture phase, which runs before it — once per tap on the box itself, not for its tooltips
  // («…», «i») and not for the centre sheet, which sits inside this link only in React's tree.
  const inPersonClick = bookingTap
    ? {
        onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
          const target = event.target as Element;
          if (!event.currentTarget.contains(target) || target.closest?.('[data-card-tip]')) return;
          // a tap the booking tap ignores (it is already taking the visitor to booking) is not a click in the numbers
          if ((event.currentTarget as Element).closest?.('[data-tap-busy]')) return;
          go(inPerson)();
        },
      }
    : { onClick: go(inPerson) };
  const inPersonTap = bookingTap ? (
    <span className="contents" onClick={event => event.stopPropagation()}>
      <BookingTapMark slug={slug} openOnly={!!props.live} />
    </span>
  ) : null;
  const vppBox = bookingTap ? ' vpp-box' : '';
  // محمد 2026-11-09: کوتاه‌تر؛ «چت و تماس» سمتِ راستِ کادر. ردیف ۱: تیتر … قیمت + دکمه. ردیف ۲: چت/تماس … «آنلاین: …».
  const renderOnlineRow = (timeUnderTitle: boolean) => (
    <Link
      href={cleanLink(online?.url)}
      onClick={go(online)}
      className={`block rounded-lg ${
        isStack ? 'px-[11px] py-[9px] border-2' : 'px-3 py-2.5 border'
      } border-[#7DB0FA] bg-[#E8F0FF] hover:bg-[#DCE8FF] transition-all cursor-pointer group ${SHADOW_XS}`}
    >
      <div className="flex items-center justify-between gap-2">
        {titleLabel(
          <MessagesSquare className="w-3.5 h-3.5 text-[#2563EB] [@media(max-width:359px)]:hidden" strokeWidth={2} />,
          'ویزیت آنلاین',
        )}
        <div className="flex items-center gap-2 shrink-0">
          {onlinePriceInline}
          {chevronFilled}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 mt-1.5 px-0.5">
        {timeUnderTitle ? onlineTimeText ?? <span /> : chatCall}
        {timeUnderTitle ? chatCall : onlineTimeText}
      </div>
    </Link>
  );
  // تکی (فقط آنلاین) و طرحِ دوم یکسان: «آخرین بازدید» زیرِ تیتر، متنی/تلفنی سمتِ چپ. محمد 2026-11-10 (جای قبلیِ 11-09، سمتِ راست، را
  // برگرداند): «چرا جای اینو عوض کردی؟ … من میخوام همون متنی و تلفنی سمت چپ خودش باشه».
  const onlineRow = renderOnlineRow(true);
  // محمد 2026-11-09: بیمارستان همان «ویزیت حضوری» است (فقط آدرسش نامِ بیمارستان)؛ ردیف ۱: تیتر … (قیمت در پیش‌نمایش) + دکمه.
  // ردیف ۲: اولین نوبت … آدرسِ کوتاه.
  const inPersonRow = (
    <Link
      href={cleanLink(inPerson?.url)}
      {...inPersonClick}
      // محمد 2026-11-11 (طرحِ عمودی): رنگِ پس‌زمینه و سایه‌ی «ویزیت حضوری» برداشته شد؛ فقط همین دکمه.
      className={
        isStack
          ? `block rounded-lg px-3 py-2.5 border border-[#e2e8f0e6] hover:border-[#8ec5ff] transition-all cursor-pointer group${vppBox}`
          : flat
          ? `block rounded-lg px-3 py-2.5 border border-[#e2e8f0e6] hover:border-[#8ec5ff] transition-all cursor-pointer group${vppBox}`
          : `block rounded-lg px-3 py-2.5 border border-[#e2e8f0e6] bg-[#f8fafcb3] hover:bg-[#f1f5f9b3] hover:border-[#8ec5ff] transition-all cursor-pointer group ${SHADOW_2XS}${vppBox}`
      }
    >
      {inPersonTap}
      <div className="flex items-center justify-between gap-2">
        {titleLabel(<Building2 className="w-3.5 h-3.5 text-[#2563EB] [@media(max-width:359px)]:hidden" strokeWidth={2} />, 'ویزیت حضوری')}
        <div className="flex items-center gap-2 shrink-0">
          {inlineInPersonPrice}
          <div
            className={`w-5 h-5 rounded-full ${
              onLanding ? 'bg-[#e2e8f0cc] group-hover:bg-[#2563EB] group-hover:text-white' : 'group-hover:text-[#2563EB]' // محمد 2026-11-14: «اون حاله پس زمینه دور فلش حضوری هم بردار»
            } text-[#45556c] flex items-center justify-center shrink-0 transition-colors`}
          >
            <ChevronLeft className="w-3 h-3" strokeWidth={2.5} />
          </div>
        </div>
      </div>
      {(inPersonTime || address) && (
        <div className="flex items-center justify-between gap-3 mt-1.5 px-0.5">
          {inPersonTime ? (
            <span className={`text-[11px] md:text-[12px] text-[#62748e] truncate shrink-0 max-w-[55%]${dk('desk:shrink desk:min-w-0 desk:max-w-full')}`}>
              {inPersonTime.label && <span>{inPersonTime.label}</span>}
              <strong className={timeValueClass(inPersonTime.value, inPersonTimeKnown)}>{inPersonTime.value}</strong>
            </span>
          ) : (
            <span />
          )}
          {/* desktop: the address is the profile column's one line, not repeated in the box */}
          {renderInlineAddress('in-person-row', { end: true, inline: true, className: dk('desk:hidden') })}
        </div>
      )}
    </Link>
  );

  const viewPageBox = (
  <Link
    href={profileHref}
    onClick={() => props.eventTrigger?.('action-button', 'مشاهده صفحه')}
    className={`block rounded-lg px-3 py-2.5 border border-[#e2e8f0] bg-white hover:border-[#8ec5ff] transition-colors cursor-pointer group ${SHADOW_2XS}`}
    data-testid="card-view-page"
  >
    <div className="flex items-center justify-between gap-2">
      {titleLabel(<User className="w-3.5 h-3.5 text-[#2563EB] [@media(max-width:359px)]:hidden" strokeWidth={2} />, 'مشاهده صفحه')}
      {chevronPlain('group-hover:text-[#155dfc]')}
    </div>
    <div className="mt-1.5 px-0.5 text-[11px] md:text-[12px] text-[#62748e] truncate">نظرات بیماران و اطلاعات کامل پزشک</div>
  </Link>
  );

  // باکسِ «اطلاعات»: پزشکی که نوبتِ اینترنتی ندارد. پیش‌نمایش‌ها همان قبلی؛ نسخه‌ی واقعی (محمد 2026-11-16): تیتر «مشاهده صفحه»،
  // بی‌پس‌زمینه مثلِ کادرهای دیگرِ همان طرح، بی «تلفن و ساعت کاری».
  const liveInfo = !!props.live && !onLanding;
  const renderInfoBox = (href: string, onClick: () => void) => (
    <Link
      href={href}
      onClick={onClick}
      data-testid={liveInfo ? 'card-info-box' : undefined}
      className={
        liveInfo
          ? `block rounded-lg px-3 py-2.5 border border-[#e2e8f0e6] ${isStack || flat ? '' : `bg-white ${SHADOW_2XS} `}hover:border-[#cad5e2] transition-all cursor-pointer group`
          : flat
          ? `block rounded-lg px-3 py-2.5 border border-[#e2e8f0e6] hover:border-[#cad5e2] transition-all cursor-pointer group`
          : `block rounded-lg px-3 py-2.5 border border-[#e2e8f0e6] bg-[#f8fafcb3] hover:bg-[#f1f5f9b3] hover:border-[#cad5e2] transition-all cursor-pointer group ${SHADOW_2XS}`
      }
    >
      <div className="flex items-center justify-between gap-2">
        {titleLabel(
          liveInfo ? (
            <User className="w-3.5 h-3.5 text-[#62748e] [@media(max-width:359px)]:hidden" strokeWidth={2} />
          ) : (
            <Info className="w-3.5 h-3.5 text-[#62748e] [@media(max-width:359px)]:hidden" strokeWidth={2} />
          ),
          liveInfo ? 'مشاهده صفحه' : 'آدرس و اطلاعات بیشتر',
        )}
        {liveInfo ? (
          chevronPlain('group-hover:text-[#45556c]')
        ) : (
          <div className="w-5 h-5 rounded-full bg-[#e2e8f0cc] text-[#45556c] group-hover:bg-[#45556c] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
            <ChevronLeft className="w-3 h-3" strokeWidth={2.5} />
          </div>
        )}
      </div>
      {liveInfo ? (
        // محمد 2026-11-16: «تلفن» نه؛ زیرِ تیتر «نوبت اینترنتی ندارد» تا معلوم باشد لمس به نوبت‌گیری نمی‌رود؛ آدرس اگر هست.
        <div className="flex items-center justify-between gap-3 mt-1.5 px-0.5">
          <span className="text-[11px] md:text-[12px] text-[#90a1b9] font-medium truncate shrink-0 max-w-[55%]">{NO_SLOT}</span>
          {renderInlineAddress('more-info', { end: true, inline: true })}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 mt-1.5 px-0.5">
          <span className="inline-flex items-center gap-1 text-[11px] md:text-[12px] text-[#62748e] shrink-0">
            <Phone className="w-3 h-3 text-[#90a1b9]" strokeWidth={1.75} />
            <span>تلفن و ساعت کاری</span>
          </span>
          {renderInlineAddress('more-info', { end: true, inline: true })}
        </div>
      )}
    </Link>
  );
  // محمد 2026-11-16: «اگر ندارد چرا اصلا باید دکمه ویزیت حضوری نمایش داده بشه» — بی نوبتِ خالیِ حضوری، کادرِ حضوری نیست و
  // باکسِ «مشاهده صفحه» جایش است (صفحه‌ی پزشک؛ همان مقصدی که کادرِ حضوری بی‌نوبت داشت). اگر آنلاین هم هست، فقط کادرِ آنلاین (11-16).
  const noSlotInfo = noSlot
    ? renderInfoBox(props.url?.destination ? profileHref : viewPageLink({ slug, url: props.url }) ?? cleanLink(inPerson?.url), () => props.eventTrigger?.('action-button', 'مشاهده صفحه'))
    : null;

  let boxes: React.ReactNode = null;

  if ((kind === 'both' || kind === 'expert_both') && noSlotInfo) {
    // محمد 2026-11-16: آنلاین + حضوریِ بی‌نوبت ⇒ فقط کادرِ آنلاین (باکسِ اطلاعات نه).
    boxes = <div className={single}>{onlineRow}</div>;
  } else if ((kind === 'clinic' || kind === 'hospital') && noSlotInfo) {
    boxes = <div className={single}>{noSlotInfo}</div>;
  } else if ((kind === 'both' || kind === 'expert_both') && stacked) {
    // طرحِ دوم (محمد 2026-11-09): دو کارتِ افقیِ جدا، اول ویزیت آنلاین و زیرش ویزیت حضوری — همان باکس‌های تکِ طرحِ اول
    boxes = (
      <div className={`mt-2.5 flex flex-col gap-2${dk('desk:mt-0')}`}>
        {renderOnlineRow(true)}
        {inPersonRow}
      </div>
    );
  } else if (kind === 'both' || kind === 'expert_both') {
    boxes = (
      <div className={gap}>
        {onlineBox}
        {kind === 'expert_both' ? (
          <Link
            href={cleanLink(inPerson?.url)}
            {...inPersonClick}
            className={`rounded-lg px-2.5 py-2 border border-[#7DB0FA] bg-[#E8F0FF] hover:bg-[#DCE8FF] flex flex-col justify-between transition-all cursor-pointer group ${SHADOW_XS}${vppBox}`}
          >
            {inPersonTap}
            <div>
              {inPersonTitle('ویزیت حضوری', chevronFilled)}
              {firstTurn}
              {renderInlineAddress('expert-inperson', { max: 17, end: true })}
            </div>
            {renderInPersonPriceFooter('border-[#bedaff99]', 'text-[#1E3A8A]')}
          </Link>
        ) : (
          <Link
            href={cleanLink(inPerson?.url)}
            {...inPersonClick}
            className={`rounded-lg px-2.5 py-2 border border-[#e2e8f0] bg-white flex flex-col justify-between hover:border-[#8ec5ff] transition-colors cursor-pointer group ${SHADOW_2XS}${vppBox}`}
          >
            {inPersonTap}
            <div>
              {inPersonTitle('ویزیت حضوری', chevronPlain('group-hover:text-[#155dfc]'))}
              {firstTurn}
              {renderInlineAddress('inperson', { max: 17, end: true })}
            </div>
            {renderInPersonPriceFooter('border-[#f1f5f9]', 'text-[#0f172b]')}
          </Link>
        )}
      </div>
    );
  } else if (kind === 'online_only' && onLanding && !props.onlineBoxOnly) {
    // DR-56 rows (owner 2026-11-13): an online-only doctor gets the profile box under the online one, like the others' two boxes
    boxes = (
      <div className="mt-2.5 flex flex-col gap-2">
        {onlineRow}
        {viewPageBox}
      </div>
    );
  } else if (kind === 'online_only') {
    boxes = <div className={single}>{onlineRow}</div>;
  } else if ((kind === 'clinic' || kind === 'hospital') && onLanding) {
    // DR-56 rows (owner 2026-11-13: «برای پزشکانی که ویزیت انلاین ندارند … کادر مشاهده صفحه رو میزاریم»): no online visit ⇒ the
    // profile box takes the online box's place, so the card is not half empty beside its neighbours.
    boxes = (
      <div className="mt-2.5 flex flex-col gap-2">
        {viewPageBox}
        {inPersonRow}
      </div>
    );
  } else if (kind === 'clinic' || kind === 'hospital') {
    boxes = <div className={single}>{inPersonRow}</div>;
  } else if (kind === 'external' && props.external) {
    // محمد 2026-11-09: «مشاهده صفحه» با آدرس زیرش، «نوبت‌دهی در دکترتو» با «اولین نوبت» زیرش؛ متن‌های دیگر حذف.
    const ext = props.external;
    const btnText = ext.destination?.['btn-text'] || 'نوبت‌دهی در سایت دیگر';
    const firstAppointment = String(ext.destination?.['first-appointment'] ?? '').trim();
    boxes = (
      <div className={gap}>
        {/* محمد 2026-11-16: «روی مشاهده صفحه میزنم پرت میشم یه صفحه دیگه که نه میتونم بک بزنم» — `target="_blank"` صفحه‌ی پزشک را
            در تبِ تازه (و در وب‌ویوی اپ، پنجره‌ی بی‌تاریخچه) باز می‌کرد و برگشت نداشت؛ حالا همان تب، با مسیرِ خودِ سایت. */}
        <Link
          {...(props.live && !onLanding
            ? { href: props.url?.destination ? profileHref : viewPageLink({ slug, url: props.url }) ?? profileHref }
            : { href: viewPageLink({ slug, url: props.url }) ?? profileHref, target: '_blank' })}
          onClick={() => props.eventTrigger?.('action-button', 'مشاهده صفحه')}
          className={`rounded-lg p-2.5 border border-[#e2e8f0] bg-white hover:border-[#cad5e2] transition-colors cursor-pointer group min-w-0 ${SHADOW_2XS}`}
        >
          <div className="flex items-center justify-between gap-1">
            {titleLabel(<User className="w-3.5 h-3.5 text-[#62748e] [@media(max-width:419px)]:hidden" strokeWidth={2} />, 'مشاهده صفحه')}
            {chevronPlain('group-hover:text-[#45556c]')}
          </div>
          {renderInlineAddress('external-page', { max: 17 })}
        </Link>

        <a
          href={rismanBridgeLink(ext)}
          target="_blank"
          rel="noopener"
          onClick={() => props.eventTrigger?.('action-button', `risman_${btnText}`)}
          className={`rounded-lg p-2.5 border border-[#e2e8f0] bg-white hover:border-[#8ec5ff] transition-colors cursor-pointer group min-w-0 ${SHADOW_2XS}`}
        >
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 text-[13px] [@media(max-width:359px)]:text-[12px] md:text-[14px] font-semibold text-[#314158] min-w-0">
              <ExternalLink className="w-3.5 h-3.5 text-[#2563EB] shrink-0 [@media(max-width:419px)]:hidden" strokeWidth={2} />
              <span className="truncate [@media(max-width:359px)]:text-[11.5px]">{btnText}</span>
            </div>
            <span className="contents [@media(max-width:359px)]:hidden">{chevronPlain('group-hover:text-[#155dfc]')}</span>
          </div>
          {firstAppointment && (
            <div className="text-right text-[11px] md:text-[12px] text-[#62748e] mt-1 px-0.5 truncate">
              <span>اولین نوبت: </span>
              <strong className="text-[#314158] font-semibold">{firstAppointment.replace(/^\s*اولین نوبت\s*:?\s*/, '')}</strong>
            </div>
          )}
        </a>
      </div>
    );
  } else if (kind === 'no_booking' || kind === 'phone') {
    // محمد 2026-11-09: «نوبت دهی تلفنی … بزار رو همون سناریو اطلاعات بیشتر … یو ایش رو درست کن». همان باکسِ تکِ فشرده.
    const info = actionButtons[0];
    boxes = <div className={single}>{renderInfoBox(cleanLink(info?.url), go(info))}</div>;
  }

  const traitRow = (hasRating || traits.length > 0) && (
      <div data-trait-row="" className={`relative mt-1.5 md:mt-2${dk('desk:mt-1')}`}>
        <ScrollRow className="flex items-center gap-1.5 text-[10.5px] leading-4">
          {hasRating && (
            <div className="inline-flex items-center gap-1 font-bold text-[#1d293d] shrink-0">
              {/* محمد: «اون ستاره … یکم پایینه» (دوباره 2026-11-09). مرکزِ جرمِ جوهرِ ستاره در برابرِ بدنه‌ی رقم‌ها (بی «٫»)،
                  سنجیده با پیکسل (`_cardcmp/starink.cjs`): با ۱٫۵px ستاره ۱٫۱px (موبایل) و ۰٫۵px (دسکتاپ) پایین‌تر بود. */}
              <Star className="w-3 h-3 text-[#EAB308] -translate-y-[2.5px] md:-translate-y-[2px]" fill="#EAB308" />
              <span className={`text-[#0f172b] font-extrabold text-[11px] md:text-[12px]${dk("desk:text-[#1d293d] desk:font-bold desk:[font-variation-settings:'wght'_700]")}`}>
                {ratingText(props.satisfactionPercent)}
              </span>
              <span className={`text-[#62748e] font-normal text-[10px] md:text-[11px]${dk('desk:text-[12px]')}`}>({toFaDigits(String(props.rateCount))} نظر)</span>
            </div>
          )}

          {traits.map((trait, index) => {
            const tipKey = `trait-${index}`;
            return (
              <React.Fragment key={trait.text}>
                {(hasRating || index > 0) && <span className="text-[#cad5e2] shrink-0">•</span>}

                {/* برچسبِ ناآشنا (مثلاً «فعال شدن نوبت از فردا») معنایش از آیکون پیدا نیست: آیکون + متن */}
                {isIconOnlyTraits && trait.iconOnly ? (
                  <button
                    type="button"
                    aria-label={trait.text}
                    data-card-tip=""
                    aria-expanded={openTip === tipKey}
                    onClick={event => {
                      // محمد 2026-11-09: «متن تولتیپ … دقیقا بالای ایکون نیست». مرکزِ آیکون نسبت به ردیف (ردیف اسکرولی است و
                      // تولتیپ بیرونِ آن رسم می‌شود تا بریده نشود).
                      const row = event.currentTarget.closest('[data-trait-row]')?.getBoundingClientRect();
                      const own = event.currentTarget.getBoundingClientRect();
                      if (row) setTraitTip({ x: own.left + own.width / 2 - row.left, w: row.width });
                      toggleTip(tipKey)(event);
                    }}
                    // محمد 2026-11-09: «رنگ بج هارو بردار بدون رنگ باشه ولی ایکون ها درست باشن» و «بج ها بک گراند
                    // دارن بکگراندشو پاک کن». فقط خودِ نشانه، خاکستریِ خنثی؛ سطحِ لمس بزرگ‌تر از آیکون.
                    className={`relative inline-flex items-center justify-center w-4 h-5 shrink-0 transition-colors cursor-pointer before:absolute before:-inset-1.5 before:content-[''] ${
                      trait.tone === 'blue' ? 'text-[#5b8def] hover:text-[#2563EB]' : 'text-[#62748e] hover:text-[#314158]'
                    }`}
                  >
                    <TraitGlyph icon={trait.icon} />
                  </button>
                ) : (
                  // متن + همان نشانه (برچسبِ شخصی، برچسب‌های ناآشنا، و همه در نسخه‌ی متنی)
                  <span
                    className={`inline-flex items-center gap-1 font-medium shrink-0 ${
                      trait.tone === 'blue' ? 'text-[#3b6fd6]' : 'text-[#62748e]'
                    }`}
                  >
                    <span className={`inline-flex items-center ${trait.tone === 'blue' ? 'text-[#5b8def]' : 'text-[#90a1b9]'}`}>
                      <TraitGlyph icon={trait.icon} />
                    </span>
                    {trait.text}
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </ScrollRow>

        {isIconOnlyTraits &&
          traits.map((trait, index) =>
            openTip === `trait-${index}` ? (
              <div
                key={trait.text}
                data-card-tip=""
                onClick={event => event.stopPropagation()}
                className="absolute bottom-[26px] z-50 pointer-events-auto"
                style={{ left: traitTip.x }}
              >
                <div
                  className="relative bg-[#0f172b] text-white rounded-lg px-2.5 py-1 text-[10.5px] font-medium shadow-lg whitespace-nowrap"
                  // وسطِ آیکون؛ اگر ردیف جا ندارد، داخلِ ردیف می‌ماند (فلش همیشه روی آیکون)
                  style={{ transform: `translateX(${tooltipShift(traitTip.x, traitTip.w)})` }}
                >
                  {trait.text}
                </div>
                <i aria-hidden className="absolute -bottom-1 -left-1 w-2 h-2 rotate-45 bg-[#0f172b]" />
              </div>
            ) : null,
          )}
      </div>
  );
  // DR-56 rows (owner 2026-11-12: «کارد ها خیلی بی ریخت و بد شدن»): a card without tags keeps the tag row's height, so the
  // visit boxes of cards side by side start on one line.
  const noTags = onLanding && keywords.length === 0 && (
    <div className="mt-2.5" aria-hidden>
      <span className="invisible inline-block px-2.5 py-0.5 text-[10px] md:text-[11px] font-medium">&nbsp;</span>
    </div>
  );
  const tags = keywords.length > 0 ? (
    <div className={`mt-2.5${dk('desk:mt-2')}`}>
      <ScrollRow className="flex items-center gap-1">
        {keywords.map((keyword, index) => {
          const chipClass =
            'px-2.5 py-0.5 rounded-md bg-[#f1f5f9] text-[10px] md:text-[11px] text-[#314158] font-medium shrink-0';
          // محمد ۲۰۲۵-۱۱-۲۵: کارتِ فعلی این تگ‌ها را (`linkTagsOfExpertise`) به پروفایلِ خودِ پزشک لینک می‌کرد و کلیکشان رویدادِ
          // `subTitle` می‌فرستاد — همان مقصد، همان رویداد. بدونِ پروفایل (بدون `url`) متن ساده می‌ماند؛ لینکِ خالی ساخته نمی‌شود.
          return specialtyLinkHref ? (
            <Link
              key={`${keyword}-${index}`}
              href={specialtyLinkHref}
              className={chipClass}
              onClick={() => props.eventTrigger?.('subTitle', keyword)}
            >
              {keyword}
            </Link>
          ) : (
            <span key={`${keyword}-${index}`} className={chipClass}>
              {keyword}
            </span>
          );
        })}
      </ScrollRow>
    </div>
  ) : (
    noTags
  );
  // `columns`: one address line under the tags, only when an in-person box is on the card (a centre's name alone; «تهران، تهران» once)
  const hasInPersonBox = (kind === 'both' || kind === 'expert_both' || kind === 'clinic' || kind === 'hospital') && !noSlotInfo;
  const deskAddr = deskCols && hasInPersonBox ? deskAddress(props.address) : '';
  // on the phone this line is not shown (`hidden`): the address is in the in-person box there
  const addressLine = deskAddr ? (
    <div className="hidden desk:flex mt-2 items-center gap-1 min-w-0 text-[12px] leading-5 text-[#62748e]" title={deskAddressTitle(props.address)} data-card-address-line="">
      <MapPin className="w-3 h-3 shrink-0 text-[#90a1b9]" strokeWidth={1.75} />
      <span className="truncate min-w-0">{deskAddr}</span>
    </div>
  ) : null;
  const profile = (
    // Mohammad 2026-11-23: a tap on the rating, tags, specialty, address … opens the profile, like the name
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      className={`min-w-0${dk('desk:flex-1 desk:self-start')}`}
      onPointerDownCapture={() => {
        tipOpenAtPress.current = openTip !== null;
      }}
      onClick={event => {
        if (tipOpenAtPress.current) {
          tipOpenAtPress.current = false;
          return;
        }
        openProfileOnPlainClick(event, nameLink.current);
      }}
    >
      {/* ۱. هدر کارت: مشخصات کامل پزشک در راست و آیکون‌ها در چپ */}
      <div className="relative">
        <div className={`flex items-start gap-3 min-w-0${dk('desk:gap-[14px]')}`}>
          {/* آواتار پزشک */}
          <Link
            href={profileHref}
            title={props.url?.title}
            target={props.url?.openInNewTab}
            // same call as the current card: element name only
            onClick={() => (props.eventTrigger as ((name: string) => void) | undefined)?.('avatar')}
            className="relative shrink-0 block"
          >
            <div
              className={`w-[72px] h-[72px] md:w-[76px] md:h-[76px]${dk('desk:w-[72px] desk:h-[72px]')} rounded-full p-0.5 flex items-center justify-center overflow-hidden ${
                isNurse && props.avatarVerifiedTick
                  ? `border-2 ${isStack ? 'border-[#4b92ff]' : 'border-[#2b7fff]'} bg-gradient-to-b from-[#eff6ff] to-[#f1f5f9]`
                  : props.avatarVerifiedTick
                  ? onLanding
                    ? `border-2 ${isStack ? 'border-[#4b92ff]' : 'border-[#2b7fff]'} bg-gradient-to-b from-[#eff6ff] to-[#f1f5f9]`
                    : props.ringTone === 'blue'
                    ? // نیمی از هر بازوی طرح (آزمایشِ رنگ، 2026-11-14): همان آبیِ پیش از 2026-11-14
                      `border-2 ${isStack ? 'border-[#4b92ff]' : 'border-[#2b7fff]'} bg-gradient-to-b from-[#eff6ff] to-[#f1f5f9]`
                    : // محمد 2026-11-14: «نوار دور … با رنگ cta یه جور نباشه»، «بجای ابی از رنگ ملایم تری … مشکی مشکی نه یکم خاکستری»
                      // desktop columns: always the blue ring (Mohammad 2026-11-23)
                      `border-2 border-[#94a3b8] bg-[#f8fafc]${dk('desk:border-[#4b92ff] desk:bg-gradient-to-b desk:from-[#eff6ff] desk:to-[#f1f5f9]')}`
                  : 'border border-[#e2e8f0] bg-[#f8fafc]'
              }`}
            >
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatar}
                  alt={props.avatarAltText ?? ''}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full rounded-full object-cover"
                  {...(onLanding ? { onError: () => setAvatarBroken(true) } : {})}
                />
              ) : (
                <div className="w-full h-full rounded-full bg-[#f1f5f9] flex items-center justify-center text-[#90a1b9]">
                  <User className="w-7 h-7" strokeWidth={1.5} />
                </div>
              )}
            </div>

            {/* تیک آبی فقط برای پزشک تأییدشده. محمد 2026-11-09: «اون تیک زیاد از پروفایل رفته بیرون، باید بیاد داخل‌تر» —
                مرکزِ تیک روی حلقه در ۴۵ درجه (≈۱۰٫۵px از گوشه‌ی مربع)، نه خودِ گوشه. */}
            {isNurse && <NurseAvatarLabel size="sm" tick={!!props.avatarVerifiedTick} />}
            {props.avatarVerifiedTick && !isNurse && (
              <span className={`absolute bottom-[3px] left-[3px] w-4 h-4 rounded-full ${onLanding || props.ringTone === 'blue' ? (isStack ? 'bg-[#4b92ff]' : 'bg-[#2b7fff]') : `bg-[#94a3b8]${dk('desk:bg-[#4b92ff]')}`} text-white flex items-center justify-center border-2 border-white`}>
                {/* تیکِ هندسی (نه نویسه‌ی «✓»)، هم‌رنگِ حلقه‌ی دورِ عکس، وسطِ دایره */}
                <svg
                  viewBox="0 0 12 12"
                  className="w-2 h-2"
                  aria-hidden
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2.5 6.3l2.3 2.2 4.7-4.9" />
                </svg>
              </span>
            )}
          </Link>

          {/* نام، تخصص و سطر امتیاز */}
          <div className="min-w-0 flex-1">
            <Link
                ref={nameLink}
                href={profileHref}
                title={props.url?.title}
                target={props.url?.openInNewTab}
                onClick={() => props.eventTrigger?.('title', props.title ?? '')}
                className="block"
              >
                {/* محمد 2026-11-09: «اسم خیلی کلفت و بالا رفته یکم بیارش پایین‌تر … کلفتیش یکم کمتر» — ۹۰۰ ← ۸۰۰، کمی کوچک‌تر و پایین‌تر؛ هنوز تنها تیترِ کارت. */}
                <h2
                  className={`${nameWeight} text-[#0f172b] text-[14.5px] md:text-[16px] leading-tight truncate ${onLanding ? '' : 'pl-14 '}mt-1${dk(
                    "desk:leading-6 desk:mt-0 desk:font-bold desk:[font-variation-settings:'wght'_700]",
                  )}`}
                >
                  {name}
                </h2>
              </Link>

            {/* محمد ۲۰۲۵-۱۱-۲۵: «این دوتا … خیلی مهمه؛ قبلاً آدرسش چی بوده الانم به نظرم همون باید باشه» — کارتِ فعلی
                هر متنِ تخصص (`subTitle`) را به پروفایلِ خودِ پزشک لینک می‌کرد؛ اینجا هم لینک است، با همان آدرسِ لینکِ نام و همان رویداد. متن، کلاس‌ها، جداکنندهٔ «•» و ردیفِ اسکرولِ افقی عیناً همان است؛ فقط `<span>`/`<p>` لینک شد.
                بدونِ پروفایل (بدون `url`) متن ساده می‌ماند. */}
            {specialties.length > 1 ? (
              <ScrollRow className={`flex items-center gap-1.5 mt-1 text-[11.5px] md:text-[12.5px] text-[#45556c] font-medium${dk('desk:mt-0.5')}`}>
                <SpecialtyText specialty={specialties[0]} className="" href={specialtyLinkHref} onClick={props.eventTrigger} />
                {specialties.slice(1).map((specialty, index) => (
                  <React.Fragment key={`${specialty}-${index}`}>
                    <span className="text-[#cad5e2] shrink-0">•</span>
                    <SpecialtyText specialty={specialty} className={`text-[#62748e] shrink-0${dk('desk:text-[#45556c]')}`} href={specialtyLinkHref} onClick={props.eventTrigger} />
                  </React.Fragment>
                ))}
              </ScrollRow>
            ) : specialties.length === 1 ? (
              <p className={`text-[11.5px] md:text-[12.5px] text-[#45556c] font-medium mt-1 truncate${dk('desk:mt-0.5')}`}>
                <SpecialtyText specialty={specialties[0]} className="" href={specialtyLinkHref} onClick={props.eventTrigger} />
              </p>
            ) : null}

            {/* سطر امتیاز و ویژگی‌ها */}
            {traitRow}
          </div>
        </div>

        {/* سمت چپ هدر: آیکون‌های بوکمارک و اشتراک‌گذاری؛ بیرون از جریان تا ردیفِ تخصص تا لبه‌ی کادرهای پایین برسد */}
        {!props.topLabel && !onLanding && (
          <div className="absolute top-0 left-0">
            <CardActionsV2 slug={slug} title={props.title} />
          </div>
        )}
      </div>

      {/* ۲. تگ‌های علائم و خدمات */}
      {tags}
      {addressLine}
    </div>
  );
  const boxesEl = (
    <div
      // در کارتِ مربعیِ دسکتاپ کادرها پایینِ کارت می‌نشینند تا دو کارتِ یک ردیف هم‌تراز باشند.
      // desktop columns: the boxes' 340px column, vertically centred (owner 2026-11-23)
      className={`md:mt-auto${dk('desk:mt-0 desk:w-[340px] desk:max-w-[48%] desk:shrink-0 desk:self-center')}`}
      {...(deskCols ? { 'data-card-box-column': '' } : {})}
    >
      {props.boxesLoading ? <DoctorCardV2BoxesSkeleton deskCols={deskCols} /> : boxes}
    </div>
  );

  return (
    <div
      ref={setRoot}
      dir="rtl"
      data-doctor-slug={slug}
      data-doctor-card-v2={variant}
      data-dcard-pending={props.boxesLoading ? '' : undefined}
      data-doctor-card-v2-kind={kind}
      data-dcard-cols={deskCols ? '' : undefined}
      data-doctor-card-v2-promoted={props.topLabel ? '' : undefined}
      // desktop columns: no transition on the frame (nothing on it animates there)
      className={`w-full -my-[3px] [@media(max-width:767px)]:-mx-1 [@media(max-width:767px)]:w-[calc(100%+8px)] bg-white rounded-lg p-3.5${dk('desk:p-4')} md:h-full ${SHADOW_SM} border ${
        props.topLabel ? 'border-[#9fdcbc]' : 'border-[#e2e8f0e6]'
      } relative transition-all${dk('desk:transition-none')} text-right whitespace-normal text-base leading-normal text-[#1d293d]`}
    >
      {/* طرحِ سوم، دسکتاپ: ستونِ مشخصات (راست) + پنلِ نوبت‌گیری (چپ، عرضِ ثابت، با خطِ جداکننده) */}
      {/* محمد 2026-11-09: «دیزاین در دکستاپ داغونه» — کادرها در تمامِ ۸۹۲px کش می‌آمدند و وسطشان خالی بود. در دسکتاپ، در همه‌ی طرح‌ها:
          ستونِ مشخصات (راست) + ستونِ نوبت‌گیری (چپ، عرضِ ثابت، خطِ جداکننده)؛ چیدمانِ کادرها در هر طرح همان خودش (کنارِ هم / زیرِ هم).
          `md:w-0`: ستونِ نتایجِ سایت عرضش را از حداقلِ محتوا می‌گیرد؛ بی آن، ردیف‌های یک‌خطیِ این ستون + ستونِ ۴۴۰px کلِ صفحه را پهن‌تر از دسکتاپ می‌کرد. */}
      {/* محمد 2026-11-09: «توی صفحه های دستاپ دوتا پروفایل و کادر پروفایل کامل رو به صورت مربعی بزار کنار هم … هر ردیف 2 تا پزشک …
          دیزاینش تقریبا مثل موبایل». در دسکتاپ کارت همان چیدمانِ موبایل را دارد و فهرستِ نتایج دوستونه می‌شود (`desktopGrid.ts`). */}
      {/* DR-56 landing strip: boxes from the top like every other card (pinned to the bottom, a card with one box had it far
          below its neighbour's; review 2026-11-11, second pass). */}
      <div className="md:flex md:flex-col md:h-full">
        {/* محمد 2026-11-10: «تو چشم نیست و خیلی کوچیکه … رنگش یکم تغییر کنه» و «ایکون شیر و بوکمارک میاد پایین … جاش همیشه اون بالاس».
            برچسبِ سبزِ توپُر (همان رنگِ «پیشنهاد»ِ کارتِ امروز) در ردیفِ اول؛ ذخیره و اشتراک در همان ردیف، همان گوشه. */}
        {props.topLabel && (
          // the label row sits above the profile part: a tap on the label (or its row) opens the profile too, the share /
          // bookmark buttons in it keep their own click (profileClickThrough)
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
          <div
            className="flex items-center justify-between gap-2 mb-2.5 -mt-0.5 min-h-6"
            onClick={event => openProfileOnPlainClick(event, nameLink.current)}
          >
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#0EA35A] text-white px-2.5 py-1 text-[12px] md:text-[12.5px] font-bold leading-4 shadow-[0_1px_2px_rgba(14,163,90,0.25)]">
              <svg viewBox="0 0 24 24" className="block w-3.5 h-3.5" aria-hidden fill="currentColor">
                <path d="M12 2.5l1.9 5.3 5.3 1.9-5.3 1.9L12 16.9l-1.9-5.3-5.3-1.9 5.3-1.9zM18.5 14.5l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" />
              </svg>
              {props.topLabel}
            </span>
            <CardActionsV2 slug={slug} title={props.title} />
          </div>
        )}
        {deskCols ? (
          // owner 2026-11-23, desktop only: profile (right, top) | 1px line | the boxes' 340px column (left, centred).
          // Elsewhere this wrapper is `display: contents` and the line is not drawn: the phone card lays out as before.
          <div className="contents desk:flex desk:items-stretch desk:gap-4 desk:min-w-0" data-card-columns="">
            {profile}
            <div aria-hidden className="hidden desk:block w-px shrink-0 self-stretch bg-[#eef2f6]" />
            {boxesEl}
          </div>
        ) : (
          <>
            {profile}
            {boxesEl}
          </>
        )}
      </div>
    </div>
  );
};

/** While risman answers, the boxes' place is held (the current card shows a shimmer there too). */
export const DoctorCardV2BoxesSkeleton = ({ deskCols = false }: { deskCols?: boolean }) =>
  deskCols ? (
    // desktop: the box column's place at a fixed height (two boxes), so nothing jumps when they arrive; phone as before
    <div className="mt-2.5 h-[72px] rounded-lg bg-[#f1f5f9] animate-pulse desk:mt-0 desk:h-[140px]" aria-hidden data-card-boxes-loading="" />
  ) : (
    <div className="mt-2.5 h-[72px] rounded-lg bg-[#f1f5f9] animate-pulse" aria-hidden />
  );

export default DoctorCardV2;
