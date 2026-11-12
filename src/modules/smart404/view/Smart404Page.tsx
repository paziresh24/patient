import { search } from '@/common/apis/services/search/search';
import Skeleton from '@/common/components/atom/skeleton';
import useResponsive from '@/common/hooks/useResponsive';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import CalenderIcon from '@/common/components/icons/calender';
import CheckIcon from '@/common/components/icons/check';
import ChevronIcon from '@/common/components/icons/chevron';
import CloseIcon from '@/common/components/icons/close';
import SearchIcon from '@/common/components/icons/search';
import classNames from '@/common/utils/classNames';
import { getImageUrl } from '@/common/utils/getImageUrl';
import { cardActions, cardAddress, cardUrl, fullName } from '@/modules/search/components/landingV0/landingPick';
import { ItemsBox, LandingBox, Scroller } from '@/modules/search/components/landingV0/landingTiles';
import { getSpecialtyIcon } from '@/modules/search/functions/specialtyIcon';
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
import { CenterProbe, fallbackResolution, Resolution, resolveMissingPage, Scenario, SearchFn, Section } from '../engine/resolve';
import { turnSmart404Off } from '../flag';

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
  const response = await fetch(`/center/${encodeURIComponent(slug)}/`, {
    method: 'HEAD',
    redirect: 'follow',
    credentials: 'omit',
    signal: AbortSignal.timeout(4000),
  });
  const path = new URL(response.url, window.location.origin).pathname;
  return response.ok && response.redirected && path.startsWith('/dr/') ? path : undefined;
};

const SCENARIO_LABEL: Record<Scenario, string> = {
  doctor_office: 'لینک مطب',
  doctor_moved: 'پزشک با نشانی تازه',
  doctor_homonyms: 'پزشکان هم‌نام',
  doctor_gone_alternatives: 'پزشک غیرفعال، جایگزین در همان شهر',
  doctor_gone_no_local: 'شهر بدون جایگزین حضوری',
  doctor_gone_unknown: 'پزشک غیرفعال، تخصص نامعلوم',
  center_moved: 'مرکز با نشانی تازه',
  center_gone: 'مرکز غیرفعال',
  search_fix: 'صفحه جستجوی قدیمی',
  appointment: 'لینک نوبت',
  general: 'صفحه عمومی',
};

type Tone = 'found' | 'missing' | 'info';

const toneOf = (scenario: Scenario): Tone =>
  ['doctor_office', 'doctor_moved', 'center_moved', 'search_fix'].includes(scenario)
    ? 'found'
    : scenario === 'appointment'
    ? 'info'
    : 'missing';

/** A small status line above the title: what happened, in two words, before anything else is read. */
const StatusChip = ({ tone }: { tone: Tone }) => {
  const style = {
    found: { text: 'پیدا شد', className: 'bg-green-50 text-green-700', icon: <CheckIcon className="w-3.5 h-3.5" /> },
    missing: { text: 'این صفحه پیدا نشد', className: 'bg-slate-100 text-slate-600', icon: <SearchIcon className="w-3.5 h-3.5" /> },
    info: { text: 'لینک نوبت', className: 'bg-primary/10 text-primary', icon: <CalenderIcon className="w-3.5 h-3.5" /> },
  }[tone];
  return (
    <span
      className={classNames('inline-flex items-center self-start gap-1 px-2.5 py-1 text-xs font-medium rounded-full', style.className)}
      data-testid="smart404-status"
    >
      {style.icon}
      {style.text}
    </span>
  );
};

/** The search results' own card, with the search results' own field mapping (landingPick). */
const HitCard = ({ hit, showAddress }: { hit: SearchHit; showAddress: boolean }) => {
  const card = hit as any;
  const name = fullName(card);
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
      badges={card.badges ?? []}
      actionButtons={cardActions(card.actions)}
      address={(showAddress && cardAddress(card.display_address)) || undefined}
      url={cardUrl(card)}
    />
  );
};

/** One card of a horizontal strip: the landing rows' own frame (equal heights, buttons on one line). */
const ROW_CARD =
  'flex w-[85%] shrink-0 snap-start overflow-hidden border rounded-lg border-slate-200 bg-white md:w-[20rem] [&>*]:w-full [&>*]:h-full [&>*]:flex [&>*]:flex-col [&_[class*=actionButtonsContainer]]:mt-auto';
