import { search } from '@/common/apis/services/search/search';
import Skeleton from '@/common/components/atom/skeleton';
import useResponsive from '@/common/hooks/useResponsive';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import classNames from '@/common/utils/classNames';
import { getImageUrl } from '@/common/utils/getImageUrl';
import { cardActions, cardAddress, cardUrl, fullName } from '@/modules/search/components/landingV0/landingPick';
import { hasV2Data, LANDING_CARD_DESIGN, v2Actions } from '@/modules/search/components/landingV0/landingRows';
import { onlineVisitPriceLabel } from '@/modules/search/components/productCard/onlineVisitPrice';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import { withOnlineVisitVat } from '@/common/utils/onlineVisitPriceWithVat';
import { isPsychologistSearchExpertises } from '@/modules/profile/utils/psychologistWording';
import { corporateCardPrice } from '@/modules/corporate/livePrices';
import { useCorporateMember } from '@/modules/corporate/rollout';
import { useOnlineVisitPriceWithVat } from '@/common/utils/onlineVisitPriceWithVat';
import type { ReactNode as Node } from 'react';
import { useSearchStore } from '@/modules/search/store/search';
import Suggestion from '@/modules/search/view/suggestion';
import EmptyStateIcon from '@/common/components/atom/emptyState/emptyStateIcon';
import ChevronIcon from '@/common/components/icons/chevron';
import PhoneIcon from '@/common/components/icons/phone';
import { onlineDoctorPhotos } from '@/modules/search/components/consultBanner/consultBanner';
import { useQuery } from '@tanstack/react-query';
import Head from 'next/head';
import Link from 'next/link';
import { ReactNode, useEffect, useState } from 'react';
import ProductCard from '.plasmic/ProductCard';
import SearchGlobalContextsProvider from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import type { SearchHit } from '../engine/match';
import type { Category } from '../engine/parse';
import { CenterProbe, fallbackResolution, Resolution, resolveMissingPage, Scenario, SearchFn } from '../engine/resolve';
import { answerOf, buttonsOf, copyOf, onlineOf, otherNamesakesOf, searchIsTheAnswer, searchTextOf } from './copy';
import { profileLastKnown } from './lastKnown';

/** The site's own search API, in the engine's shape. */
const siteSearch: SearchFn = async (route, query) => {
  const data = await search({ route, query, timeout: 8000 });
  return {
    result: data?.search?.result ?? [],
    categories: (data?.categories ?? []).map(
      (category: any): Category => ({
        title: category?.title,
        value: category?.value,
        sub: (category?.sub_categories ?? []).map((sub: any) => [sub?.title, sub?.value] as const),
      }),
    ),
  };
};

/**
 * Where the site's own `/center/<slug>/` leads (it answers 301 to the doctor of an office). Same origin, so the final
 * address is readable; asked only for an office link, only in a browser that opened the preview.
 */
const siteCenterProbe: CenterProbe = async slug => {
  // a hung request must not hold the page: after 4 s it counts as «not asked» and the name decides
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  const response = await fetch(`/center/${encodeURIComponent(slug)}/`, {
    method: 'HEAD',
    redirect: 'follow',
    credentials: 'omit',
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));
  const path = new URL(response.url, window.location.origin).pathname;
  return response.ok && response.redirected && path.startsWith('/dr/') ? path : undefined;
};

const SCENARIO_LABEL: Record<Scenario, string> = {
  doctor_office: 'لینک مطب',
  doctor_moved: 'یک هم‌نامِ دقیق (پرسش)',
  doctor_homonyms: 'پزشکان هم‌نام',
  doctor_gone_alternatives: 'پزشک پیدا نشد، با پزشکان همان شهر',
  doctor_gone_no_local: 'پزشک پیدا نشد، فقط ویزیت آنلاین',
  doctor_gone_unknown: 'پزشک پیدا نشد، تخصص نامعلوم',
  doctor_deleted: 'پزشکِ حذف‌شده (داده‌ی خودمان)',
  center_moved: 'مرکز هم‌نام (پرسش)',
  center_gone: 'مرکز پیدا نشد',
  search_fix: 'جستجوی نزدیک',
  appointment: 'لینک نوبت',
  general: 'صفحه عمومی',
};

/**
 * The search list's «ویزیت آنلاین: …» line. `onlineVisitPriceLabel` builds it only on `/s/` and home pages (it reads
 * `location`), and this page lives on `/dr/…`: the same line from the same field (`consult_services[0].free_price`, rial).
 */
