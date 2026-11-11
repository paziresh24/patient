import { search } from '@/common/apis/services/search/search';
import Skeleton from '@/common/components/atom/skeleton';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import CalenderIcon from '@/common/components/icons/calender';
import ChevronIcon from '@/common/components/icons/chevron';
import CloseIcon from '@/common/components/icons/close';
import DoctorIcon from '@/common/components/icons/doctor';
import HospitalIcon from '@/common/components/icons/hospital';
import SearchIcon from '@/common/components/icons/search';
import classNames from '@/common/utils/classNames';
import { getImageUrl } from '@/common/utils/getImageUrl';
import { useSearchStore } from '@/modules/search/store/search';
import { cardActions, cardAddress, cardUrl, fullName } from '@/modules/search/components/landingV0/landingPick';
import Suggestion from '@/modules/search/view/suggestion';
import { useQuery } from '@tanstack/react-query';
import Head from 'next/head';
import Link from 'next/link';
import { ReactNode, useEffect, useState } from 'react';
import ProductCard from '.plasmic/ProductCard';
import SearchGlobalContextsProvider from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import type { SearchHit } from '../engine/match';
import type { Category } from '../engine/parse';
import { fallbackResolution, Resolution, resolveMissingPage, Scenario, SearchFn, Section } from '../engine/resolve';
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

