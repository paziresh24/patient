import { onlineVisitFactorUrl } from '@/common/utils/onlineVisitFactorUrl';
import { useSearch } from '@/common/apis/services/search/search';
import Alert from '@/common/components/atom/alert';
import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import ChevronIcon from '@/common/components/icons/chevron';
import useModal from '@/common/hooks/useModal';
import { splunkInstance } from '@/common/services/splunk';
import { doctorSlugFromSearchHit, useRaviCardRate } from '@/modules/profile/hooks/useDoctorRateDetails';
import random from 'lodash/random';
import { getImageUrl } from '@/common/utils/getImageUrl';
import { isDefaultDoctorProfileImage } from '@/modules/profile/utils/doctorProfileImageUrl';
import getConfig from 'next/config';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearch as useSearchUtils } from '../../hooks/useSearch';
import { useSearchRouting } from '../../hooks/useSearchRouting';
import SearchCard from '../card/card';
// import استاتیک (مثل marker.png در atom/map) تا زیر /_next/static/media سرو شود؛
// مسیر /images/* روی www به اپ Next نمی‌رسد (به یک origin قدیمی می‌رود و 404 می‌دهد) — DR-08.
import doctorGroupImage from './doctor-group.webp';
import ConsultBannerV2 from './consultBannerV2';
import ConsultBannerV3 from './consultBannerV3';
import { useRouter } from 'next/compat/router';
import { useFeatureValue, useGrowthBook } from '@growthbook/growthbook-react';

/**
 * GrowthBook A/B of the new banner (consultBannerV2), a string feature: `'v2'` = new banner, `'control'` = today's banner
 * inside the experiment, anything else (default `'off'`) = today's banner, outside the experiment. Every banner event's
 * `arm` says which, so the two arms are compared on the same footing (Splunk queries: consult-banner-ab-queries.md).
 */
export const CONSULT_BANNER_V2_FLAG = 'search:consult-banner-v2';

/**
 * The owner's personal preview on production (2026-11-23): `?consult_banner_navid=1` shows the new banner and is
 * remembered in this browser (navigation inside the site drops the query); `?consult_banner_navid=0` forgets it.
 * Preview events carry `preview: true` and are left out of the A/B.
 */
export const CONSULT_PREVIEW_PARAM = 'consult_banner_navid';
const PREVIEW_KEY = 'p24_consult_banner_navid';
export const CONSULT_V3_PREVIEW_PARAM = 'consult_banner_v3';
const V3_PREVIEW_KEY = 'p24_consult_banner_v3';
/** the A/B arm GrowthBook gave this browser, kept for the next page (see below) */
const ARM_KEY = 'p24_consult_banner_arm';
const HTML_ATTR = 'data-consult-banner';

/**
 * No flash, no shift (owner 2026-11-23: «اول بنر قبلی میاد و بعد جدید … نباید شیفت بخوره»). The server cannot know which banner a
 * visitor gets (the preview lives in this browser, the arm is GrowthBook's in the browser, and the CDN keeps one copy of the page
 * for everyone), so it draws BOTH and an inline script — run while the HTML is parsed, before the first paint — marks <html>
 * with the one to show; CSS hides the other. After hydration React keeps only that one: nothing on screen changes.
 * The arm used is the one GrowthBook gave this browser on an earlier page (kept in localStorage): a visitor's very first page shows
 * today's banner and is outside the A/B (`arm: null`); from the next page on, the arm decides from the first paint.
 */
