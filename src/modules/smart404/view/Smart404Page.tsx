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
import { useQuery } from '@tanstack/react-query';
import Head from 'next/head';
import Link from 'next/link';
import { ReactNode, useEffect, useState } from 'react';
import ProductCard from '.plasmic/ProductCard';
import SearchGlobalContextsProvider from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import type { SearchHit } from '../engine/match';
import type { Category } from '../engine/parse';
import { CenterProbe, fallbackResolution, Resolution, resolveMissingPage, Scenario, SearchFn } from '../engine/resolve';
import { useSmart404Variant } from '../flag';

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

/** «دکتر X» as the page should say it (the hit's own name when we have the doctor, else the name read from the address) */
const doctorName = (resolution: Resolution): string => {
  const name = resolution.name ?? '';
  return !name || name.startsWith('دکتر') || resolution.parsed.kind === 'center' ? name : `دکتر ${name}`;
};

/** where the one clear way forward of a scenario goes (none where the cards or the search box are the way) */
const primaryAction = (resolution: Resolution): { text: string; href: string } | undefined => {
  const { scenario, parsed, sections, actions } = resolution;
  const specialty = parsed.specialty?.name;
  const city = parsed.city?.name;
  const alternatives = sections.find(section => section.id === 'alternatives');
  const online = sections.find(section => section.id === 'online');
  if (scenario === 'doctor_gone_alternatives' && alternatives?.more)
    return { text: `پزشکان ${specialty}${city ? ` در ${city}` : ''}`, href: alternatives.more.href };
  if (scenario === 'doctor_gone_no_local' && online?.more) return { text: `ویزیت آنلاین ${specialty}`, href: online.more.href };
  if (scenario === 'center_gone') return actions.find(link => link.href.includes('result_type'));
  if (scenario === 'search_fix') return actions[0];
  if (scenario === 'appointment') return { text: 'نوبت‌های من', href: '/patient/appointments/' };
  return undefined;
};

/** Title and one line per scenario. Only what the page knows: a namesake is asked about, never «moved». */
const copyOf = (resolution: Resolution, variant: 'a' | 'b'): { label: string; title: string; line?: string } => {
  const name = doctorName(resolution);
  const { scenario, parsed, sections } = resolution;
  const specialty = parsed.specialty?.name;
  const city = parsed.city?.name;
  const near = sections.some(section => section.id === 'homonyms') && resolution.title.startsWith('منظورتان');
  const notFound = 'صفحه پیدا نشد';
  switch (scenario) {
    case 'doctor_office':
      return { label: 'آدرس مطب عوض شده', title: variant === 'a' ? `${name} این‌جاست` : `صفحه ${name}`, line: 'آدرس، تلفن و نوبت این مطب در صفحه خود پزشک است.' };
    case 'doctor_moved':
      return { label: notFound, title: `${name} را می‌خواستید؟`, line: 'این صفحه دیگر نیست؛ پزشکی با همین نام در پذیرش۲۴ هست.' };
    case 'doctor_homonyms':
      return near
        ? { label: notFound, title: 'منظورتان یکی از این پزشکان است؟', line: 'پزشکانی با نامِ نزدیک پیدا کردیم.' }
        : { label: notFound, title: `کدام ${name}؟`, line: 'چند پزشک با این نام در پذیرش۲۴ هستند.' };
    case 'doctor_gone_alternatives':
      return { label: notFound, title: `صفحه ${name} پیدا نشد`, line: `می‌توانید پزشکان ${specialty}${city ? ` در ${city}` : ''} را ببینید.` };
    case 'doctor_gone_no_local':
      return { label: notFound, title: `صفحه ${name} پیدا نشد`, line: `می‌توانید ویزیت آنلاین ${specialty} را ببینید.` };
    case 'doctor_gone_unknown':
      return variant === 'a'
        ? { label: notFound, title: name ? `صفحه ${name} پیدا نشد` : 'صفحه این پزشک پیدا نشد', line: 'نام پزشک را جستجو کنید.' }
        : { label: notFound, title: name ? `${name} را جستجو کنید` : 'پزشک را جستجو کنید' };
    case 'center_moved':
      return { label: notFound, title: `${resolution.name} را می‌خواستید؟`, line: 'این صفحه دیگر نیست؛ مرکزی با همین نام در پذیرش۲۴ هست.' };
    case 'center_gone':
      return variant === 'a'
        ? { label: notFound, title: 'صفحه این مرکز پیدا نشد', line: city ? `می‌توانید مراکز درمانی ${city} را ببینید.` : 'نام مرکز را جستجو کنید.' }
        : { label: notFound, title: 'مرکز را جستجو کنید' };
    case 'search_fix':
      return { label: 'این جستجو پیدا نشد', title: variant === 'a' ? 'این جستجو پیدا نشد' : 'شاید این را می‌خواستید', line: variant === 'a' ? 'صفحه نزدیک به آن:' : undefined };
    case 'appointment':
      return { label: 'لینک نوبت باز نشد', title: variant === 'a' ? 'این لینک نوبت باز نشد' : 'نوبت‌هایتان این‌جاست', line: variant === 'a' ? 'نوبت‌هایی که از پذیرش۲۴ گرفته‌اید در «نوبت‌های من» است.' : undefined };
    default:
      return variant === 'a'
        ? { label: notFound, title: notFound, line: 'آدرس را بررسی کنید یا جستجو کنید.' }
        : { label: notFound, title: 'دنبال چه می‌گردید؟' };
  }
};

