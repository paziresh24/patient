import { useOnlineVisitPriceWithVat, withOnlineVisitVat } from '@/common/utils/onlineVisitPriceWithVat';
import { getImageUrl } from '@/common/utils/getImageUrl';
import { isDefaultDoctorProfileImage } from '@/modules/profile/utils/doctorProfileImageUrl';
import getConfig from 'next/config';
import { useEffect, useState } from 'react';
import { onlineFirstTurn } from '../productCard/firstTurn';

const ONLINE_VISIT_ACTION = 'ویزیت آنلاین';
const PHOTOS = 3;

export type OnlineSummary = { photos: { id: string; src: string }[]; count: number; minPriceToman: number | null };

/** «آماده» = the same rule as the cards' green «آماده شروع ویزیت»: a free online visit within 15 minutes. */
export const readyCount = (result: unknown, nowMs: number): number =>
  Array.isArray(result)
    ? new Set(
        result
          .filter(
            (d: any) =>
              d?.type === 'doctor' &&
              Array.isArray(d?.actions) &&
              d.actions.some((a: any) => a?.title === ONLINE_VISIT_ACTION) &&
              onlineFirstTurn(d?.consult_freeturn, nowMs) === 'now',
          )
          .map((d: any) => String(d?._id ?? d?.url ?? '')),
      ).size
    : 0;

/** From the results already on screen (no extra request): online-visit doctors, their photos (max 4) and the lowest fee. */
export const onlineSummary = (result: unknown, includeVat: boolean): OnlineSummary => {
  const out: OnlineSummary = { photos: [], count: 0, minPriceToman: null };
  if (!Array.isArray(result)) return out;
  const seen = new Set<string>();
  for (const item of result) {
    if (item?.type !== 'doctor') continue;
    const online = Array.isArray(item?.actions) && item.actions.some((a: any) => a?.title === ONLINE_VISIT_ACTION);
    if (!online) continue;
    const id = String(item?._id ?? item?.url ?? '');
    if (seen.has(id)) continue;
    seen.add(id);
    out.count++;
    const rial = parseInt(String(item?.consult_services?.[0]?.free_price ?? ''), 10);
    if (rial > 0) {
      const toman = Math.floor(withOnlineVisitVat(rial, includeVat) / 10);
      if (out.minPriceToman === null || toman < out.minPriceToman) out.minPriceToman = toman;
    }
    const image = typeof item?.image === 'string' ? item.image.trim() : '';
    if (out.photos.length < PHOTOS && image && !isDefaultDoctorProfileImage(image)) out.photos.push({ id, src: image });
  }
  return out;
};

const Chevron = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
const Icon = ({ d }: { d: React.ReactNode }) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#94a3b8"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0"
    aria-hidden="true"
  >
    {d}
  </svg>
);
const Sep = () => <span className="h-[3px] w-[3px] shrink-0 rounded-full bg-slate-300" aria-hidden="true" />;

const faNum = (n: number) => n.toLocaleString('fa-IR');

/** below this a number reads as «few doctors»; it is left out */
const MIN_COUNT_SHOWN = 3;

/**
 * بنر ویزیت آنلاین، طرح سوم (۲۳ نوامبر ۲۰۲۶؛ ترکیب طرح مرجع مهدی و نسخهٔ خلوت):
 * عنوان + برچسب سبز «N پزشک آماده» (همان قاعدهٔ «آماده شروع ویزیت» کارت‌ها: نوبت آنلاین تا ۱۵ دقیقهٔ دیگر)،
 * «متنی و تلفنی · از X تومان»، سه عکس هم‌اندازهٔ پزشکان واقعی با نقطهٔ سبز + «+N»، دکمهٔ گرد «شروع گفت‌وگو».
 * هیچ‌جا «متخصص» نمی‌گوید (زیر یک تخصص، کارشناس و دانشجوی تخصص هم هست). لمس به فهرست ویزیت آنلاین همان تخصص می‌رود.
 * «آماده» به ساعت وابسته است: بعد از mount حساب می‌شود تا HTML سرور و مرورگر یکی بماند.
 */
