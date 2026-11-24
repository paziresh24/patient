import { validateDoctorSlug } from '@/common/apis/services/doctor/validateDoctorSlug';
import { getBooksTelemetry, useBookDetailsQuery } from '@/common/apis/services/booking/getBookDetails';
import Badge from '@/common/components/atom/badge/badge';
import Divider from '@/common/components/atom/divider/divider';
import Skeleton from '@/common/components/atom/skeleton/skeleton';
import Text from '@/common/components/atom/text/text';
import Alert from '@/common/components/atom/alert/alert';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import { CENTERS } from '@/common/types/centers';
import classNames from '@/common/utils/classNames';
import getDisplayDoctorExpertise from '@/common/utils/getDisplayDoctorExpertise';
import FactorWrapper from '@/modules/booking/views/factor/wrapper';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import DoctorInfo from '@/modules/myTurn/components/doctorInfo';
import { useFeatureValue } from '@growthbook/growthbook-react';
import { digitsFaToEn } from '@persian-tools/persian-tools';
import moment from 'jalali-moment';
import { useRouter } from 'next/router';
import { GetServerSidePropsContext } from 'next/types';
import { useQuery } from '@tanstack/react-query';
import { ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { loadVisitFeeV2State, visitFeeV2CenterName, VisitFeeV2State } from '@/modules/visitFeeV2/visitFeeV2';
import { growthbook } from '@/common/growthbook/client';
import { PIC_USER_IMAGE_FALLBACK_URL, picUserImageUrl } from '@/common/utils/picUserImageUrl';
import { applyOnlineVisitPatientDisplayBufferMs } from '@/modules/booking/utils/onlineVisitPatientDisplayTime';
import { splunkInstance } from '@/common/services/splunk';
import FactorTopCard, { friendlyDay } from '@/modules/visitFeeV2/factorTopCard';
import { useDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';

const Factor = () => {
  const {
    query: { bookId, centerId },
  } = useRouter();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userPending = useUserInfoStore(state => state.pending);
  const userInfo = useUserInfoStore(state => state.info);
  const { handleOpenLoginModal } = useLoginModalContext();
  // Shared, deduped fetch of the book row — useInvoice reads the price from the same cache
  // entry, so POST /api/getBooks fires once (was: page effect + invoice effect, twice).
  const bookDetailsQuery = useBookDetailsQuery({ bookId: bookId as string | undefined, enabled: isLogin && !userPending });
  const messengers = useFeatureValue<any>('onlinevisitchanneltype', {});

  useEffect(() => {
    if (!isLogin && !userPending) {
      handleOpenLoginModal({ state: true });
    }
  }, [isLogin, userPending]);

  useEffect(() => {
    if (bookDetailsQuery.isSuccess && bookDetailsQuery.data?.data?.result?.[0]) {
      growthbook.setAttributes({
        ...growthbook.getAttributes(),
        center_id: centerId,
        book_id: bookId,
        service_id: bookDetailsQuery.data?.data?.result?.[0]?.services?.[0]?.service_id,
        user_center_id: bookDetailsQuery.data?.data?.result?.[0]?.user_center_id,
      });
    }
  }, [bookDetailsQuery.isSuccess, bookDetailsQuery.data?.data?.result?.[0]]);

  const bookDetailsData = useMemo(() => bookDetailsQuery.isSuccess && bookDetailsQuery.data?.data?.result?.[0], [bookDetailsQuery.status]);
  const isBookDeleted = !!bookDetailsData && Number((bookDetailsData as { book_delete?: number | string })?.book_delete) === 1;
  // getBooks settled with an empty result — the factor does not exist (bad/expired link).
  // نوبتِ پیش‌پرداختِ پزشکِ آزمایشی (visitFeeV2): نوبت‌دهی آن را تا پرداخت فقط «نگه داشته»، پس سرویسِ جزئیاتِ نوبت
  // چیزی برنمی‌گرداند — پزشک، مرکز و زمان از همان نگه‌داشت خوانده می‌شود
  const [visitFeeV2, setVisitFeeV2] = useState<VisitFeeV2State | null>(null);
  useEffect(() => setVisitFeeV2(bookId ? loadVisitFeeV2State(String(bookId)) : null), [bookId]);
  const v2Info = !bookDetailsData && visitFeeV2 ? visitFeeV2 : null;
  const v2Time = v2Info ? moment(v2Info.slot_from).utcOffset(210).locale('fa') : null;
  // نوبتِ مسیرِ تازه (rollout): وقتی ردیفِ جزئیاتِ نوبت هم آمده، زمان از همان ردیف (مثلِ فاکتورِ قدیم)
  const bookTime = bookDetailsData?.book_time_string
    ? moment.from(digitsFaToEn(bookDetailsData.book_time_string), 'fa', 'JYYYY/JMM/JDD HH:mm')?.locale('fa')
    : null;
  const factorTime = bookTime ?? v2Time;
  const isFactorNotFound = !!bookDetailsQuery.isSuccess && !bookDetailsData && !visitFeeV2;
  // The not-found state unmounts the factor UI, so the terminal-state collector must live
  // here (the wrapper's own collector only covers states that keep it mounted).
  const sentNotFoundRef = useRef<string>();
  useEffect(() => {
    if (!isFactorNotFound || !bookId || !isLogin) return;
    const key = `factor_not_found:${bookId}`;
    if (sentNotFoundRef.current === key) return;
    sentNotFoundRef.current = key;
    try {
      splunkInstance('booking').sendEvent({
        group: 'FactorIssue',
        type: 'factor_not_found',
        event: {
          center_id: centerId,
          book_id: bookId,
          user_id: userInfo?.id,
          get_books_status: bookDetailsQuery.status,
          get_books_http_status: getBooksTelemetry.httpStatus,
          get_books_error: getBooksTelemetry.error,
          get_books_duration_ms: getBooksTelemetry.durationMs,
          get_books_attempts: getBooksTelemetry.attempts,
          get_books_has_row: false,
        },
      });
    } catch {
      // Diagnostics must not break the not-found page.
    }
  }, [isFactorNotFound, bookId, isLogin, centerId, bookDetailsQuery.status]);
  // دادهٔ نگه‌داشت از localStorage می‌آید: فقط رشته (شیء/عدد صفحه را نیندازد)
  const v2DoctorName = typeof visitFeeV2?.doctor?.name === 'string' ? visitFeeV2.doctor.name.trim() : '';
  const doctorName = !bookDetailsData && v2DoctorName ? v2DoctorName : `${bookDetailsData?.doctor_name} ${bookDetailsData?.doctor_family}`;

  const doctorUserIdFromBook = useMemo(() => {
    if (!bookDetailsData || typeof bookDetailsData !== 'object') return undefined;
    const raw = (bookDetailsData as { doctor_user_id?: string | number }).doctor_user_id;
    if (raw === undefined || raw === null || raw === '') return undefined;
    return String(raw);
  }, [bookDetailsData]);

  const doctorSlugFromBook = useMemo(() => {
    if (!bookDetailsData || typeof bookDetailsData !== 'object') return undefined;
    const row = bookDetailsData as { doctor_slug?: string; doctor?: { slug?: string }; slug?: string };
    const s = row.doctor_slug || row.doctor?.slug || row.slug;
    return s && String(s).trim() ? String(s) : undefined;
  }, [bookDetailsData]);
  // نوبتِ نگه‌داشتهٔ visitFeeV2 ردیفِ جزئیات ندارد: عکس از همان مسیرِ اسلاگ ⇒ user_id، با اسلاگِ خودِ نگه‌داشت
  const v2Slug = typeof v2Info?.doctor?.slug === 'string' ? v2Info.doctor.slug.trim() || undefined : undefined;
  const doctorSlugForImage = doctorSlugFromBook ?? v2Slug;

  const { data: doctorSlugForImageResponse, isFetching: isDoctorSlugForImageFetching } = useQuery(
    ['factorDoctorSlugForImage', doctorSlugForImage],
    () => validateDoctorSlug(doctorSlugForImage!),
    {
      enabled: !!doctorSlugForImage && !doctorUserIdFromBook,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: 5 * 60 * 1000,
      retry: 2,
    },
  );

  const factorDoctorAvatar = useMemo(() => {
    if (!v2Info && (!bookDetailsData || typeof bookDetailsData !== 'object')) return undefined;
    if (doctorUserIdFromBook) return picUserImageUrl(doctorUserIdFromBook);
    if (!doctorSlugForImage) return PIC_USER_IMAGE_FALLBACK_URL;
    const res = doctorSlugForImageResponse;
    if (!res || 'error' in res || 'redirect' in res) return PIC_USER_IMAGE_FALLBACK_URL;
    if (res.user_id == null) return PIC_USER_IMAGE_FALLBACK_URL;
    return picUserImageUrl(res.user_id);
  }, [bookDetailsData, v2Info, doctorUserIdFromBook, doctorSlugForImage, doctorSlugForImageResponse]);

  // The booking row often has no service title: read it from the same list the booking steps showed.
  const factorServiceId = bookDetailsData?.services?.[0]?.id ?? bookDetailsData?.services?.[0]?.service_id;
  const factorSlug = doctorSlugFromBook ?? (typeof visitFeeV2?.doctor?.slug === 'string' ? visitFeeV2.doctor.slug : undefined);
  const needCenterServices =
    centerId !== CENTERS.CONSULT && !!factorSlug && !(typeof bookDetailsData?.services?.[0]?.title === 'string' && bookDetailsData.services[0].title.trim());
  const factorCenterServices = useDoctorCenterServices(factorSlug ?? '', needCenterServices ? (centerId as string) : undefined);
  const centerServiceTitle = useMemo(() => {
    const list = factorCenterServices.data ?? [];
    const hit = (factorServiceId && list.find(item => item.service?.id === factorServiceId)) || (list.length === 1 ? list[0] : undefined);
    const title = hit?.service?.title;
    return typeof title === 'string' ? title.trim() || undefined : undefined;
  }, [factorCenterServices.data, factorServiceId]);

  const isOnlineVisitTurn = !!bookDetailsData?.book_params?.online_channel;
  const convertTime = (time: string) => {
    const parsed = moment.from(digitsFaToEn(time), 'fa', 'JYYYY/JMM/JDD HH:mm');
    if (!parsed?.isValid()) return time;
    const displayMs = applyOnlineVisitPatientDisplayBufferMs(parsed.valueOf());
    return moment(displayMs).locale('fa').calendar(undefined, {
      nextWeek: 'YYYY/MM/DD(dddd) حدود ساعت HH:mm',
      sameElse: 'YYYY/MM/DD حدود ساعت HH:mm',
      sameDay: 'امروز حدود ساعت HH:mm',
      nextDay: 'فردا حدود ساعت HH:mm',
    });
  };

  if (isFactorNotFound) {
    return (
      <>
        <Seo title="فاکتور نوبت" noIndex />
        <div className="max-w-screen-lg mx-auto md:py-10 mb-[5rem] px-4">
          <Alert severity="warning" className="p-4 flex flex-col gap-1">
            <Text fontWeight="bold">فاکتور پیدا نشد.</Text>
            <Text fontSize="sm">
              این فاکتور در دسترس نیست؛ اگر لینک را از پیامک یا نوبت‌های من باز کرده‌اید، فاکتور ممکن است حذف یا منقضی شده باشد.
            </Text>
          </Alert>
        </div>
      </>
    );
  }

  return (
    <>
      <Seo title="فاکتور نوبت" noIndex />

      <div className="flex flex-col-reverse items-start w-full max-w-screen-lg mx-auto md:flex-row space-s-0 md:space-s-5 md:py-10 mb-[5rem]">
        <div className="w-full md:basis-4/6">
          <FactorWrapper
            isBookDeleted={isBookDeleted}
            bookId={bookId as string}
            centerId={centerId as string}
            respiteToRefundAfterDelete={bookDetailsData?.settings?.delay_to_delete_book_refund ?? '5'}
            doctorName={doctorName}
            previewSlug={doctorSlugFromBook}
            groupExpertise={
              bookDetailsData?.doctor?.display_expertise ??
              bookDetailsData?.expertises?.[0]?.expertise?.name ??
              bookDetailsData?.expertises?.[0]?.alias_title
            }
          />
        </div>
        {centerId !== CENTERS.CONSULT ? (
          <div className="w-full mb-2 md:mb-0 md:basis-2/6">
            <FactorTopCard
              isLoading={!bookDetailsData && !visitFeeV2}
              avatar={factorDoctorAvatar}
              fullName={doctorName}
              expertise={
                bookDetailsData
                  ? getDisplayDoctorExpertise({
                      aliasTitle: bookDetailsData?.expertises?.[0]?.alias_title,
                      degree: bookDetailsData?.expertises?.[0]?.degree?.name,
                      expertise: bookDetailsData?.expertises?.[0]?.expertise?.name,
                    }) || undefined
                  : undefined
              }
              slug={doctorSlugFromBook ?? (typeof visitFeeV2?.doctor?.slug === 'string' ? visitFeeV2.doctor.slug : undefined)}
              serviceTitle={
                (typeof bookDetailsData?.services?.[0]?.title === 'string' && bookDetailsData.services[0].title.trim()) ||
                (typeof visitFeeV2?.service?.title === 'string' ? visitFeeV2.service.title.trim() : undefined) ||
                centerServiceTitle
              }
              date={friendlyDay(factorTime, moment().utcOffset(210).locale('fa'))}
              time={factorTime?.format('HH:mm')}
              centerName={bookDetailsData ? bookDetailsData.center_name : visitFeeV2 ? visitFeeV2CenterName(visitFeeV2) : undefined}
              isOffice={
                bookDetailsData
                  ? Number(bookDetailsData?.center?.type_id ?? bookDetailsData?.center_type) === 1
                  : Number(visitFeeV2?.center?.type) === 1
              }
              address={
                ((bookDetailsData ? bookDetailsData?.center?.address ?? bookDetailsData?.center_address : visitFeeV2?.center?.address) ?? '')
                  .toString()
                  .trim() || undefined
              }
            />
          </div>
        ) : (
          <div className="w-full p-3 mb-2 space-y-1 bg-white md:rounded-lg shadow-card md:mb-0 md:basis-2/6 ">
            <DoctorInfo
              className="p-4 rounded-lg bg-slate-100"
              avatar={factorDoctorAvatar}
              fullName={doctorName}
              expertise={
                v2Info
                  ? undefined
                  : getDisplayDoctorExpertise({
                      aliasTitle: bookDetailsData?.expertises?.[0]?.alias_title,
                      degree: bookDetailsData?.expertises?.[0]?.degree?.name,
                      expertise: bookDetailsData?.expertises?.[0]?.expertise?.name,
                    })
              }
              isLoading={
                (!bookDetailsData && !v2Info) ||
                (!doctorUserIdFromBook && !!doctorSlugForImage && isDoctorSlugForImageFetching && doctorSlugForImageResponse === undefined)
              }
            />
            {centerId === CENTERS.CONSULT && !bookDetailsData && <Skeleton w="100%" h="5em" className="!mt-2" rounded="md" />}
            {isOnlineVisitTurn && (
              <Badge
                text="ویزیت آنلاین"
                fontWeight="medium"
                fontSize="xs"
                parentClassName="bg-slate-200/50 !rounded-md text-secondary p-2 whitespace-nowrap absolute top-4 left-4"
              />
            )}
            {!!bookDetailsData && centerId === CENTERS.CONSULT && isOnlineVisitTurn && (
              <div className="flex flex-col p-2 space-y-1  border-r-2 border-slate-200">
                <Text fontSize="sm" as="p">
                  سلام. من {bookDetailsData?.doctor_name + ' ' + bookDetailsData?.doctor_family} هستم.
                </Text>
                <Text as="p" fontSize="sm" align="justify" className="leading-6">
                  پس از نهایی شدن نوبت،{' '}
                  <Text className="text-primary" fontWeight="semiBold">
                    {convertTime(bookDetailsData?.book_time_string)}، از طریق{' '}
                    {messengers[bookDetailsData?.book_params?.online_channel]?.text}
                  </Text>{' '}
                  شما را ویزیت خواهم کرد.
                </Text>
              </div>
            )}
            {centerId !== CENTERS.CONSULT && (
              <div>
                <div className="flex flex-col px-2 py-1 space-y-1 border-r-2 border-slate-200">
                  <Text fontSize="xs" className="opacity-70">
                    مرکز
                  </Text>
                  {!bookDetailsData && !v2Info && <Skeleton w="9rem" h="0.8rem" className="!mt-2" rounded="full" />}
                  {v2Info && (
                    <Text fontSize="sm" fontWeight="medium">
                      {visitFeeV2CenterName(v2Info)}
                    </Text>
                  )}
                  {bookDetailsData && (
                    <Text fontSize="sm" fontWeight="medium">
                      {bookDetailsData?.center_name}
                    </Text>
                  )}
                </div>
                <div className="flex flex-col px-2 py-1 space-y-1 border-r-2 border-slate-200">
                  <Text fontSize="xs" className="opacity-70">
                    {centerId === CENTERS.CONSULT ? 'زمان گفت‌وگو با شما' : 'زمان نوبت'}
                  </Text>
                  {!bookDetailsData && !v2Info && <Skeleton w="9rem" h="0.8rem" className="!my-2" rounded="full" />}
                  {v2Time && (
                    <Text fontSize="sm" fontWeight="medium">
                      {`${v2Time.format('DD MMMM')} ساعت ${v2Time.format('HH:mm')}`}
                    </Text>
                  )}
                  {bookDetailsData && (
                    <Text fontSize="sm" fontWeight="medium">
                      {`${moment
                        .from(digitsFaToEn(bookDetailsData?.book_time_string), 'fa', 'JYYYY/JMM/JDD HH:mm')
                        ?.locale('fa')
                        ?.format('DD MMMM')} ساعت ${moment
                        .from(digitsFaToEn(bookDetailsData?.book_time_string), 'fa', 'JYYYY/JMM/JDD HH:mm')
                        ?.locale('fa')
                        ?.format('HH:mm')}`}
                    </Text>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};

Factor.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} showBottomNavigation={false} {...page.props.config} showFooter={false}>
      {page}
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

export default Factor;