/** the landing's doctor rows: no box of their own around the strip */
const DOCTOR_BAND = '!bg-transparent !shadow-none !px-0 !py-1';
const LIST_CARD = 'overflow-hidden bg-white border rounded-lg border-slate-200';

/** The doctor or center the address meant: one card, full width, with its address. */
const MatchSection = ({ section }: { section: Section }) => (
  <div className="flex flex-col gap-3" data-testid={`smart404-section-${section.id}`}>
    {section.hits.map(hit => (
      <div key={String(hit.url ?? hit.id)} className={LIST_CARD} data-testid="smart404-card">
        <HitCard hit={hit} showAddress />
      </div>
    ))}
  </div>
);

/** Namesakes: a list to choose from, the city and the specialty under each name. */
const ListSection = ({ section }: { section: Section }) => (
  <LandingBox
    title="پزشکان با همین نام"
    subtitle="شهر و تخصص هر پزشک زیر نامش آمده است"
    allHref={section.more?.href}
    className={DOCTOR_BAND}
    testId={`smart404-section-${section.id}`}
  >
    <div className="flex flex-col gap-3">
      {section.hits.map(hit => (
        <div key={String(hit.url ?? hit.id)} className={LIST_CARD} data-testid="smart404-card">
          <HitCard hit={hit} showAddress />
        </div>
      ))}
    </div>
  </LandingBox>
);

/** Alternatives: the landing rows' strip — one card in view, the next one peeking, «مشاهده همه» on the title line. */
const RowSection = ({ section, showAddress }: { section: Section; showAddress: boolean }) => (
  <LandingBox
    title={section.title ?? ''}
    subtitle={section.note}
    allHref={section.more?.href}
    className={DOCTOR_BAND}
    testId={`smart404-section-${section.id}`}
  >
    <Scroller count={section.hits.length}>
      {section.hits.map(hit => (
        <div key={String(hit.url ?? hit.id)} className={ROW_CARD} data-testid="smart404-card">
          <HitCard hit={hit} showAddress={showAddress} />
        </div>
      ))}
    </Scroller>
  </LandingBox>
);

const SectionBlock = ({ section, scenario }: { section: Section; scenario: Scenario }) => {
  if (section.id === 'match') return <MatchSection section={section} />;
  if (section.id === 'homonyms') return <ListSection section={section} />;
  // other cities' doctors and centers need their address; same-city alternatives do not
  const showAddress = ['online', 'capital', 'nearby', 'centers'].includes(section.id) || scenario === 'center_gone';
  return <RowSection section={section} showAddress={showAddress} />;
};

/** Every specialty group with the home page's icons, a strip and the rest in the site's own sheet. */
const Specialties = ({ chips }: { chips: NonNullable<Resolution['chips']> }) => (
  <ItemsBox
    title="دنبال کدام تخصص بودید؟"
    items={chips.map(chip => ({ id: chip.href, label: chip.text, href: chip.href, icon: getSpecialtyIcon(chip.href) }))}
    kind="tiles"
    visible={10}
    testId="smart404-specialties"
    onItem={() => undefined}
  />
);

