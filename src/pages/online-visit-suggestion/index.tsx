import { useRouter } from 'next/router';
import { useEffect, useMemo, useRef } from 'react';
import random from 'lodash/random';
import Skeleton from '@/common/components/atom/skeleton';
import Button from '@/common/components/atom/button';
import { useSearch } from '@/common/apis/services/search/search';
import { SUBSTITUTE_DOCTOR_SEARCH_REF } from '@/common/utils/buildSubstituteDoctorSearch';
import { onlineVisitFactorUrl } from '@/common/utils/onlineVisitFactorUrl';
import { splunkInstance } from '@/common/services/splunk';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import { useOnlineVisitPriceWithVat, withOnlineVisitVat } from '@/common/utils/onlineVisitPriceWithVat';

/**
 * Intermediate page the no-online-visit banner (services/onlineVisitSuggestionBanner.tsx) links to.
 * The owner's call (2026-10-17): the original doctor's own profile never names the substitute —
 * this page is the one place the substitute is actually shown, with the benefits of online visit,
 * before the patient goes to payment. "ادامه و پرداخت" below reuses the existing online-visit
 * invoice flow (onlineVisitFactorUrl) — no new payment flow.
 */
const BENEFITS = [
  { icon: '⚡', title: 'همین الان شروع می‌شود', body: 'منتظر نوبت چند روز بعد نمی‌مانید' },
  { icon: '🏠', title: 'بدون رفت‌وآمد', body: 'از همین‌جا، با گوشی یا کامپیوترِ خود' },
  { icon: '💬', title: 'گفت‌وگو می‌ماند', body: 'هر زمان که بخواهید می‌توانید ادامه دهید' },
];

