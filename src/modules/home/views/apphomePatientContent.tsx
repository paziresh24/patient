import Button from '@/common/components/atom/button';
import ChevronIcon from '@/common/components/icons/chevron';
import CalenderIcon from '@/common/components/icons/calender';
import DoctorIcon from '@/common/components/icons/doctor';
import LocationIcon from '@/common/components/icons/location';
import { Fragment } from '@/common/fragment';
import { useGetBooks } from '@/common/apis/services/booking/getBooks';
import useResponsive from '@/common/hooks/useResponsive';
import classNames from '@/common/utils/classNames';
import Result from '@/modules/search/view/result';
import HomeSpecialtyList from '@/modules/home/components/homeSpecialtyList/homeSpecialtyList';
import { useSearch } from '@/modules/search/hooks/useSearch';
import MobileToolbar from '@/modules/search/components/filters/mobileToolbar';
import MobileRowFilter from '@/modules/search/components/filters/rowFilter';
import { HomeSearchProvider } from '@/modules/search/hooks/useSearchRouter';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { BookStatus } from '@/modules/myTurn/types/bookStatus';
import { useRecentSearch } from '@/modules/search/hooks/useRecentSearch';
import { useSearchStore } from '@/modules/search/store/search';
import RecentSearch from '@/modules/search/view/recentSearch';
import Suggestion from '@/modules/search/view/suggestion';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import SearchGlobalContextsProvider from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import { useQuery } from '@tanstack/react-query';
import useShowPlasmicSuggestion from '@/modules/search/hooks/useShowPlasmicSuggestion';
import useAppSearchLayout from '@/modules/search/hooks/useAppSearchLayout';

function pickUpcomingAppointment(books: any[] | undefined) {
  if (!Array.isArray(books) || !books.length) return null;
  const now = Math.floor(Date.now() / 1000);
  return (
    books
      .filter(book => book?.delete !== 1 && book?.book_status === BookStatus.notVisited && Number(book.from) > now)
      .sort((a, b) => Number(a.from) - Number(b.from))[0] ?? null
  );
}

/** Service entry points use the same filters as search. */
const SERVICES = [
  { title: 'ویزیت آنلاین', needsCity: false, href: '/s/?turn_type=consult&ref=apphome_services', img: '/images/apphome/online-brand-blue.webp' },
  { title: 'نوبت حضوری', needsCity: true, href: '/s/?turn_type=non-consult&ref=apphome_services', img: '/images/apphome/in-person-brand-blue.webp' },
  {
    title: 'مراکز درمانی',
    needsCity: true,
    href: `/s/?result_type=${encodeURIComponent('فقط کلینیک‌ها و بیمارستان‌ها')}&ref=apphome_services`,
    img: '/images/apphome/centers-brand-blue.webp',
  },
];