/** a list card: the new search card keeps its own look, without its search-list margins and border */
const LIST_CARD =
  'overflow-hidden bg-white border rounded-lg border-slate-200 [&>[data-doctor-card-v2]]:!m-0 [&>[data-doctor-card-v2]]:!w-full [&>[data-doctor-card-v2]]:!border-0';
/** the site's own button shapes (`areaNotFound`) */
const PRIMARY_BUTTON = 'flex items-center justify-center w-full min-h-[44px] rounded-lg bg-primary px-4 text-sm font-medium text-white';
const SECONDARY_BUTTON = 'flex items-center justify-center w-full min-h-[44px] rounded-lg border border-primary px-4 text-sm font-medium text-primary';

const Cards = ({ hits, testId }: { hits: SearchHit[]; testId: string }) => (
  <div className="flex flex-col gap-3" data-testid={testId}>
    {hits.map(hit => (
      <div key={String(hit.url ?? hit.id)} className={LIST_CARD} data-testid="smart404-card">
        <HitCard hit={hit} showAddress />
      </div>
    ))}
  </div>
);

const Heading = ({ title, all }: { title: string; all?: { href: string } }) => (
  <div className="flex items-center justify-between">
    <h2 className="text-sm font-bold text-slate-700">{title}</h2>
    {all && (
      <Link href={all.href} className="text-xs font-medium text-primary">
        مشاهده همه
      </Link>
    )}
  </div>
);

/** the cards a scenario shows: the doctor it found, a few namesakes, or two of the place the button leads to */
const cardsOf = (resolution: Resolution) => {
  const match = resolution.sections.find(section => section.id === 'match');
  const homonyms = resolution.sections.find(section => section.id === 'homonyms');
  // the cards preview exactly the page the button leads to: the same city first, online visit only when the button is online
  const byId = (id: string) => resolution.sections.find(section => section.id === id);
  return { match, homonyms, preview: byId('alternatives') ?? byId('online') ?? byId('fixed') };
};

const searchTextOf = (resolution: Resolution) =>
  resolution.searchText ?? (resolution.parsed.latin ? '' : resolution.parsed.nameTokens.join(' '));

/**
 * Design A — the site's own «nothing here» view (`areaNotFound`, `errorPage`): grey like the search page, a short white
 * block (a small red «۴۰۴», the title, one line, one button), then at most three of the search's white cards.
 */
const DesignA = ({ resolution }: { resolution: Resolution }) => {
  const copy = copyOf(resolution, 'a');
  const primary = primaryAction(resolution);
  const { match, homonyms, preview } = cardsOf(resolution);
  const withSearch = ['doctor_gone_unknown', 'general'].includes(resolution.scenario) || (resolution.scenario === 'center_gone' && !primary);
  return (
    <div className="flex flex-col gap-4" data-scenario={resolution.scenario} data-design="a">
      <section className="flex flex-col items-center gap-2 p-5 text-center bg-white rounded-lg" data-testid="smart404-header">
        <span className="text-4xl font-bold text-red-600" aria-hidden="true" data-testid="smart404-mark">
          ۴۰۴
        </span>
        <h1 className="text-lg font-bold text-slate-800" data-testid="smart404-title">
          {copy.title}
        </h1>
        {copy.line && <p className="text-sm leading-6 text-slate-600">{copy.line}</p>}
        <div className="flex flex-col w-full max-w-sm gap-2 mt-2">
          {withSearch && <SearchBox initial={searchTextOf(resolution)} />}
          {primary && (
            <Link href={primary.href} className={PRIMARY_BUTTON} data-testid="smart404-primary">
              {primary.text}
            </Link>
          )}
          {resolution.scenario === 'general' && (
            <Link href="/" className={SECONDARY_BUTTON}>
              صفحه اصلی
            </Link>
          )}
        </div>
      </section>
      {match && <Cards hits={match.hits.slice(0, 1)} testId="smart404-section-match" />}
      {resolution.scenario === 'doctor_moved' && resolution.actions[0] && (
        <Link href={resolution.actions[0].href} className="text-sm font-medium text-center text-primary">
          {resolution.actions[0].text}
        </Link>
      )}
      {homonyms && (
        <>
          <Heading title="پزشکان با این نام" all={{ href: `/s/?text=${encodeURIComponent(resolution.parsed.nameTokens.join(' '))}` }} />
          <Cards hits={homonyms.hits.slice(0, 3)} testId="smart404-section-homonyms" />
        </>
      )}
      {preview && !match && !homonyms && <Cards hits={preview.hits.slice(0, 2)} testId={`smart404-section-${preview.id}`} />}
    </div>
  );
};