export const decideConsultDesign = (): { v2: boolean; preview: boolean; arm: 'v2' | 'control' | null } => {
  try {
    const q = new URLSearchParams(window.location.search).get(CONSULT_PREVIEW_PARAM);
    if (q === '1') localStorage.setItem(PREVIEW_KEY, '1');
    if (q === '0') localStorage.removeItem(PREVIEW_KEY);
    const preview = localStorage.getItem(PREVIEW_KEY) === '1';
    const stored = localStorage.getItem(ARM_KEY);
    const arm = stored === 'v2' || stored === 'control' ? stored : null;
    return { v2: preview || arm === 'v2', preview, arm };
  } catch {
    return { v2: false, preview: false, arm: null };
  }
};
// the same decision as decideConsultDesign, as a string for the inline script (no imports there)
const PAINT_SCRIPT = `(function(){try{var q=new URLSearchParams(location.search).get('${CONSULT_PREVIEW_PARAM}');if(q==='1')localStorage.setItem('${PREVIEW_KEY}','1');if(q==='0')localStorage.removeItem('${PREVIEW_KEY}');var v=localStorage.getItem('${PREVIEW_KEY}')==='1'||localStorage.getItem('${ARM_KEY}')==='v2';document.documentElement.setAttribute('${HTML_ATTR}',v?'v2':'v1')}catch(e){}})()`;
const PAINT_CSS = `.consult-v2-slot{display:none}html[${HTML_ATTR}="v2"] .consult-v2-slot{display:block}html[${HTML_ATTR}="v2"] .consult-v1-slot{display:none}`;

const ONLINE_VISIT_ACTION = 'ویزیت آنلاین';
const BAR_PHOTOS = 4;

/**
 * The no-category bar's picture: photos of the doctors in the results on screen whose card offers «ویزیت آنلاین», in result
 * order, at most 4 — real doctors this search already returned, no extra request. The stock «noimage» silhouette is not a
 * photo (doctorCardV2 treats it the same). None ⇒ the button without photos.
 */
export const onlineDoctorPhotos = (result: unknown): { id: string; src: string; alt: string }[] => {
  if (!Array.isArray(result)) return [];
  const out: { id: string; src: string; alt: string }[] = [];
  const seen = new Set<string>();
  for (const item of result) {
    if (out.length >= BAR_PHOTOS) break;
    if (item?.type !== 'doctor') continue;
    const image = typeof item?.image === 'string' ? item.image.trim() : '';
    const online = Array.isArray(item?.actions) && item.actions.some((a: any) => a?.title === ONLINE_VISIT_ACTION);
    const id = String(item?._id ?? image);
    if (!image || isDefaultDoctorProfileImage(image) || !online || seen.has(id) || seen.has(image)) continue;
    seen.add(id);
    seen.add(image);
    out.push({ id, src: image, alt: String(item?.title ?? '') });
  }
  return out;
};

