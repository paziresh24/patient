import { ReactElement, useEffect, useMemo, useState } from 'react';
import { useInView } from 'react-intersection-observer';

import { useGetBooks } from '@/common/apis/services/booking/getBooks';
import Loading from '@/components/atom/loading';
import Skeleton from '@/components/atom/skeleton';
import { Tab, Tabs } from '@/components/atom/tabs';

import Text from '@/common/components/atom/text';
import AppBar from '@/common/components/layouts/appBar';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import useCustomize from '@/common/hooks/useCustomize';
import { splunkInstance } from '@/common/services/splunk';
import isAfterPastDaysFromTimestamp from '@/common/utils/isAfterPastDaysFromTimestamp ';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import Turn from '@/modules/myTurn/components/turn';
import { useReviewedTurns } from '@/modules/myTurn/hooks/useReviewedTurns';
import { useTurnsExpertise } from '@/modules/myTurn/hooks/useTurnsExpertise';
import { useBookStore } from '@/modules/myTurn/store';
import { BookStatus } from '@/modules/myTurn/types/bookStatus';
import { CenterType } from '@/modules/myTurn/types/centerType';
import { PaymentStatus } from '@/modules/myTurn/types/paymentStatus';
import { buildRaviSurveyUrl } from '@/modules/myTurn/utils/buildRaviSurveyUrl';
import { PatientProfileLayout } from '@/modules/patient/layout/patientProfile';
import { useDabbehOnDevice } from '@/modules/dabbeh/rollout';
import dynamic from 'next/dynamic';
import { useFeatureValue } from '@growthbook/growthbook-react';
import axios from 'axios';
import moment from 'jalali-moment';
import { GetServerSidePropsContext } from 'next';
import useTranslation from 'next-translate/useTranslation';
import { useRouter } from 'next/router';

// «دبّه» queue seats (rollout user only; render nothing for everyone else) — see modules/dabbeh/rollout
const DabbehTurnCards = dynamic(() => import('@/modules/dabbeh/components/myTurnsCard/dabbehTurnCard'), { ssr: false });
const DabbehTestTools = dynamic(() => import('@/modules/dabbeh/components/testTools/testTools'), { ssr: false });

type BookType = 'book' | 'book_request';

