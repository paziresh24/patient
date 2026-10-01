import Button from '@/common/components/atom/button';
import ChevronIcon from '@/common/components/icons/chevron';
import CalenderIcon from '@/common/components/icons/calender';
import DoctorIcon from '@/common/components/icons/doctor';
import LocationIcon from '@/common/components/icons/location';
import { Fragment } from '@/common/fragment';
import { Fragment2 } from '@/common/fragment/fragment2';
import { useGetBooks } from '@/common/apis/services/booking/getBooks';
import useCustomize from '@/common/hooks/useCustomize';
import useResponsive from '@/common/hooks/useResponsive';
import classNames from '@/common/utils/classNames';
import OnlineVisitPromote from '@/modules/home/components/onlineVisitPromote';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { BookStatus } from '@/modules/myTurn/types/bookStatus';
import { useRecentSearch } from '@/modules/search/hooks/useRecentSearch';
import { useSearchStore } from '@/modules/search/store/search';
import RecentSearch from '@/modules/search/view/recentSearch';
import Suggestion from '@/modules/search/view/suggestion';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useRouter } from 'next/router';
import { useMemo, useState } from 'react';
import SearchGlobalContextsProvider from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import PlasmicOnlineVisit from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicOnlineVisit';
import Logo from '@/common/components/atom/logo';
import useAppSearchLayout from '@/modules/search/hooks/useAppSearchLayout';

function pickUpcomingAppointment(books: any[] | undefined) {
  if (!Array.isArray(books) || !books.length) return null;
  const now = Math.floor(Date.now() / 1000);
  return (
    books
      .filter(
        (book) => book?.delete !== 1 && book?.book_status === BookStatus.notVisited && Number(book.from) > now,
      )
      .sort((a, b) => Number(a.from) - Number(b.from))[0] ?? null
  );
}

const ApphomePatientContent = () => {
  const router = useRouter();
  const { recent } = useRecentSearch();
  const [defaultInputValue, setDefaultInputValue] = useState('');
  const { setIsOpenSuggestion } = useSearchStore();
  const customize = useCustomize(state => state.customize);
  const showPlasmicSuggestion = useFeatureIsOn('search_plasmic_suggestion');
  const showPlasmicRecentSearch = useFeatureIsOn('search_plasmic_recent_search');
  const showPlasmicOnlineVisit = useFeatureIsOn('search_plasmic_online_visit');
  const showHealthAssistantsButton = useFeatureIsOn('home-page::health-assistants-button');
  const showUpcomingAppointment = useFeatureIsOn('apphome::upcoming-appointment');
  const isLogin = useUserInfoStore(state => state.isLogin);
  const { isMobile } = useResponsive();
  const appSearchLayout = useAppSearchLayout();
  const booksQuery = useGetBooks(
    { return_type: 'book', page: 1 },
    { enabled: Boolean(showUpcomingAppointment && isLogin) },
  );
  const upcoming = useMemo(
    () => (showUpcomingAppointment ? pickUpcomingAppointment(booksQuery.data?.data) : null),
    [showUpcomingAppointment, booksQuery.data],
  );
  const doctorName = [upcoming?.doctor?.name, upcoming?.doctor?.family, upcoming?.doctor?.display_name]
    .filter(Boolean)
    .join(' ')
    .trim();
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
              onClick={(event) => event.stopPropagation()}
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
      <main className="mx-auto flex w-full flex-grow flex-col items-center justify-center space-y-6 bg-white p-4 md:w-96">
        <Logo as="h1" className="text-2xl md:text-3xl" width={55} home />

        <div className="flex w-full flex-col items-center gap-3">
          <Suggestion
            showPlasmicSuggestion={showPlasmicSuggestion}
            defaultInputValue={defaultInputValue}
            setDefaultInputValue={setDefaultInputValue}
            className={classNames('!p-0', {
              '[&>div]:border-2 [&>div]:rounded-lg [&>div>div>div]:rounded-lg  [&>div>div>div>div>div>div]:rounded-none [&>div>div>div]:border-0  [&>div]:border-primary':
                isMobile && !appSearchLayout,
            })}
          />
          {showPlasmicRecentSearch && (
            <div className="w-full lg:w-[50rem]">
              <Fragment
                name="RecentSearch"
                props={{
                  onClick: (value: { name?: string } | string) => {
                    setDefaultInputValue(
                      typeof value === 'object' && value?.name ? value.name : String(value ?? ''),
                    );
                    setIsOpenSuggestion(true);
                  },
                }}
              />
            </div>
          )}

          {recent.length > 0 && !showPlasmicRecentSearch && (
            <div className="w-full lg:w-[50rem]">
              <RecentSearch />
            </div>
          )}

          {upcomingCard}

          {showHealthAssistantsButton && (
            <div className="flex w-full flex-col gap-3 lg:w-[50rem]">
              <div className="flex w-full items-center gap-5">
                <div className="h-px w-full bg-[#386BFC]/15" />
              </div>
              <Button
                variant="secondary"
                className="h-16 justify-between border-[#BECEFD] bg-[#F1F4FF] font-semibold shadow-sm shadow-[#3262EB]/10"
                onClick={() => router.push('/s/?result_type=ابزارک%E2%80%8Cهای+سلامتی&text=ابزارک&ref=HomePageIcon')}
              >
                <div className="flex items-center gap-1">
                  <div className="flex flex-col items-start">
                    <span>دستیارهای سلامتی</span>
                    <span className="text-xs font-normal">تشخیص کمبود آهن، تفسیر آزمایش و ...</span>
                  </div>
                </div>
                <ChevronIcon dir="left" />
              </Button>
            </div>
          )}
        </div>

        {customize.showConsultServices &&
          (showPlasmicOnlineVisit ? (
            <div>
              <Fragment2 Component={PlasmicOnlineVisit} name="OnlineVisit" />
            </div>
          ) : (
            <OnlineVisitPromote />
          ))}
        <SearchGlobalContextsProvider>
          <Fragment name="HomePageShortcuts" />
        </SearchGlobalContextsProvider>
      </main>
    </>
  );
};

export default ApphomePatientContent;