const ApphomePatientContent = () => {
  const router = useRouter();
  const searchHeader = useRef<HTMLDivElement>(null);
  const [searchOffset, setSearchOffset] = useState(0);
  const [isSearchStuck, setIsSearchStuck] = useState(false);
  const showDesktopFiltersRow = useFeatureIsOn('search::desktop-filters-row');
  useEffect(() => {
    const element = searchHeader.current;
    if (!element) return;
    // Only the search box sticks: the logo/city row above it scrolls away (negative sticky top).
    const measure = () => {
      const box = element.querySelector('input')?.closest('[class*="freeBox"]') ?? element.querySelector('input');
      const offset = box ? Math.max(0, box.getBoundingClientRect().top - element.getBoundingClientRect().top - 12) : 0;
      setSearchOffset(offset);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = searchHeader.current;
    if (!element) return;
    const update = () => setIsSearchStuck(element.getBoundingClientRect().top <= -searchOffset + 0.5 && window.scrollY > 0);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [searchOffset]);
  const { recent } = useRecentSearch();
  const [defaultInputValue, setDefaultInputValue] = useState('');
  const { setIsOpenSuggestion } = useSearchStore();
  // In-person services need a city: without one, ask for it first (the header's city picker),
  // then continue to the service in that city.
  const selectedCity = useSearchStore(state => state.city);
  const { isLanding, isLoading: isSearchLoading } = useSearch();
  const pendingService = useRef<string | null>(null);
  const hasCity = Boolean(selectedCity?.en_slug) && selectedCity.en_slug !== 'ir' && String(selectedCity.id) !== '-1';
  const openService = (href: string, needsCity: boolean) => {
    if (!needsCity) return router.push(href);
    if (hasCity) return router.push(href.replace(/^\/s\//, `/s/${selectedCity.en_slug}/`));
    pendingService.current = href;
    searchHeader.current?.querySelector<HTMLElement>('[class*="PlasmicSearchInput_freeBox__gfDby"]')?.click();
  };
  useEffect(() => {
    if (!pendingService.current || !hasCity) return;
    const href = pendingService.current;
    pendingService.current = null;
    router.push(href.replace(/^\/s\//, `/s/${selectedCity.en_slug}/`));
  }, [hasCity, selectedCity?.en_slug]);
  // Same decision as the website home: no GrowthBook wait, so the old SearchBar never renders
  // first and gets swapped for the Plasmic one (that swap was a layout shift on /apphome).
  const showPlasmicSuggestion = useShowPlasmicSuggestion();
  const showPlasmicRecentSearch = useFeatureIsOn('search_plasmic_recent_search');
  const showHealthAssistantsButton = useFeatureIsOn('home-page::health-assistants-button');
  const showUpcomingAppointment = useFeatureIsOn('apphome::upcoming-appointment');
  const isLogin = useUserInfoStore(state => state.isLogin);
  const { isMobile } = useResponsive();
  const appSearchLayout = useAppSearchLayout();
  // Same source the suggestion overlay (PlasmicSearchResultQs) shows for an empty box.
  const topQueries = useQuery<string[]>(['apphome-top-query-suggestions'], async () => {
    const res = await fetch(
      'https://apigw.paziresh24.com/v1/searchia-api/v2/qs/index/slim_clinic_query_su?query=&inContent=true&spellCheckEnabled=true',
    );
    const data = await res.json();
    return data?.entity?.topQuerySuggestions ?? [];
  });
  const booksQuery = useGetBooks({ return_type: 'book', page: 1 }, { enabled: Boolean(showUpcomingAppointment && isLogin) });
  const upcoming = useMemo(
    () => (showUpcomingAppointment ? pickUpcomingAppointment(booksQuery.data?.data) : null),
    [showUpcomingAppointment, booksQuery.data],
  );
  const doctorName = [upcoming?.doctor?.name, upcoming?.doctor?.family, upcoming?.doctor?.display_name].filter(Boolean).join(' ').trim();
  const address = upcoming?.center?.address || upcoming?.center?.name || '';
  const mapsHref = address ? `https://maps.google.com/?q=${encodeURIComponent(address)}` : '';

  const upcomingCard =
    showUpcomingAppointment && upcoming ? (
      <button
        type="button"
        className="flex w-full flex-col gap-3 rounded-2xl border border-[#D6E0FF] bg-gradient-to-l from-[#F7F9FF] to-[#EEF2FF] p-3.5 text-right shadow-sm shadow-[#3262EB]/8"
        onClick={() => router.push(`/receipt/${upcoming.center_id || upcoming.center?.id}/${upcoming.book_id}`)}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#3262EB]/12 text-[#3262EB]">
              <CalenderIcon className="h-5 w-5" />
            </span>
            <div className="flex flex-col items-start">
              <span className="text-xs font-medium text-[#3262EB]">نوبت پیشِ رو</span>
              {doctorName ? (
                <span className="flex items-center gap-1 text-sm font-semibold text-slate-800">
                  <DoctorIcon className="h-4 w-4 shrink-0 text-[#3262EB]" />
                  {doctorName}
                </span>
              ) : null}
            </div>
          </div>
          <ChevronIcon dir="left" className="shrink-0 text-[#3262EB]" />
        </div>

        <div className="flex flex-col gap-2 rounded-xl bg-white/80 px-3 py-2.5">
          <div className="flex items-start gap-2 text-sm text-slate-700">
            <CalenderIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#3262EB]" />
            <span>{upcoming.book_time_string || 'زمان نوبت در رسید'}</span>
          </div>
          {address ? (
            <div className="flex items-start gap-2 text-xs leading-5 text-slate-600">
              <LocationIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#3262EB]" />
              <span className="line-clamp-2">{address}</span>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-[#3262EB]">مشاهده جزئیات</span>
          {mapsHref ? (
            <a
              href={mapsHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[#3262EB]/10 px-2.5 py-1.5 text-xs font-medium text-[#3262EB]"
              onClick={event => event.stopPropagation()}
            >
              <LocationIcon className="h-3.5 w-3.5" />
              مسیریابی
            </a>
          ) : null}
        </div>
      </button>
    ) : null;

  return (
    <>
      <Fragment name="LocationSelectionScript" />
      <main className="mx-auto flex w-full min-w-0 flex-grow flex-col pb-8 md:w-96">
        <div ref={searchHeader} data-home-search-header className="sticky z-30 w-full" style={{ top: -searchOffset }}>
          <div className="relative z-10 bg-white px-4 pb-3 pt-4">
            <Suggestion
              searchHint="keep"
              showPlasmicSuggestion={showPlasmicSuggestion}
              searchFacade
              defaultInputValue={defaultInputValue}
              setDefaultInputValue={setDefaultInputValue}
              className={classNames('!p-0', {
                '[&>div]:border-2 [&>div]:rounded-lg [&>div>div>div]:rounded-lg  [&>div>div>div>div>div>div]:rounded-none [&>div>div>div]:border-0  [&>div]:border-primary':
                  isMobile && !appSearchLayout,
              })}
            />
          </div>
          {/* Lives under the sticky search box: once it sticks, the filters slide out from behind it. */}
          <div
            data-home-search-filters
            aria-hidden={!isSearchStuck}
            className={classNames(
              'absolute inset-x-0 top-full z-0 bg-white shadow-[0_1px_0_#e5e5e5] transition-transform duration-300 ease-out [&>div]:border-0 [&>div]:px-4 [&>div]:pb-3 [&>div]:pt-0',
              isSearchStuck
                ? 'translate-y-0'
                : 'pointer-events-none invisible -translate-y-full [transition:transform_300ms_ease-out,visibility_0s_300ms]',
            )}
          >
            <SearchGlobalContextsProvider>{showDesktopFiltersRow ? <MobileToolbar /> : <MobileRowFilter />}</SearchGlobalContextsProvider>
          </div>
        </div>
        <section className="flex w-full min-w-0 flex-col gap-4 rounded-b-3xl bg-white px-4 pb-5">
          {showPlasmicRecentSearch && (
            <div className="w-full">
              <Fragment
                name="RecentSearch"
                props={{
                  onClick: (value: { name?: string } | string) => {
                    setDefaultInputValue(typeof value === 'object' && value?.name ? value.name : String(value ?? ''));
                    setIsOpenSuggestion(true);
                  },
                }}
              />
            </div>
          )}
          {recent.length > 0 && !showPlasmicRecentSearch && (
            <div className="w-full">
              <RecentSearch />
            </div>
          )}

          {topQueries.isError ? null : (
            // One swipeable row of quick searches, bleeding to the screen edges. Its height is
            // reserved while the list loads so the tiles below don't jump (layout shift).
            <div className="-mx-4 flex min-h-[32px] w-[calc(100%_+_2rem)] gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(topQueries.data ?? []).map(query => (
                <button
                  key={query}
                  type="button"
                  className="flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-700 active:bg-slate-50"
                  onClick={() => router.push(`/s/?text=${encodeURIComponent(query)}&ref=apphome_popular`)}
                >
                  {query}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 pt-1">
            {SERVICES.map(({ title, href, img, needsCity }) => (
              <button
                key={title}
                type="button"
                className="flex min-w-0 flex-col items-center gap-2 rounded-2xl text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:opacity-80"
                onClick={() => openService(href, needsCity)}
              >
                <span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[24px] bg-[#F0F3F7] [corner-shape:squircle]">
                  <img
                    src={img}
                    alt=""
                    width={96}
                    height={96}
                    className={classNames('aspect-square w-[88%] max-w-[96px] object-contain', title === 'نوبت حضوری' && 'rounded-full')}
                  />
                </span>
                <span className="text-[13px] font-semibold leading-6">{title}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="mt-5 flex w-full min-w-0 flex-col gap-5 px-4">
          {upcomingCard}
          <section data-home-search-results className="flex w-full min-w-0 flex-col gap-3">
            {isLanding && !isSearchLoading ? <HomeSpecialtyList cityName={selectedCity?.name} /> : <Result />}
          </section>

          {showHealthAssistantsButton && (
            <Button
              variant="secondary"
              className="h-16 justify-between border-[#BECEFD] bg-[#F1F4FF] font-semibold shadow-sm shadow-[#3262EB]/10"
              onClick={() => router.push('/s/?result_type=ابزارک%E2%80%8Cهای+سلامتی&text=ابزارک&ref=HomePageIcon')}
            >
              <div className="flex flex-col items-start">
                <span>دستیارهای سلامتی</span>
                <span className="text-xs font-normal">تشخیص کمبود آهن، تفسیر آزمایش و ...</span>
              </div>
              <ChevronIcon dir="left" />
            </Button>
          )}

          <SearchGlobalContextsProvider>
            <Fragment name="HomePageShortcuts" />
          </SearchGlobalContextsProvider>
        </div>
      </main>
    </>
  );
};

const ApphomePatientSearch = () => (
  <HomeSearchProvider>
    <ApphomePatientContent />
  </HomeSearchProvider>
);

export default ApphomePatientSearch;