const searchPriceLine = (card: any, withVat: boolean): Node => {
  if (card?.price) return onlineVisitPriceLabel(card, withVat);
  const rial = parseInt(String(card?.consult_services?.[0]?.free_price ?? ''), 10);
  if (!rial) return '';
  const label = isPsychologistSearchExpertises(card?.expertises) ? 'جلسه آنلاین' : 'ویزیت آنلاین';
  return (
    <>
      {label}: <TomanPrice>{Math.floor(withOnlineVisitVat(rial, withVat) / 10).toLocaleString('fa-IR')}</TomanPrice>
    </>
  );
};

/**
 * The new search card, design 2 (doctorCardV2 `stack`), exactly as the DR-56 landing rows draw it from the same search data
 * (Mohammad 2026-11-12: «کارد پزشک رو تغییر دادم … اینا هم با همون کارد بزن»). A hit without a slug or buttons (a center)
 * keeps the search results' own card. This page is itself behind a private link, so the new card is always on here.
 */
const HitCard = ({ hit, showAddress }: { hit: SearchHit; showAddress: boolean }) => {
  const card = hit as any;
  const name = fullName(card);
  const withVat = useOnlineVisitPriceWithVat('search');
  const corporateMember = useCorporateMember();
  let price: Node;
  try {
    price = corporateCardPrice(searchPriceLine(card, withVat), card, withVat, corporateMember);
  } catch {
    price = undefined;
  }
  const v2 = hasV2Data(card);
  return (
    <ProductCard
      title={name}
      subTitle={card.display_expertise}
      avatarSrc={getImageUrl(card.image, 'https://cdn.paziresh24.com') || undefined}
      avatarAltText={[name, card.display_expertise].filter(Boolean).join(' ')}
      avatarRingColor="blue"
      avatarVerifiedTick={!card.is_bulk && card.is_bulk !== undefined}
      satisfactionPercent={card.satisfaction}
      rateCount={card.rates_count}
      price={price as never}
      badges={card.badges ?? []}
      actionButtons={v2 ? v2Actions(card) : cardActions(card.actions)}
      address={(showAddress && cardAddress(card.display_address)) || undefined}
      url={cardUrl(card)}
      {...(v2
        ? ({
            cardDesign: LANDING_CARD_DESIGN,
            slug: card.slug,
            centers: card.centers,
            searchCardId: card._id ?? card.id,
            keywordTags: { user_priority_1: (card.keyword_tags_user_priority_1 as string[] | undefined) ?? [] },
          } as object)
        : {})}
    />
  );
};

/** The home page's search box, with the name from the address already typed in (cleared again when the page goes). */
const SearchBox = ({ initial }: { initial: string }) => {
  const [value, setValue] = useState(initial);
  const setUserSearchValue = useSearchStore(state => state.setUserSearchValue);
  const { isMobile } = useResponsive();
  useEffect(() => {
    if (!initial) return;
    setUserSearchValue(initial);
    return () => setUserSearchValue('');
  }, [initial, setUserSearchValue]);
  // the very classes of the home page's search box (homePageBody.tsx): framed on mobile, the site's own pill on desktop
  return (
    <div className="w-full" data-testid="smart404-search">
      <Suggestion
        defaultInputValue={value}
        setDefaultInputValue={setValue}
        className={classNames('!p-0', {
          '[&>div]:border-2 [&>div]:rounded-lg [&>div>div>div]:rounded-lg [&>div>div>div>div>div>div]:rounded-none [&>div>div>div]:border-0 [&>div]:border-primary':
            isMobile,
        })}
      />
    </div>
  );
};

/** a list card: the search page's own white card on its grey page, without the list's margins and border */
const LIST_CARD =
  'overflow-hidden bg-white rounded-lg [&>[data-doctor-card-v2]]:!m-0 [&>[data-doctor-card-v2]]:!w-full [&>[data-doctor-card-v2]]:!border-0';
/** the site's own button shapes (`areaNotFound`, `areaEmpty`) */
const PRIMARY_BUTTON =
  'inline-flex items-center justify-center w-full min-h-[44px] px-5 text-sm font-medium text-white rounded-lg bg-primary';