/** The home page's search box, with the name from the address already typed in (cleared again when the page goes). */
const SearchBox = ({ initial }: { initial: string }) => {
  const [value, setValue] = useState(initial);
  const setUserSearchValue = useSearchStore(state => state.setUserSearchValue);
  useEffect(() => {
    if (!initial) return;
    setUserSearchValue(initial);
    return () => setUserSearchValue('');
  }, [initial, setUserSearchValue]);
  const { isMobile } = useResponsive();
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

/** Actions: a real button only where it is the page's one way forward; otherwise quiet links. */
const Actions = ({ resolution }: { resolution: Resolution }) => {
  if (!resolution.actions.length) return null;
  const leading = resolution.scenario === 'appointment' || (resolution.scenario === 'doctor_office' && !resolution.sections.length);
  const [first, ...rest] = resolution.actions;
  return (
    <div className="flex flex-col gap-2" data-testid="smart404-actions">
      {leading && (
        <Link
          href={first.href}
          className="flex items-center justify-center px-4 text-sm font-bold text-white rounded-lg h-11 bg-primary press"
        >
          {first.text}
        </Link>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {(leading ? rest : resolution.actions).map(action => (
          <Link key={action.href} href={action.href} className="flex items-center gap-1 py-1.5 text-sm font-medium text-primary">
            {action.text}
            <ChevronIcon dir="left" className="w-3 h-3" />
          </Link>
        ))}
      </div>
    </div>
  );
};

const Hero = ({ resolution }: { resolution: Resolution }) => (
  <section className="flex flex-col gap-3 p-4 bg-white rounded-lg shadow-card md:p-5" data-testid="smart404-header">
    <StatusChip tone={toneOf(resolution.scenario)} />
    <div className="flex flex-col gap-1">
      <h1 className="text-lg font-bold leading-8 text-slate-800" data-testid="smart404-title">
        {resolution.title}
      </h1>
      <p className="text-sm leading-6 text-slate-500">{resolution.subtitle}</p>
    </div>
    {resolution.searchText !== undefined && <SearchBox initial={resolution.searchText} />}
    <Actions resolution={resolution} />
  </section>
);

const Loading = () => (
  <div className="flex flex-col gap-5" data-testid="smart404-loading">
    <div className="flex flex-col gap-3 p-4 bg-white rounded-lg shadow-card">
      <Skeleton w="6rem" h="1.5rem" rounded="full" />
      <Skeleton w="75%" h="1.5rem" rounded="md" />
      <Skeleton w="95%" h="1rem" rounded="md" />
    </div>
    <Skeleton w="40%" h="1.25rem" rounded="md" />
    <div className="flex gap-3 overflow-hidden">
      <Skeleton w="85%" h="12rem" rounded="lg" />
      <Skeleton w="15%" h="12rem" rounded="lg" />
    </div>
  </div>
);

/** The preview's own line, in the page flow (never over the content): which scenario the engine chose, and ✕. */
const PreviewBar = ({ resolution }: { resolution?: Resolution }) => (
  <div
    className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs rounded-full bg-slate-800/90 text-white/90"
    data-testid="smart404-preview-bar"
  >
    <span className="truncate">
      پیش‌نمایش ۴۰۴{resolution && ` · ${SCENARIO_LABEL[resolution.scenario]} · سرور: ${resolution.serverAdvice.status}`}
    </span>
    <button
      type="button"
      aria-label="خاموش کردن پیش‌نمایش"
      className="flex items-center justify-center w-6 h-6 rounded-full shrink-0 bg-white/15"
      onClick={() => {
        turnSmart404Off();
        window.location.reload();
      }}
    >
      <CloseIcon className="w-3.5 h-3.5" />
    </button>
  </div>
);

export const Smart404Content = ({ resolution }: { resolution: Resolution }) => (
  <div className="flex flex-col gap-5" data-scenario={resolution.scenario}>
    <Hero resolution={resolution} />
    {resolution.sections.map(section => (
      <SectionBlock key={section.id} section={section} scenario={resolution.scenario} />
    ))}
    {resolution.chips && resolution.chips.length > 0 && <Specialties chips={resolution.chips} />}
  </div>
);

const Smart404Page = ({ statusCode, withLayout }: { statusCode: number; withLayout: boolean }) => {
  const path = window.location.pathname;
  const { data, isLoading, isError } = useQuery(
    ['smart404', path, statusCode],
    () => resolveMissingPage(path, siteSearch, { status: statusCode, probeCenter: siteCenterProbe }),
    { staleTime: 5 * 60 * 1000, retry: 0, refetchOnWindowFocus: false },
  );
  const resolution = isError ? fallbackResolution(path) : data;
  const page: ReactNode = (
    <SearchGlobalContextsProvider>
      <>
        <Head>
          <title>{`${statusCode === 410 ? 'صفحه در دسترس نیست' : 'صفحه پیدا نشد'} | پذیرش۲۴`}</title>
        </Head>
        <main className="flex flex-col w-full max-w-2xl gap-3 px-4 pt-3 pb-28 mx-auto md:pt-6" data-smart404 dir="rtl">
          <PreviewBar resolution={resolution} />
          {isLoading || !resolution ? <Loading /> : <Smart404Content resolution={resolution} />}
        </main>
      </>
    </SearchGlobalContextsProvider>
  );
  return withLayout ? <LayoutWithHeaderAndFooter>{page}</LayoutWithHeaderAndFooter> : <>{page}</>;
};

export default Smart404Page;