// The pulsing phone of the bar (unchanged since before 2026-10-31).
const PhoneIcon = () => (
  <div className="flex items-center justify-center before:rounded-full before:content before:absolute before:w-10 before:h-10 before:bg-teal-700 before:opacity-30 before:animate-ping">
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 473.806 473.806"
      xmlSpace="preserve"
      width="25"
      height="25px"
      fill="currentColor"
      className=""
    >
      <g>
        <g>
          <path
            d="M374.456,293.506c-9.7-10.1-21.4-15.5-33.8-15.5c-12.3,0-24.1,5.3-34.2,15.4l-31.6,31.5c-2.6-1.4-5.2-2.7-7.7-4
			c-3.6-1.8-7-3.5-9.9-5.3c-29.6-18.8-56.5-43.3-82.3-75c-12.5-15.8-20.9-29.1-27-42.6c8.2-7.5,15.8-15.3,23.2-22.8
			c2.8-2.8,5.6-5.7,8.4-8.5c21-21,21-48.2,0-69.2l-27.3-27.3c-3.1-3.1-6.3-6.3-9.3-9.5c-6-6.2-12.3-12.6-18.8-18.6
			c-9.7-9.6-21.3-14.7-33.5-14.7s-24,5.1-34,14.7c-0.1,0.1-0.1,0.1-0.2,0.2l-34,34.3c-12.8,12.8-20.1,28.4-21.7,46.5
			c-2.4,29.2,6.2,56.4,12.8,74.2c16.2,43.7,40.4,84.2,76.5,127.6c43.8,52.3,96.5,93.6,156.7,122.7c23,10.9,53.7,23.8,88,26
			c2.1,0.1,4.3,0.2,6.3,0.2c23.1,0,42.5-8.3,57.7-24.8c0.1-0.2,0.3-0.3,0.4-0.5c5.2-6.3,11.2-12,17.5-18.1c4.3-4.1,8.7-8.4,13-12.9
			c9.9-10.3,15.1-22.3,15.1-34.6c0-12.4-5.3-24.3-15.4-34.3L374.456,293.506z M410.256,398.806
			C410.156,398.806,410.156,398.906,410.256,398.806c-3.9,4.2-7.9,8-12.2,12.2c-6.5,6.2-13.1,12.7-19.3,20
			c-10.1,10.8-22,15.9-37.6,15.9c-1.5,0-3.1,0-4.6-0.1c-29.7-1.9-57.3-13.5-78-23.4c-56.6-27.4-106.3-66.3-147.6-115.6
			c-34.1-41.1-56.9-79.1-72-119.9c-9.3-24.9-12.7-44.3-11.2-62.6c1-11.7,5.5-21.4,13.8-29.7l34.1-34.1c4.9-4.6,10.1-7.1,15.2-7.1
			c6.3,0,11.4,3.8,14.6,7c0.1,0.1,0.2,0.2,0.3,0.3c6.1,5.7,11.9,11.6,18,17.9c3.1,3.2,6.3,6.4,9.5,9.7l27.3,27.3
			c10.6,10.6,10.6,20.4,0,31c-2.9,2.9-5.7,5.8-8.6,8.6c-8.4,8.6-16.4,16.6-25.1,24.4c-0.2,0.2-0.4,0.3-0.5,0.5
			c-8.6,8.6-7,17-5.2,22.7c0.1,0.3,0.2,0.6,0.3,0.9c7.1,17.2,17.1,33.4,32.3,52.7l0.1,0.1c27.6,34,56.7,60.5,88.8,80.8
			c4.1,2.6,8.3,4.7,12.3,6.7c3.6,1.8,7,3.5,9.9,5.3c0.4,0.2,0.8,0.5,1.2,0.7c3.4,1.7,6.6,2.5,9.9,2.5c8.3,0,13.5-5.2,15.2-6.9
			l34.2-34.2c3.4-3.4,8.8-7.5,15.1-7.5c6.2,0,11.3,3.9,14.4,7.3c0.1,0.1,0.1,0.1,0.2,0.2l55.1,55.1
			C420.456,377.706,420.456,388.206,410.256,398.806z"
          ></path>{' '}
          <path
            d="M256.056,112.706c26.2,4.4,50,16.8,69,35.8s31.3,42.8,35.8,69c1.1,6.6,6.8,11.2,13.3,11.2c0.8,0,1.5-0.1,2.3-0.2
			c7.4-1.2,12.3-8.2,11.1-15.6c-5.4-31.7-20.4-60.6-43.3-83.5s-51.8-37.9-83.5-43.3c-7.4-1.2-14.3,3.7-15.6,11
			S248.656,111.506,256.056,112.706z"
          ></path>{' '}
          <path
            d="M473.256,209.006c-8.9-52.2-33.5-99.7-71.3-137.5s-85.3-62.4-137.5-71.3c-7.3-1.3-14.2,3.7-15.5,11
			c-1.2,7.4,3.7,14.3,11.1,15.6c46.6,7.9,89.1,30,122.9,63.7c33.8,33.8,55.8,76.3,63.7,122.9c1.1,6.6,6.8,11.2,13.3,11.2
			c0.8,0,1.5-0.1,2.3-0.2C469.556,223.306,474.556,216.306,473.256,209.006z"
          ></path>
        </g>
      </g>
    </svg>
  </div>
);