const SECONDARY_BUTTON =
  'inline-flex items-center justify-center w-full min-h-[44px] px-5 text-sm font-medium bg-white border rounded-lg border-primary text-primary';

/** 1 — what happened: the site's empty-state picture, «۴۰۴», one title, at most one line, and a button only where no list follows */
const StatusCard = ({ resolution }: { resolution: Resolution }) => {
  const copy = copyOf(resolution);
  const { primary, secondary } = buttonsOf(resolution);
  const withSearch = searchIsTheAnswer(resolution);
  return (
    <section className="flex flex-col items-center gap-3 px-5 pt-6 pb-5 text-center bg-white rounded-lg" data-testid="smart404-header">
      <div className="w-32 [&>svg]:w-full [&>svg]:h-auto" aria-hidden="true">
        <EmptyStateIcon />
      </div>
      <div className="flex items-center gap-2 text-sm" data-testid="smart404-mark">
        <span className="px-2 py-0.5 font-bold text-red-600 rounded-md bg-red-50">۴۰۴</span>
        <span className="text-slate-500">{copy.label}</span>
      </div>
      <h1 className="text-lg font-bold leading-8 text-slate-800 text-balance" data-testid="smart404-title">
        {copy.title}
      </h1>
      {copy.pill && (
        <span className="px-3 py-1 text-sm border rounded-full border-slate-200 text-slate-600" data-testid="smart404-pill">
          {copy.pill}
        </span>
      )}
      {copy.line && <p className="text-sm leading-6 text-slate-500 text-balance">{copy.line}</p>}
      {(withSearch || primary || secondary) && (
        <div className="flex flex-col w-full gap-2 mt-1">
          {withSearch && <SearchBox initial={searchTextOf(resolution)} />}
          {primary && (
            <Link href={primary.href} className={PRIMARY_BUTTON} data-testid="smart404-primary">
              {primary.text}
            </Link>
          )}
          {secondary && (
            <Link href={secondary.href} className={SECONDARY_BUTTON} data-testid="smart404-secondary">
              {secondary.text}
            </Link>
          )}
        </div>
      )}
    </section>
  );
};

/** 2 — the answer, as the search's own cards; its «همه …» is the one link to the page those cards are the top of */
const Answer = ({ resolution }: { resolution: Resolution }) => {
  const answer = answerOf(resolution);
  if (!answer) return null;
  const others = otherNamesakesOf(resolution);
  return (
    <section className="flex flex-col gap-3" data-testid={`smart404-section-${answer.section.id}`}>
      {answer.heading && (
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-bold text-slate-800">{answer.heading}</h2>
        </div>
      )}
      {answer.section.hits.slice(0, answer.max).map(hit => (
        <div key={String(hit.url ?? hit.id)} className={LIST_CARD} data-testid="smart404-card">
          <HitCard hit={hit} showAddress />
        </div>
      ))}
      {answer.all && (
        <Link href={answer.all.href} className={SECONDARY_BUTTON} data-testid="smart404-all">
          {answer.all.text}
        </Link>
      )}
      {others && (
        <Link href={others.href} className="py-1 text-sm font-medium text-center text-primary" data-testid="smart404-others">
          {others.text}
        </Link>
      )}
    </section>
  );
};

/**
 * 3 — online visit of the same specialty, as the search page's own bar (`consultBanner`: the pulsing phone in teal,
 * «همین الان با پزشک متخصص … گفت‌وگو کنید», the photos of real online doctors, «گفت‌وگو با پزشک»). The full bar won the
 * site's own A/B (!803, !818); here it leads straight to that specialty's online list.
 */