export const ConsultBannerV2 = ({
  barRef,
  category,
  result,
  onBox,
  onButton,
  testId = 'consult-banner',
}: {
  barRef?: React.RefObject<HTMLDivElement>;
  /** the server HTML carries both banners; only the one React keeps is the `consult-banner` the e2e guard counts */
  testId?: string;
  category?: string;
  result: unknown;
  onBox: () => void;
  onButton: (e: { stopPropagation: () => void }) => void;
}) => {
  const includeVat = useOnlineVisitPriceWithVat('search');
  const all = onlineSummary(result, includeVat);
  const { count, minPriceToman } = all;
  // «آماده» depends on the clock: computed after mount so server and browser HTML stay the same
  const [readyDocs, setReadyDocs] = useState<unknown[] | null>(null);
  useEffect(() => {
    const now = Date.now();
    setReadyDocs(Array.isArray(result) ? result.filter((d: any) => onlineFirstTurn(d?.consult_freeturn, now) === 'now') : []);
  }, [result]);
  const readyGroup = readyDocs ? onlineSummary(readyDocs, includeVat) : null;
  const ready = readyGroup?.count ?? 0;
  // when the pill says «N پزشک آماده», the photos and «+M» are those same N doctors (photos + M = N)
  const shownGroup = readyGroup && ready >= MIN_COUNT_SHOWN ? readyGroup : all;
  const photos = shownGroup.photos;
  const cdn = getConfig()?.publicRuntimeConfig?.CDN_BASE_URL;
  const title = category ? `ویزیت آنلاین ${category}` : 'ویزیت آنلاین پزشک';
  const pill =
    ready >= MIN_COUNT_SHOWN ? `${faNum(ready)} پزشک آماده` : count >= MIN_COUNT_SHOWN ? `${faNum(count)} پزشک آنلاین` : 'آنلاین';
  const more = shownGroup.count - photos.length;

  return (
    <div
      ref={barRef}
      data-testid={testId}
      data-design="v2"
      onClick={onBox}
      className="relative mb-3 cursor-pointer rounded-2xl border border-indigo-100 bg-gradient-to-b from-[#f5f8ff] to-white to-70% px-4 py-5 md:hidden"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[15px] font-extrabold leading-6 text-slate-900">{title}</span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-0.5 text-[11.5px] font-bold text-emerald-700">
          <span className="relative flex h-[7px] w-[7px]" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
            <span className="relative inline-flex h-[7px] w-[7px] rounded-full bg-emerald-500" />
          </span>
          {pill}
        </span>
      </div>

      <div className="mt-1.5 flex items-center gap-2 whitespace-nowrap text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Icon d={<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />} />
          متنی و تلفنی
        </span>
        {minPriceToman !== null && (
          <>
            <Sep />
            <span>
              از <b className="font-bold text-slate-900">{faNum(minPriceToman)}</b> تومان
            </span>
          </>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <div className="flex items-center" aria-hidden="true">
          {photos.map((p, i) => (
            <span key={p.id} className={`relative h-[34px] w-[34px] shrink-0${i ? ' -ms-2.5' : ''}`} style={{ zIndex: 5 - i }}>
              <img
                src={getImageUrl(p.src, cdn)}
                alt=""
                width={34}
                height={34}
                decoding="async"
                loading="lazy"
                className="h-[34px] w-[34px] rounded-full object-cover ring-2 ring-white"
              />
              <span className="absolute bottom-0 end-0 h-[9px] w-[9px] rounded-full bg-emerald-500 ring-2 ring-white" />
            </span>
          ))}
          {photos.length > 0 && more > 0 && (
            // tucked under the last photo like the others; the number sits in the part that shows
            <span className="relative z-[1] -ms-2.5 inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[#e8edff] ps-2.5 text-[11.5px] font-extrabold text-primary ring-2 ring-white">
              <span dir="ltr">+{faNum(more)}</span>
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onButton}
          className="consult-cta relative inline-flex h-10 shrink-0 items-center gap-1.5 overflow-hidden rounded-lg bg-primary pe-3.5 ps-[18px] text-sm font-bold text-white shadow-[0_6px_16px_-4px_rgba(56,97,251,0.55)] transition active:scale-[0.97]"
        >
          شروع گفت‌وگو
          <Chevron />
        </button>
      </div>
      <style>{`.consult-cta:after{content:"";position:absolute;inset:0;width:40%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);transform:translateX(120%) skewX(-20deg);animation:consult-shine 3.5s ease-in-out infinite}@keyframes consult-shine{0%,70%{transform:translateX(120%) skewX(-20deg)}100%{transform:translateX(-260%) skewX(-20deg)}}@media (prefers-reduced-motion:reduce){.consult-cta:after{animation:none}}`}</style>
    </div>
  );
};

export default ConsultBannerV2;