/**
 * `hold`: the results column is still showing its loading skeleton. The banner then keeps what it
 * showed last — nothing, right after a client navigation — and takes the new search's shape together
 * with the list; otherwise it grew from the no-category shape by ~75px under the skeleton
 * (docs/performance.md §۳.۲۱).
 *
 * طراحی: نوارِ کاملِ پیش از ۲۰۲۶-۱۰-۳۱ (عکس گروه پزشکان + دکمهٔ «گفت‌وگو با پزشک»؛ منبع: 9ff1e2a47، والدِ merge
 * !647). نوارِ باریکِ !647 در A/Bِ ۲۰۲۶-۱۱-۱۱ (!803) باخت: به ازای هر ترمینالی که نوار را دید، بازشدنِ فهرستِ
 * پزشکان ۴٫۰۴٪ در برابر ۰٫۹۳٪ و کلیک روی کارتِ پزشک ۱٫۷۷٪ در برابر ۰٫۴۱٪ — owner: نوارِ کامل برای همه، A/B
 * برداشته شد (envهای CONSULT_BAR_* دیگر خوانده نمی‌شوند). دکمهٔ «بستن» ندارد (owner ۲۰۲۶-۱۱-۰۹).
 * تفاوتِ نادیدنی با 9ff1e2a47: مودال دیگر داخلِ جعبهٔ قابل‌لمس نیست — مودال portal است و هر لمس داخلش (کارتِ
 * پزشک، «مشاهده سایر…») به جعبه bubble می‌کرد و `open-modal` را دوباره می‌فرستاد.
 * بدونِ تخصص (مثلاً /s/?text=سردرد): همان قالب با عکسِ پزشکانِ ویزیت آنلاینِ همین نتایج و دکمهٔ «گفت‌وگو با پزشک»
 * که مستقیم به فهرستِ ویزیت آنلاین می‌رود. برندهٔ A/Bِ یک‌ساعتهٔ ۲۰۲۶-۱۱-۱۲ (!818) در برابرِ نوارِ یک‌خطی: لمسِ
 * نوار/دکمه ۳٫۹۴٪ در برابر ۲٫۰۹٪ به ازای ترمینالِ دیده‌شده — owner: برای همه، A/B برداشته شد (envهای
 * CONSULT_BAR_NOCAT_* دیگر خوانده نمی‌شوند).
 */