export const Appointments = () => {
  const { query, ...router } = useRouter();
  const { t } = useTranslation('patient/appointments');
  const [page, setPage] = useState<number>(1);
  const { books, addBooks, setBooks } = useBookStore();
  const turnExpertise = useTurnsExpertise(books);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [type, setType] = useState<BookType>(query.type === 'book_request' ? 'book_request' : 'book');
  const { handleOpenLoginModal } = useLoginModalContext();
  const university = useCustomize(state => state.customize?.partnerKey);
  const user = useUserInfoStore(state => state.info);
  const reviewedTurnsQuery = useReviewedTurns(user.id);
  const reviewedBookIds = useMemo(() => new Set(reviewedTurnsQuery.data?.bookIds ?? []), [reviewedTurnsQuery.data]);
  const reviewedDoctorSlugs = useMemo(() => new Set(reviewedTurnsQuery.data?.doctorSlugs ?? []), [reviewedTurnsQuery.data]);
  const sendEventForLocalTypeBookCenterList = useFeatureValue('appointments.remove-sync|center-list', { centers: [''] });
  const isFromDashboard = router.asPath?.startsWith('/dashboard/appointments') ?? false;
  const dabbehOnDevice = useDabbehOnDevice();
  const [dabbehSeats, setDabbehSeats] = useState(0);

  const getBooks = useGetBooks(
    {
      page,
      return_type: type,
      university: university,
    },
    { enabled: false },
  );

  const [ref, inView] = useInView({
    threshold: 0,
  });

  useEffect(() => {
    return () => {
      getBooks.remove();
      handleChangeType(query.type === 'book_request' ? 'book_request' : 'book');
    };
  }, []);

  useEffect(() => {
    // Prefetch the receipt page
    router.prefetch('/receipt/[centerId]/[bookId]');

    return () =>
      handleOpenLoginModal({
        state: false,
      });
  }, []);

  useEffect(() => {
    if (inView) setPage(prevState => prevState + 1);
  }, [inView]);

  useEffect(() => {
    refetchBook();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, type, university]);

  useEffect(() => {
    if (getBooks.isSuccess) {
      setIsLoading(false);
      if (getBooks.data?.data?.length > 0) {
        addBooks(getBooks.data.data);
        getBooks.data?.data.forEach((item: any) => {
          if (
            item?.book_type_id !== 7 &&
            item?.book_type_id !== 8 &&
            sendEventForLocalTypeBookCenterList?.centers?.includes?.(item?.center_id)
          ) {
            splunkInstance('doctor-profile').sendEvent({
              group: 'appointments',
              type: 'see-local-book',
              event: {
                data: {
                  user_id: user.id,
                  book_type_id: item.book_type_id,
                  book_center_id: item.center_id,
                  book_center_name: item.center.name,
                  book_time_string: item.book_time_string,
                  book_from: item.from,
                  book_status: item.book_status,
                },
              },
            });
          }
        });
      }
    }
    if (getBooks.isError && axios.isAxiosError(getBooks.error) && getBooks.error?.response?.status === 401)
      handleOpenLoginModal({
        state: true,
        description: 'لطفا برای مشاهده نوبت ها، وارد شوید.',
        postLogin: () => refetchBook(),
        closable: false,
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getBooks.status]);

  const refetchBook = () => {
    getBooks.remove();
    getBooks.refetch();
  };

  const handleChangeType = (type: BookType) => {
    setPage(1);
    setBooks([]);
    setIsLoading(true);
    setType(type);
  };

  return (
    <>
      <Seo title={t('title')} description={t('description')} />

      <AppBar title={t('title')} className="hidden pwa:!flex" backButton={query.referrer === 'profile'} />

      <div className="sticky top-0 z-10 flex flex-col px-5 pb-0 bg-white rounded-md">
        <Text fontWeight="black" fontSize="xl" className="mt-5 mb-5 pwa:hidden">
          {t('title')}
        </Text>

        <div className="sticky top-0 z-10 justify-center w-full bg-white border-b border-solid lg:flex md:shadow-none border-slate-200">
          <Tabs value={type} onChange={value => handleChangeType(value as BookType)} className="container mx-auto">
            <Tab value="book" label={t('tunrsTabName')} className="w-full lg:w-auto" />
            <Tab value="book_request" label={t('requestsTabName')} className="w-full lg:w-auto" />
          </Tabs>
        </div>
      </div>

      <div className="flex flex-col self-center w-full p-0 pt-3 space-y-2 md:p-5" data-testid="appointments-container">
        {isLoading && (
          <div className="flex justify-center py-10">
            <Loading />
          </div>
        )}
        {type === 'book' && dabbehOnDevice && <DabbehTurnCards onSeats={setDabbehSeats} books={books} />}
        {books.length > 0 &&
          books.map(turn => (
            <Turn
              key={turn.book_id}
              status={turn.book_status}
              isDelete={turn.delete === 1}
              paymentStatus={turn.payment_status}
              id={turn.book_id}
              centerType={
                turn.center?.center_type === 1 ? CenterType.clinic : turn.center?.id === '5532' ? CenterType.consult : CenterType.hospital
              }
              centerInfo={{
                centerId: turn.center?.id,
                centerType: turn.center?.center_type,
                hasPaging: turn.center?.settings?.booking_paging_from_clinic,
                activePaymentStatus: turn.center?.active_online_payment_status === '1',
                userCenterId: turn.center?.user_center_id,
                serviceId: turn.service_id,
              }}
              doctorInfo={{
                avatar: '',
                firstName: turn.doctor_info?.name,
                lastName: turn.doctor_info?.family,
                expertise: turnExpertise(turn.doctor_info),
                slug: turn.doctor_info?.slug,
                onlineVisitChannels: turn.doctor_info?.online_visit_channels,
                selectedOnlineVisitChannel: turn?.selected_online_visit_channel?.type ? turn?.selected_online_visit_channel : undefined,
              }}
              patientInfo={{
                nationalCode: turn.patient_info?.national_code,
                cell: turn.patient_info?.cell,
              }}
              turnDetails={{
                bookTime: turn.book_time_string,
                bookTimestamp: turn.from,
                waitingTime: turn.doctor_info?.waiting_time_info?.waiting_time_title,
                trackingCode: turn.ref_id,
                centerName: turn.center?.name,
                patientName: `${turn.patient_info?.name ?? ''} ${turn.patient_info?.family ?? ''}`,
                description: turn.comment ?? '',
                respiteDeleteTurn: turn.respite_to_refund_after_delete ?? '',
                notRefundable: turn.payment_status === 'paid' && turn.refundable === 0,
                bookParams: turn.params,
                bookTimestamp: turn.from,
                possibilityBeingVisited:
                  turn.current_time != null &&
                  !isAfterPastDaysFromTimestamp({ numberDay: 3, currentTime: turn.current_time, timestamp: turn.from }),
              }}
              location={{
                lat: turn.center?.map?.lat,
                lng: turn.center?.map?.lon,
                address: turn.center?.address,
              }}
              serverId={turn.server_id}
              feedbackUrl={
                user.id && reviewedTurnsQuery.isSuccess
                  ? buildRaviSurveyUrl({
                      userId: String(user.id),
                      bookId: turn.book_id,
                      doctorSlug: turn.doctor_info?.slug,
                      centerId: turn.center?.id ?? turn.center_id,
                      doctorId: turn.doctor_info?.id,
                      serverId: turn.server_id,
                    })
                  : null
              }
              hasReviewed={reviewedBookIds.has(String(turn.book_id))}
              hasReviewedDoctor={reviewedDoctorSlugs.has(String(turn.doctor_info?.slug ?? ''))}
              // Server now (unix seconds) sent with each book by /V1/patient/visits; no separate time API.
              currentTime={turn.current_time ?? undefined}
              prescription={{
                ...turn.prescription,
              }}
              isFromDashboard={isFromDashboard}
            />
          ))}
        {!isLoading && getBooks.data?.status !== 204 && (
          <div ref={ref} className="flex justify-center w-full py-8">
            <Loading />
          </div>
        )}
        {!isLoading && books.length === 0 && !(type === 'book' && dabbehSeats > 0) && (
          <Text className="text-slate-400" align="center">
            نوبتی وجود ندارد.
          </Text>
        )}
      </div>
      {dabbehOnDevice && <DabbehTestTools />}
    </>
  );
};

Appointments.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter {...page.props.config}>
      <PatientProfileLayout>{page}</PatientProfileLayout>
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext) => {
    return {
      props: {
        query: context.query,
      },
    };
  }),
);

export default Appointments;

