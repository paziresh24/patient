import Button from '@/common/components/atom/button';
import ChevronIcon from '@/common/components/icons/chevron';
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

  return (
    <>
      <Fragment name="LocationSelectionScript" />
      <main className="mx-auto flex w-full flex-grow flex-col items-center justify-center space-y-6 bg-white p-4 md:w-96">
        <Logo as="h1" className="text-2xl md:text-3xl" width={55} home />

        {showUpcomingAppointment && upcoming && (
          <button
            type="button"
            className="w-full rounded-xl border border-[#BECEFD] bg-[#F1F4FF] p-4 text-right shadow-sm shadow-[#3262EB]/10"
            onClick={() => router.push(`/receipt/${upcoming.center_id || upcoming.center?.id}/${upcoming.book_id}`)}
          >
            <div className="text-xs font-medium text-[#3262EB]">نوبت پیشِ رو</div>
            {doctorName ? <div className="mt-1 font-semibold text-slate-800">{doctorName}</div> : null}
            <div className="mt-1 text-sm text-slate-700">{upcoming.book_time_string || 'زمان نوبت در رسید'}</div>
            {address ? <div className="mt-1 text-xs text-slate-600">{address}</div> : null}
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#3262EB]">جزئیات نوبت</span>
              {mapsHref ? (
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-[#3262EB]"
                  onClick={(event) => event.stopPropagation()}
                >
                  مسیریابی
                </a>
              ) : null}
            </div>
          </button>
        )}

        <div className="flex w-full flex-col items-center gap-3">
          <Suggestion
            showPlasmicSuggestion={showPlasmicSuggestion}
            defaultInputValue={defaultInputValue}
            setDefaultInputValue={setDefaultInputValue}
            className={classNames('!p-0', {
              '[&>div]:border-2 [&>div]:rounded-lg [&>div>div>div]:rounded-lg  [&>div>div>div>div>div>div]:rounded-none [&>div>div>div]:border-0  [&>div]:border-primary':
                isMobile,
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