const OnlineVisitSuggestionPage = () => {
  const router = useRouter();
  const { text = '', city = 'ir', group = '', from = '' } = router.query as Record<string, string>;

  const searchData = useSearch(
    {
      route: decodeURIComponent(city || 'ir'),
      query: { turn_type: 'consult', ref: SUBSTITUTE_DOCTOR_SEARCH_REF, text },
    },
    { enabled: router.isReady && !!text },
  );

  const doctor = useMemo(() => searchData.data?.search?.result?.[random(0, 2)], [searchData.data]);

  // Owner's call (2026-10-18): the steepest drop in this funnel is "continue" → actually paying
  // (342 → 11 over 6h, per karagah). Known checkout-abandonment cause #1 industry-wide is price
  // revealed too late, so the price comes forward to this page instead of only on /factor.
  const includeVat = useOnlineVisitPriceWithVat('profile');
  const priceToman = useMemo(() => {
    const freePriceRial = doctor?.consult_services?.[0]?.free_price;
    if (!freePriceRial) return null;
    return Math.floor(withOnlineVisitVat(parseInt(String(freePriceRial), 10), includeVat) / 10);
  }, [doctor, includeVat]);

  // Denominator for the landing page's own click-through rate (continue / view), and a count of
  // how often the search found nobody — the owner needs both to tell "patients declined" apart
  // from "we had nobody to suggest".
  const viewSentFor = useRef<string | null>(null);
  useEffect(() => {
    if (!doctor?.url || viewSentFor.current === doctor.url) return;
    viewSentFor.current = doctor.url;
    splunkInstance('search').sendEvent({
      group: 'profile_visit_online_doctor_recommendation',
      type: 'profile_visit_online_doctor_recommendation-view-landing',
      event: { slug: doctor.url.replace('/dr/', ''), from },
    });
  }, [doctor?.url, from]);

  const notFoundSentFor = useRef<string | null>(null);
  useEffect(() => {
    if (!router.isReady || !searchData.isFetched || doctor || !from || notFoundSentFor.current === from) return;
    notFoundSentFor.current = from;
    splunkInstance('search').sendEvent({
      group: 'profile_visit_online_doctor_recommendation',
      type: 'profile_visit_online_doctor_recommendation-landing-no-substitute',
      event: { from },
    });
  }, [router.isReady, searchData.isFetched, doctor, from]);

  const handleContinue = () => {
    splunkInstance('search').sendEvent({
      group: 'profile_visit_online_doctor_recommendation',
      type: 'profile_visit_online_doctor_recommendation-landing-continue',
      event: { slug: doctor?.url?.replace('/dr/', ''), from },
    });
    if (!doctor) return;
    const factorUrl = onlineVisitFactorUrl(doctor);
    // So the eventual payment/receipt can be traced back to this suggestion, even though the
    // request also goes through an external payment gateway that may not forward it (owner's
    // request, 2026-10-18: count completed payments, not just "continue" clicks).
    const separator = factorUrl.includes('?') ? '&' : '?';
    location.assign(`${factorUrl}${separator}utm_source=online_visit_suggestion&utm_content=${encodeURIComponent(from)}`);
  };

  if (router.isReady && searchData.isFetched && !doctor) {
    // No substitute found: send the patient back rather than show an empty page.
    router.replace(from ? `/dr/${from}` : '/');
    return null;
  }

  return (
    <LayoutWithHeaderAndFooter showBottomNavigation={false} showFooter={false}>
    <div className="flex-1 bg-[#F8FAFB] flex flex-col md:items-center md:justify-center" dir="rtl">
      <div className="w-full max-w-md mx-auto px-4 pt-4 md:pt-0 pb-4 flex flex-col gap-3.5">
        <button onClick={() => router.back()} className="flex items-center gap-1.5 text-sm text-slate-500 self-start">
          <span>&larr;</span>
          <span>ویزیت آنلاین</span>
        </button>

        <div className="text-center py-1">
          <h1 className="text-base md:text-lg font-bold text-slate-800">
            بهترین متخصص {group || ''} آنلاین، همین الان
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1">با توجه به تخصصی که انتخاب کرده‌اید، پیشنهاد شده است</p>
        </div>

        {!doctor ? (
          <Skeleton w="100%" h="140px" rounded="lg" />
        ) : (
          <div className="bg-white rounded-2xl p-4 flex flex-col gap-3" style={{ boxShadow: '0px 7px 25px #98a1a925' }}>
            <div className="flex items-center gap-3">
              <div className="relative w-14 h-14 flex-shrink-0">
                <img
                  src={doctor.image}
                  alt={doctor.title}
                  className="w-14 h-14 rounded-full object-cover bg-[#EEF2F6]"
                />
                <span className="absolute -bottom-0.5 -left-0.5 w-3 h-3 rounded-full bg-green-600 border-2 border-white" />
              </div>
              <div className="flex flex-col gap-0.5 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm md:text-base font-bold text-slate-800">{doctor.title}</span>
                  <span className="text-[10px] text-green-700 bg-green-100 rounded-full px-1.5 py-0.5 font-semibold">
                    آنلاین
                  </span>
                </div>
                <span className="text-xs md:text-sm text-slate-500">{doctor.display_expertise}</span>
              </div>
            </div>
            {priceToman != null && (
              <div className="flex items-center justify-between rounded-lg bg-[#F8FAFB] px-3 py-2">
                <span className="text-xs text-slate-500">هزینه‌ی ویزیت آنلاین</span>
                <span className="text-sm font-bold text-slate-800">
                  <TomanPrice>{priceToman.toLocaleString('fa-IR')}</TomanPrice>
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {BENEFITS.map(item => (
            <div
              key={item.title}
              className="flex items-start gap-2.5 bg-white rounded-lg p-3"
              style={{ boxShadow: '0px 7px 25px rgba(152,161,169,0.08)' }}
            >
              <span className="text-lg">{item.icon}</span>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-slate-800">{item.title}</span>
                <span className="text-xs text-slate-500">{item.body}</span>
              </div>
            </div>
          ))}
        </div>

        <Button block disabled={!doctor} onClick={handleContinue}>
          {priceToman != null ? (
            <>
              ادامه و پرداختِ <TomanPrice>{priceToman.toLocaleString('fa-IR')}</TomanPrice>
            </>
          ) : (
            'ادامه و پرداخت ویزیت آنلاین'
          )}
        </Button>
      </div>
    </div>
    </LayoutWithHeaderAndFooter>
  );
};

export default OnlineVisitSuggestionPage;