/** «تهران · متخصص قلب» for one namesake: the chip is the answer to «which one?» and leads to that doctor */
const namesakeChip = (hit: SearchHit) => {
  const city = Array.isArray(hit.centers) ? hit.centers.find(center => typeof center?.city_name === 'string')?.city_name : undefined;
  const expertise = typeof hit.display_expertise === 'string' ? hit.display_expertise.split(/[،,]/)[0].trim() : '';
  return [city, expertise].filter(Boolean).join(' · ') || String(hit.title ?? '');
};

const Chip = ({ href, text }: { href: string; text: string }) => (
  <Link
    href={href}
    className="inline-flex items-center px-3.5 py-2.5 text-sm font-medium border rounded-full border-slate-200 bg-white text-slate-700"
    data-testid="smart404-chip"
  >
    {text}
  </Link>
);

/**
 * Design B — the home page with a small 404 line: white, today's «۴۰۴ | صفحه پیدا نشد» in Persian and small, the title,
 * the home page's search box already holding our guess, then chips (each one a single way on) instead of rows of cards.
 */
const DesignB = ({ resolution }: { resolution: Resolution }) => {
  const copy = copyOf(resolution, 'b');
  const primary = primaryAction(resolution);
  const { match, homonyms } = cardsOf(resolution);
  const appointment = resolution.scenario === 'appointment';
  const office = resolution.scenario === 'doctor_office';
  return (
    <div className="flex flex-col items-stretch gap-4" data-scenario={resolution.scenario} data-design="b">
      <div className="flex items-center justify-center gap-3 text-slate-500" data-testid="smart404-mark">
        <span className="text-xl font-bold" aria-hidden="true">
          ۴۰۴
        </span>
        <span className="h-6 border-r border-slate-300" aria-hidden="true" />
        <span className="text-sm">{copy.label}</span>
      </div>
      <h1 className="text-lg font-bold text-center text-slate-800" data-testid="smart404-title">
        {copy.title}
      </h1>
      {office && match && <Cards hits={match.hits.slice(0, 1)} testId="smart404-section-match" />}
      {appointment ? (
        <Link href="/patient/appointments/" className={PRIMARY_BUTTON} data-testid="smart404-primary">
          نوبت‌های من
        </Link>
      ) : (
        <SearchBox initial={office ? '' : searchTextOf(resolution)} />
      )}
      {!office && match && <Cards hits={match.hits.slice(0, 1)} testId="smart404-section-match" />}
      {homonyms && (
        <div className="flex flex-wrap justify-center gap-2" data-testid="smart404-section-homonyms">
          {homonyms.hits.slice(0, 6).map(hit => (
            <Chip key={String(hit.url ?? hit.id)} href={String(hit.url)} text={namesakeChip(hit)} />
          ))}
        </div>
      )}
      {primary && !appointment && (
        <div className="flex justify-center">
          <Chip href={primary.href} text={primary.text} />
        </div>
      )}
    </div>
  );
};

const Loading = () => (
  <div className="flex flex-col items-center gap-3 p-5" data-testid="smart404-loading">
    <Skeleton w="4rem" h="2.5rem" rounded="md" />
    <Skeleton w="70%" h="1.5rem" rounded="md" />
    <Skeleton w="100%" h="3rem" rounded="lg" />
  </div>
);

export const Smart404Content = ({ resolution, variant = 'a' }: { resolution: Resolution; variant?: 'a' | 'b' }) =>
  variant === 'b' ? <DesignB resolution={resolution} /> : <DesignA resolution={resolution} />;

const Smart404Page = ({ statusCode, withLayout }: { statusCode: number; withLayout: boolean }) => {
  const path = window.location.pathname;
  const { data, isLoading, isError } = useQuery(
    ['smart404', path, statusCode],
    () => resolveMissingPage(path, siteSearch, { status: statusCode, probeCenter: siteCenterProbe }),
    { staleTime: 5 * 60 * 1000, retry: 0, refetchOnWindowFocus: false },
  );
  const resolution = isError ? fallbackResolution(path) : data;
  const variant = useSmart404Variant();
  // ours only, never on the page: which scenario the engine chose (turn the preview off with ?smart404=0)
  useEffect(() => {
    if (resolution) console.info('[smart404]', variant, SCENARIO_LABEL[resolution.scenario], resolution.serverAdvice);
  }, [resolution, variant]);
  const page: ReactNode = (
    <SearchGlobalContextsProvider>
      <>
        <Head>
          <title>{`${statusCode === 410 ? 'صفحه در دسترس نیست' : 'صفحه پیدا نشد'} | پذیرش۲۴`}</title>
        </Head>
        <main className={classNames('w-full', variant === 'a' ? 'bg-gray-100' : 'bg-white')} data-smart404 dir="rtl">
          <div className={classNames('flex flex-col w-full max-w-md mx-auto pb-28', variant === 'a' ? 'p-4' : 'px-4 pt-8')}>
            {isLoading || !resolution ? <Loading /> : <Smart404Content resolution={resolution} variant={variant} />}
          </div>
        </main>
      </>
    </SearchGlobalContextsProvider>
  );
  return withLayout ? <LayoutWithHeaderAndFooter>{page}</LayoutWithHeaderAndFooter> : <>{page}</>;
};

export default Smart404Page;