const OnlineBar = ({ resolution }: { resolution: Resolution }) => {
  const online = onlineOf(resolution);
  if (!online) return null;
  const photos = onlineDoctorPhotos(online.hits);
  return (
    <Link
      href={online.more.href}
      className="relative flex flex-col items-center p-4 space-y-4 overflow-hidden text-teal-700 bg-white rounded-lg"
      data-testid="smart404-online"
    >
      <div className="flex items-center px-3 space-s-2">
        <span className="relative flex items-center justify-center w-10 h-10 shrink-0 before:absolute before:w-10 before:h-10 before:rounded-full before:bg-teal-700 before:opacity-30 before:animate-ping">
          <PhoneIcon width={22} height={22} />
        </span>
        <span className="text-base font-medium text-balance">همین الان با پزشک متخصص {online.topic} گفت‌وگو کنید</span>
      </div>
      <div className={classNames('flex items-end w-full', photos.length ? 'justify-between' : 'justify-end')}>
        {photos.length > 0 && (
          <div className="flex items-center" aria-hidden="true">
            {photos.map((photo, i) => (
              <img
                key={photo.id}
                src={getImageUrl(photo.src, 'https://cdn.paziresh24.com')}
                alt=""
                width={44}
                height={44}
                decoding="async"
                loading="lazy"
                className={classNames('w-11 h-11 shrink-0 rounded-full object-cover border-2 border-white bg-slate-100', { '-ms-3': i > 0 })}
              />
            ))}
          </div>
        )}
        <span className="inline-flex items-center justify-between w-32 h-9 px-3 text-sm font-medium text-white rounded-lg bg-primary">
          گفت‌وگو با پزشک
          <ChevronIcon dir="left" />
        </span>
      </div>
    </Link>
  );
};

/** 4 — for anything else: the home page's search box, empty */
const SearchElse = ({ other }: { other: boolean }) => (
  <section className="flex flex-col gap-3 p-4 bg-white rounded-lg" data-testid="smart404-search-else">
    <h2 className="text-sm font-bold text-slate-700">{other ? 'دنبال پزشک یا مرکز دیگری هستید؟' : 'دنبال پزشک یا مرکز درمانی هستید؟'}</h2>
    <SearchBox initial="" />
  </section>
);

const Loading = () => (
  <div className="flex flex-col items-center gap-3 p-5 bg-white rounded-lg" data-testid="smart404-loading">
    <Skeleton w="8rem" h="5rem" rounded="md" />
    <Skeleton w="4rem" h="1.5rem" rounded="md" />
    <Skeleton w="70%" h="1.75rem" rounded="md" />
    <Skeleton w="90%" h="1rem" rounded="md" />
  </div>
);

export const Smart404Content = ({ resolution }: { resolution: Resolution }) => {
  const online = onlineOf(resolution);
  const answer = answerOf(resolution);
  // the engine's order: online first where the search's own rule says so (ghane §9.1), the same city first for a removed doctor
  const onlineFirst = !!online && !!answer && resolution.sections.findIndex(s => s.id === 'online') < resolution.sections.findIndex(s => s.id === answer.section.id);
  return (
    <div className="flex flex-col gap-3" data-scenario={resolution.scenario}>
      <StatusCard resolution={resolution} />
      {onlineFirst && <OnlineBar resolution={resolution} />}
      <Answer resolution={resolution} />
      {!onlineFirst && <OnlineBar resolution={resolution} />}
      {!searchIsTheAnswer(resolution) && <SearchElse other={!['appointment', 'search_fix'].includes(resolution.scenario)} />}
    </div>
  );
};

const Smart404Page = ({ statusCode, withLayout }: { statusCode: number; withLayout: boolean }) => {
  const path = window.location.pathname;
  const { data, isLoading, isError } = useQuery(
    ['smart404', path, statusCode],
    () => resolveMissingPage(path, siteSearch, { status: statusCode, probeCenter: siteCenterProbe, lastKnown: profileLastKnown() }),
    { staleTime: 5 * 60 * 1000, retry: 0, refetchOnWindowFocus: false },
  );
  const resolution = isError ? fallbackResolution(path) : data;
  // ours only, never on the page: which scenario the engine chose (turn the preview off with ?smart404=0)
  useEffect(() => {
    if (resolution) console.info('[smart404]', SCENARIO_LABEL[resolution.scenario], resolution.serverAdvice);
  }, [resolution]);
  const page: ReactNode = (
    <SearchGlobalContextsProvider>
      <>
        <Head>
          <title>{`${statusCode === 410 ? 'صفحه در دسترس نیست' : 'صفحه پیدا نشد'} | پذیرش۲۴`}</title>
        </Head>
        <main className="w-full bg-gray-100" data-smart404 dir="rtl">
          <div className="flex flex-col w-full max-w-xl p-4 mx-auto pb-28 md:py-8">
            {isLoading || !resolution ? <Loading /> : <Smart404Content resolution={resolution} />}
          </div>
        </main>
      </>
    </SearchGlobalContextsProvider>
  );
  return withLayout ? <LayoutWithHeaderAndFooter>{page}</LayoutWithHeaderAndFooter> : <>{page}</>;
};

export default Smart404Page;