const SCENARIO_LABEL: Record<Scenario, string> = {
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

const iconFor = (resolution: Resolution) => {
  const className = 'w-6 h-6';
  if (resolution.scenario === 'appointment') return <CalenderIcon className={className} />;
  if (resolution.parsed.kind === 'center') return <HospitalIcon className={className} />;
  if (resolution.parsed.kind === 'doctor') return <DoctorIcon className={className} />;
  return <SearchIcon className={className} />;
};

/** The search results' own card, with the search results' own field mapping (landingPick). */
const HitCard = ({ hit, showAddress }: { hit: SearchHit; showAddress: boolean }) => {
  const card = hit as any;
  const name = fullName(card);
  return (
    <div data-testid="smart404-card">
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
    </div>
  );
};

const SectionBlock = ({ section, showAddress }: { section: Section; showAddress: boolean }) => (
  <section className="flex flex-col gap-3" data-testid={`smart404-section-${section.id}`}>
    {(section.title || section.note) && (
      <div className="flex flex-col gap-0.5 px-1">
        {section.title && <h2 className="text-base font-bold leading-7 text-slate-800">{section.title}</h2>}
        {section.note && <span className="text-xs font-medium text-slate-500">{section.note}</span>}
      </div>
    )}
    <div className="flex flex-col gap-3">
      {section.hits.map(hit => (
        <HitCard key={String(hit.url ?? hit.id)} hit={hit} showAddress={showAddress} />
      ))}
    </div>
    {section.more && (
      <Link
        href={section.more.href}
        className="flex items-center self-start gap-1 px-1 py-2 text-sm font-medium text-primary"
        data-testid="smart404-more"
      >
        {section.more.text}
        <ChevronIcon dir="left" className="w-3 h-3" />
      </Link>
    )}
  </section>
);

const Chips = ({ chips }: { chips: NonNullable<Resolution['chips']> }) => (
  <section className="flex flex-col gap-3" data-testid="smart404-chips">
    <h2 className="px-1 text-base font-bold leading-7 text-slate-800">دنبال کدام تخصص بودید؟</h2>
    <div className="flex flex-wrap gap-2">
      {chips.map(chip => (
        <Link
          key={chip.href}
          href={chip.href}
          className="px-3 py-2 text-sm font-medium bg-white border border-solid rounded-full border-slate-200 text-slate-700 press"
        >
          {chip.text}
        </Link>
      ))}
    </div>
  </section>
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
  return (
    <div className="w-full [&>div]:border-2 [&>div]:border-primary [&>div]:rounded-lg" data-testid="smart404-search">
      <Suggestion defaultInputValue={value} setDefaultInputValue={setValue} className="!p-0" />
    </div>
  );
};

const Header = ({ resolution }: { resolution: Resolution }) => (
  <section className="flex flex-col gap-4 p-5 bg-white rounded-lg md:p-6" data-testid="smart404-header">
    <div className="flex items-start gap-3">
      <span className="flex items-center justify-center w-11 h-11 rounded-full shrink-0 bg-primary/10 text-primary">
        {iconFor(resolution)}
      </span>
      <div className="flex flex-col gap-1.5 min-w-0">
        <h1 className="text-lg font-bold leading-8 text-slate-800" data-testid="smart404-title">
          {resolution.title}
        </h1>
        <p className="text-sm leading-6 text-slate-500">{resolution.subtitle}</p>
      </div>
    </div>
    {resolution.searchText !== undefined && <SearchBox initial={resolution.searchText} />}
    {resolution.actions.length > 0 && (
      <div className="flex flex-wrap gap-2" data-testid="smart404-actions">
        {resolution.actions.map((action, i) => {
          const primary = i === 0 && resolution.scenario === 'appointment';
          return (
            // a link that looks like the site's button (a <button> inside an <a> is invalid for keyboards and readers)
            <Link
              key={action.href}
              href={action.href}
              className={classNames(
                'inline-flex items-center justify-center h-10 px-4 text-sm font-medium rounded-lg press',
                primary ? 'bg-primary text-white' : 'border border-solid border-slate-200 text-slate-700 bg-white',
                i === 0 && 'grow sm:grow-0',
              )}
            >
              {action.text}
            </Link>
          );
        })}
      </div>
    )}
  </section>
);

const Loading = () => (
  <div className="flex flex-col gap-4" data-testid="smart404-loading">
    <div className="flex flex-col gap-3 p-5 bg-white rounded-lg">
      <Skeleton w="70%" h="1.5rem" rounded="md" />
      <Skeleton w="90%" h="1rem" rounded="md" />
    </div>
    <Skeleton w="100%" h="10rem" rounded="lg" />
    <Skeleton w="100%" h="10rem" rounded="lg" />
  </div>
);

/** Floating pill of the preview: which scenario the engine chose, and ✕ to switch the preview off in this browser. */
const PreviewPill = ({ resolution }: { resolution?: Resolution }) => (
  <div className="fixed z-50 flex items-center gap-2 px-3 py-2 text-xs text-white -translate-x-1/2 rounded-full shadow-lg top-[4.5rem] left-1/2 bg-slate-800/90">
    <span className="whitespace-nowrap">
      پیش‌نمایش ۴۰۴{resolution && ` · ${SCENARIO_LABEL[resolution.scenario]} · سرور: ${resolution.serverAdvice.status}`}
    </span>
    <button
      type="button"
      aria-label="خاموش کردن پیش‌نمایش"
      className="flex items-center justify-center w-6 h-6 rounded-full bg-white/15"
      onClick={() => {
        turnSmart404Off();
        window.location.reload();
      }}
    >
      <CloseIcon className="w-3.5 h-3.5" />
    </button>
  </div>
);

export const Smart404Content = ({ resolution }: { resolution: Resolution }) => {
  const showAddress = ['doctor_homonyms', 'doctor_gone_no_local', 'doctor_moved', 'center_moved', 'center_gone'].includes(
    resolution.scenario,
  );
  return (
    <div className="flex flex-col gap-6" data-scenario={resolution.scenario}>
      <Header resolution={resolution} />
      {resolution.sections.map(section => (
        <SectionBlock key={section.id} section={section} showAddress={showAddress} />
      ))}
      {resolution.chips && resolution.chips.length > 0 && <Chips chips={resolution.chips} />}
    </div>
  );
};

const Smart404Page = ({ statusCode, withLayout }: { statusCode: number; withLayout: boolean }) => {
  const path = window.location.pathname;
  const { data, isLoading, isError } = useQuery(
    ['smart404', path, statusCode],
    () => resolveMissingPage(path, siteSearch, { status: statusCode }),
    {
      staleTime: 5 * 60 * 1000,
      retry: 0,
      refetchOnWindowFocus: false,
    },
  );
  const resolution = isError ? fallbackResolution(path) : data;
  const page: ReactNode = (
    <SearchGlobalContextsProvider>
      <>
        <Head>
          <title>{`${statusCode === 410 ? 'صفحه در دسترس نیست' : 'صفحه پیدا نشد'} | پذیرش۲۴`}</title>
        </Head>
        <main className="w-full max-w-2xl px-4 pt-5 pb-28 mx-auto md:pt-8" data-smart404 dir="rtl">
          {isLoading || !resolution ? <Loading /> : <Smart404Content resolution={resolution} />}
        </main>
        <PreviewPill resolution={resolution} />
      </>
    </SearchGlobalContextsProvider>
  );
  return withLayout ? <LayoutWithHeaderAndFooter>{page}</LayoutWithHeaderAndFooter> : <>{page}</>;
};

export default Smart404Page;