export const ConsultBanner = ({ hold = false }: { hold?: boolean }) => {
  const live = useSearchUtils();
  const shown = useRef(hold ? null : live);
  if (!hold) shown.current = live;
  const { selectedCategory, selectedSubCategory, searchCity } = shown.current ?? live;
  // Follows the URL at once: tapping the banner itself switches to consult and hides it, as before.
  // «نوبت حضوری» chosen: the patient asked for in-person, so no online-visit invitation (functions/inPersonView.ts).
  const { isConsult, isInPersonView } = live;
  const { changeRoute } = useSearchRouting();
  const { handleOpen, handleClose, modalProps } = useModal();
  const router = useRouter();
  const flagValue = useFeatureValue<string>(CONSULT_BANNER_V2_FLAG, 'off');
  const arm = flagValue === 'v2' || flagValue === 'control' ? flagValue : null;
  // null until mounted: the server HTML and the first browser render carry both banners (see decideConsultDesign)
  const [paint, setPaint] = useState<ReturnType<typeof decideConsultDesign> | null>(null);
  const paramValue = router?.query?.[CONSULT_PREVIEW_PARAM];
  useEffect(() => {
    const d = decideConsultDesign();
    document.documentElement.setAttribute(HTML_ATTR, d.v2 ? 'v2' : 'v1');
    setPaint(d);
  }, [paramValue]);
  const [isV3Preview, setIsV3Preview] = useState(false);
  const v3ParamValue = router?.query?.[CONSULT_V3_PREVIEW_PARAM];
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get(CONSULT_V3_PREVIEW_PARAM);
      if (q === '1') localStorage.setItem(V3_PREVIEW_KEY, '1');
      if (q === '0') localStorage.removeItem(V3_PREVIEW_KEY);
      setIsV3Preview(localStorage.getItem(V3_PREVIEW_KEY) === '1');
    } catch {
      setIsV3Preview(false);
    }
  }, [v3ParamValue]);
  // GrowthBook's arm is kept for the next page; it never changes the banner already on screen
  const growthbook = useGrowthBook();
  const gbReady = !growthbook || growthbook.ready !== false;
  useEffect(() => {
    if (!gbReady) return;
    try {
      if (arm) localStorage.setItem(ARM_KEY, arm);
      else localStorage.removeItem(ARM_KEY);
    } catch {
      /* storage blocked: today's banner */
    }
  }, [gbReady, arm]);
  const preview = !!paint?.preview;
  const paintedArm = paint && !paint.preview ? paint.arm : null;
  const oldDesign = !paint?.v2;

  const categorySlug = selectedSubCategory?.value ?? selectedCategory?.value;
  const visible = !(isConsult || isInPersonView || !shown.current);
  const hasCategory = !!selectedCategory?.title;

  const barRef = useRef<HTMLDivElement>(null);
  const lastView = useRef<string | null>(null);
  const viewKey = `${shown.current?.search?.query_id ?? ''}|${searchCity?.en_slug ?? ''}/${categorySlug ?? ''}`;
  // The bar's impression (the denominator of its taps): once per search shown, only when it is really on screen
  // (not held under the skeleton, not on desktop where it is md:hidden).
  useEffect(() => {
    // wait for the preview check (after mount) so the impression names the banner really shown
    if (hold || !visible || !paint || lastView.current === viewKey) return;
    const box = barRef.current;
    if (!box || !box.getClientRects().length) return;
    lastView.current = viewKey;
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-bar-view',
      event: {
        has_category: hasCategory,
        category: categorySlug ?? null,
        city: searchCity?.en_slug ?? null,
        query_id: shown.current?.search?.query_id ?? null,
        design: oldDesign ? 'v1' : 'v2',
        arm: paintedArm,
        preview,
      },
    });
  });

  const searchData = useSearch(
    {
      route: decodeURIComponent(`${searchCity?.en_slug ?? 'ir'}/${categorySlug}`),
      query: {
        turn_type: 'consult',
      },
    },
    {
      enabled: modalProps.isOpen,
    },
  );
  const substituteDoctor = useMemo(() => {
    const list: any[] = searchData.data?.search?.result ?? [];
    // «متخصص …» in the title is a promise: residents («دانشجوی تخصص») and «کارشناس …» are listed under the same category
    const specialists = list
      .slice(0, 10)
      .filter(d => /متخصص/.test(String(d?.display_expertise ?? '')) && !/دانشجو/.test(String(d?.display_expertise ?? '')));
    const pool = specialists.length ? specialists.slice(0, 3) : list.slice(0, 3);
    return pool[random(0, pool.length - 1)] ?? {};
  }, [searchData.data]);
  const raviRate = useRaviCardRate(doctorSlugFromSearchHit(substituteDoctor));

  const handleClick = () => {
    changeRoute({
      query: {
        turn_type: 'consult',
      },
    });
  };

  const handleOpenSubstituteDoctorModal = () => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-open-modal',
    });
    handleOpen();
  };

  const handleClickDcotorCardDoctor = ({ url, doctor }: { url: string; doctor?: any }) => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-click-doctor-card',
      event: {
        slug: url.replace('/dr/', ''),
      },
    });
    location.assign(onlineVisitFactorUrl(doctor ?? { url }));
  };

  const handleClickMoreDoctors = () => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-click-more-doctors',
    });
    handleClose();
    handleClick();
  };

  // A tap on the bar without a category goes straight to the online list.
  const handleClickBar = () => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-click-bar',
      event: { has_category: false },
    });
    handleClick();
  };

  // Without a category: the button has its own event (and not click-bar); it goes where the box goes.
  const handleClickButton = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-click-button',
      event: { has_category: false },
    });
    handleClick();
  };

  const modal = (
    <Modal name="consult-banner" bodyClassName="p-3" title="" {...modalProps}>
      {(searchData.isLoading || !substituteDoctor?.url) && (
        <div className="flex justify-center w-full">
          <Loading className="w-8 h-8 my-8 " />
        </div>
      )}
      {searchData.isSuccess && substituteDoctor?.url && (
        <div className="flex flex-col space-y-2 mb-2">
          <Alert severity="success" className="p-3 text-green-700 text-sm font-medium">
            بدون خروج از منزل، آنلاین ویزیت شوید.
          </Alert>
          <div onClick={() => handleClickDcotorCardDoctor({ url: substituteDoctor.url, doctor: substituteDoctor })}>
            <SearchCard
              avatarSize="lg"
              baseInfo={{
                displayName: substituteDoctor.title,
                expertise: substituteDoctor.display_expertise,
                experience: substituteDoctor.experience,
                isVerify: true,
                avatar: substituteDoctor.image,
                rate: raviRate,
                isOnline: true,
              }}
              type="doctor"
              className="shadow-none !py-0 lg:!py-0 cursor-pointer"
              actions={[
                {
                  text: `گفت‌وگو با ${substituteDoctor.title}`,
                  outline: false,
                  description: '',
                },
              ]}
            />
          </div>
        </div>
      )}
      <Button block size="sm" className="text-xs opacity-70" variant="text" onClick={handleClickMoreDoctors}>
        مشاهده سایر سرویس دهندگان آنلاین {selectedCategory?.title}
      </Button>
    </Modal>
  );
  // the new banner is only a new look (owner 2026-11-24, after round 1: «فقط ظاهر بنر عوض شده و پشتش نباید عوض بشه»):
  // with a category its box and its button open the same modal as today's bar (one open-modal), without one the same
  // online-visit list (click-bar / click-button) — exactly today's behaviour and events.
  const handleButtonOpenModal = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    handleOpenSubstituteDoctorModal();
  };

  if (!visible) return null;

  const v2Banner = () => {
    const result = shown.current?.result ?? shown.current?.search?.result;
    return (
      <>
        <ConsultBannerV2
          barRef={paint ? barRef : undefined}
          testId={paint ? 'consult-banner' : 'consult-banner-v2'}
          category={hasCategory ? selectedCategory?.title : undefined}
          result={result}
          onBox={hasCategory ? handleOpenSubstituteDoctorModal : handleClickBar}
          onButton={hasCategory ? handleButtonOpenModal : handleClickButton}
        />
      </>
    );
  };

  const v1Banner = () => {
    if (!hasCategory) {
      // the accumulated list (not `search.result`, which is only the last page): «load more» keeps the same photos
      const photos = onlineDoctorPhotos(shown.current?.result ?? shown.current?.search?.result);
      const cdn = getConfig()?.publicRuntimeConfig?.CDN_BASE_URL;
      return (
        // the specialty bar's box, copy size and button; the picture is real online-visit doctors
        <div
          ref={paint ? barRef : undefined}
          data-testid="consult-banner"
          onClick={handleClickBar}
          className="relative flex flex-col items-center p-4 space-y-4 mb-3 overflow-hidden text-teal-700 bg-white rounded-lg md:hidden"
        >
          <div className="flex items-center space-s-2 px-3">
            <PhoneIcon />
            <Text fontWeight="medium" fontSize="base" className="text-balance">
              همین الان با پزشک متخصص گفت‌وگو کنید
            </Text>
          </div>
          <div className={`flex items-end w-full ${photos.length ? 'justify-between' : 'justify-end'}`}>
            {photos.length > 0 && (
              // decorative: a tap goes to the online-visit list, not to these doctors
              <div className="flex items-center" aria-hidden="true">
                {photos.map((photo, i) => (
                  <img
                    key={photo.id}
                    src={getImageUrl(photo.src, cdn)}
                    alt=""
                    width={44}
                    height={44}
                    decoding="async"
                    // md:hidden on desktop: the photos are not downloaded there
                    loading="lazy"
                    className={`w-11 h-11 shrink-0 rounded-full object-cover border-2 border-white bg-slate-100${i ? ' -ms-3' : ''}`}
                  />
                ))}
              </div>
            )}
            <Button size="sm" className="w-32 justify-between items-center" onClick={handleClickButton}>
              <Text>گفت‌وگو با پزشک</Text>
              <ChevronIcon dir="left" />
            </Button>
          </div>
        </div>
      );
    }

    return (
      <>
        <div
          ref={paint ? barRef : undefined}
          data-testid="consult-banner"
          onClick={handleOpenSubstituteDoctorModal}
          className="relative flex flex-col items-center p-4 space-y-4 mb-3 overflow-hidden text-teal-700 bg-white rounded-lg md:hidden"
        >
          <div className="flex items-center space-s-2 px-3">
            <PhoneIcon />
            <Text fontWeight="medium" fontSize="base" className="text-balance">
              همین الان با پزشک متخصص {selectedCategory?.title} گفت‌وگو کنید
            </Text>
          </div>
          <div className="flex items-end justify-between w-full">
            {/*
            DR-08 §۱۹: this used to point at /cp/img/doctor-group.svg — a **1.6MB** SVG (1197KB over
            the wire) whose entire payload is four base64-embedded full-resolution photographs, drawn
            into a 144×44 box. Measured on production it started downloading at ~600ms, i.e. it sat in
            the critical path competing with the render-blocking CSS and the webfont; on a 1.6Mbps
            connection 1.2MB alone is several seconds of the user's bandwidth.
            Replaced by a 3x raster of the exact same artwork (432×132 WebP, 21KB — 98% smaller).
            ⚠️ NOT in public/: requests to /images/* on www never reach this Next app (an Arvan/legacy
            static origin answers them with a 404), so the file is bundled via static import and served
            from /_next/static/media/… which provably routes to the app and is edge-cached.
            `decoding="async"` keeps the decode off the main thread, which already has ~9s of work.
          */}
            {/* owner 2026-11-14, filter rollout run 3: on phones this picture was painted ~2.7 s after the banner's text (median, 17
            visitors), which made it the page's LCP and the page ~0.7 s «slower». The file is 21KB and loads in ~0.3 s: the delay was
            the async decode waiting for a busy main thread. Decode it with the text, in the same frame, and fetch it early. */}
            <img
              src={doctorGroupImage.src}
              alt="ویزیت آنلاین"
              height={44}
              width={144}
              decoding="sync"
              loading="eager"
              fetchPriority="high"
            />
            <Button size="sm" className="w-32 justify-between items-center">
              <Text>گفت‌وگو با پزشک</Text>
              <ChevronIcon dir="left" />
            </Button>
          </div>
        </div>
      </>
    );
  };

  if (!paint) {
    // server HTML and the first browser render: both banners; the inline script picked one before the first paint
    return (
      <>
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: PAINT_SCRIPT }} />
        <style suppressHydrationWarning dangerouslySetInnerHTML={{ __html: PAINT_CSS }} />
        <div className="consult-v1-slot">{v1Banner()}</div>
        <div className="consult-v2-slot">{v2Banner()}</div>
      </>
    );
  }

  if (isV3Preview) {
    const result = shown.current?.result ?? shown.current?.search?.result;
    return (
      <>
        <ConsultBannerV3
          barRef={barRef}
          testId="consult-banner"
          category={hasCategory ? selectedCategory?.title : undefined}
          result={result}
          onBox={hasCategory ? handleOpenSubstituteDoctorModal : handleClickBar}
          onButton={hasCategory ? handleButtonOpenModal : handleClickButton}
        />
        {hasCategory && modal}
      </>
    );
  }

  return (
    <>
      {paint.v2 ? v2Banner() : v1Banner()}
      {hasCategory && modal}
    </>
  );
};

export default ConsultBanner;
