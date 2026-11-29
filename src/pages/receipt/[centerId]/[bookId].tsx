import { useGetReceiptDetails } from '@/common/apis/services/booking/getReceiptDetails';
import { supportNewRequestPath } from '@/modules/hami/supportLink';
import Alert from '@/common/components/atom/alert';
import Button from '@/common/components/atom/button';
import Chips from '@/common/components/atom/chips';
import Divider from '@/common/components/atom/divider';
import Modal from '@/common/components/atom/modal/modal';
import Skeleton from '@/common/components/atom/skeleton/skeleton';
import Text from '@/common/components/atom/text';
import TextField from '@/common/components/atom/textField';
import Timer from '@/common/components/atom/timer';
import ErrorIcon from '@/common/components/icons/error';
import SuccessIcon from '@/common/components/icons/success';
import TrashIcon from '@/common/components/icons/trash';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import { withCSR } from '@/common/hoc/withCsr';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import useCustomize from '@/common/hooks/useCustomize';
import useModal from '@/common/hooks/useModal';
import usePdfGenerator from '@/common/hooks/usePdfGenerator';
import usePwa, { APP_DOWNLOAD_SOURCE_KEY } from '@/common/hooks/usePwa';
import { useNotificationPermission } from '@/common/hooks/useNotificationPermission';
import { NotificationPermissionModal } from '@/common/components/atom/notificationPermissionModal';
import { Fragment } from '@/common/fragment';
import { splunkInstance } from '@/common/services/splunk';
import { CENTERS } from '@/common/types/centers';
import classNames from '@/common/utils/classNames';
import isAfterPastDaysFromTimestamp from '@/common/utils/isAfterPastDaysFromTimestamp ';
import { isPWA } from '@/common/utils/isPwa';
import { shouldOpenRateAppModal } from '@/modules/receipt/utils/rateAppModal';
import { sendBookEvent } from '@/modules/booking/events/book';
import { clearPendingPayment, markBookPaid } from '@/modules/booking/utils/pendingPayment';
import { setRumBook } from '@/common/services/rum/elastic/ids';
import { useBookAction } from '@/modules/booking/hooks/receiptTurn/useBookAction';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { hasDoctorIdentity } from '@/common/utils/doctorIdentity';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import DoctorInfo from '@/modules/myTurn/components/doctorInfo';
import { OnlineVisitCancelModal } from '@/modules/myTurn/components/onlineVisitCancelModal';
import { RefundDestinationChoice } from '@/modules/myTurn/components/refundDestinationChoice';
import { REFUND_DESTINATION_CHOICE_FLAG, useRefundDestinationChoice } from '@/modules/myTurn/hooks/useRefundDestinationChoice';
import { RefundReceiptCard, RefundTicketBlock } from '@/modules/myTurn/components/refundReceiptCard/refundReceiptCard';
import { useRefundReceipt } from '@/modules/myTurn/hooks/useRefundReceipt';
import { WrongDoctorCancelSuccessModal } from '@/modules/myTurn/components/wrongDoctorCancelSuccessModal';
import deleteTurnQuestion from '@/modules/myTurn/constants/deleteTurnQuestion.json';
import {
  getExpiredOnlineVisitCancelReasons,
  ONLINE_VISIT_BOOK_IN_PERSON_CANCEL_REASON,
  ONLINE_VISIT_CANCEL_REASONS_BEFORE_VISIT,
  WRONG_DOCTOR_CANCEL_REASON,
} from '@/modules/myTurn/constants/deleteTurnReasons';
import { CenterType } from '@/modules/myTurn/types/centerType';
import BookInfo from '@/modules/receipt/views/bookInfo/bookInfo';
import ResultFeedback from '@/modules/booking/components/openingQueue/resultFeedback';
import { sendOpeningQueueEvent } from '@/modules/booking/events/openingQueue';
import { ReceiptCancelSheet, receiptBookingId, redesignCancelPolicy, useReceiptCancelInfo, useReceiptRedesign } from '@/modules/visitPricePreview/receiptRedesign';
import { bookCommerceV2, isBookingOwner, isNewPaymentBooking, isReceiptPreviewOn, isReceiptRolloutCenter, newPaymentRefundableNow, officeVisitBook, RECEIPT_REDESIGN_ALL_FLAG } from '@/modules/visitPricePreview/receiptLuthuliRollout';
import { fetchQuotePayableToman } from '@/modules/visitFeeV2/visitFeeV2';
import ReceiptError from '@/modules/receipt/components/ReceiptError';
import { OnlineVisitStatusTimeline } from '@/modules/receipt/components/onlineVisitStatusTimeline';
import { getOnlineVisitTimelineState, OnlineVisitTimelineState } from '@/modules/receipt/utils/onlineVisitTimeline';
import { useFeatureIsOn, useFeatureValue } from '@growthbook/growthbook-react';
import { getCookie } from 'cookies-next';
import moment from 'jalali-moment';
import shuffle from 'lodash/shuffle';
import md5 from 'md5';
import getConfig from 'next/config';
import { useRouter } from 'next/router';
import { GetServerSidePropsContext } from 'next/types';
import { useQuery } from '@tanstack/react-query';
import { ReactElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { growthbook } from '@/common/growthbook/client';
import axios from 'axios';
import WarningIcon from '@/common/components/icons/warning';
import Loading from '@/common/components/atom/loading/loading';
import { useGetCancellationPolicyStatus } from '@/common/apis/services/booking/cancellationPolicy';
import { isPaymentSettling, receiptKatibeInvoiceIds, useGetBookingInvoiceAny } from '@/modules/receipt/apis/bookingInvoice';
import { checkoutReceiptIds, checkoutReceiptMoney, useGetCheckoutReceipt } from '@/modules/receipt/apis/checkoutReceipt';
import { getReceiptShareUrl } from '@/common/apis/services/booking/getReceiptShareUrl';
import { apiGatewayClient, drProfileClient, hamdastClient } from '@/common/apis/client';
import { getAppointmentDoctor } from '@/common/apis/services/booking/getAppointmentDoctor';
import { AppFrame } from '@/modules/hamdast/appFrame';
import { HamdastAppModal } from '@/modules/hamdast/components/appModal';
import { prefetchOneApp } from '@/modules/hamdast/utils/prefetchOneApp';
import { PIC_USER_IMAGE_FALLBACK_URL, picUserImageUrl } from '@/common/utils/picUserImageUrl';
import ChatIcon from '@/common/components/icons/chat';
import { useQueryClient } from '@tanstack/react-query';
import { clearUxIssueContext, setUxIssueContext } from '@/common/services/rum/uxIssue';
const { publicRuntimeConfig } = getConfig();

const Receipt = () => {
  // Reaching the receipt means the gateway trip succeeded — a factor page reopened with Back must not say it failed.
  const queryClient = useQueryClient();
  const shouldUsePlasmicActionButtons = useFeatureIsOn('plasmic:receipt-action-buttons|enabled');
  const {
    query: { bookId, centerId, pincode, action, oq },
    ...router
  } = useRouter();
  // Reaching the receipt means the gateway trip succeeded — clear this tab's pending trip and tell every
  // other tab (some gateways open the receipt in a new one) that this book is paid.
  useEffect(() => {
    clearPendingPayment();
    if (typeof bookId === 'string') markBookPaid(bookId);
    // RUM: the receipt's events carry labels.book_id.
    if (typeof bookId === 'string') setRumBook(bookId);
  }, [bookId]);
  const { appDownloadSource, getRatingAppLink } = usePwa();

  // Lets the request layer report a slow or failed receipt load (see uxIssue.ts).
  useEffect(() => {
    setUxIssueContext({ step: 'RECEIPT', center_id: centerId as string, book_id: bookId as string });
    return clearUxIssueContext;
  }, [centerId, bookId]);
  const user = useUserInfoStore(state => state.info);
  const customize = useCustomize(state => state.customize);
  const [reasonDeleteTurn, setReasonDeleteTurn] = useState<string | null>(null);
  const [isBookInPersonLoading, setIsBookInPersonLoading] = useState(false);
  const {
    handleOpen: handleOpenRemoveModal,
    handleClose: handleCloseRemoveModal,
    modalProps: removeModalProps,
  } = useModal({
    onClose: () => setReasonDeleteTurn(null),
  });
  const { handleOpen: handleOpenRateAppModal, handleClose: handleCloseRateAppModal, modalProps: rateAppModal } = useModal();
  const {
    isSupported: notifSupported,
    hasPermission: notifHasPermission,
    showModal: notifShowModal,
    openModal: openNotifModal,
    closeModal: closeNotifModal,
  } = useNotificationPermission();
  const notifPrepromptShownRef = useRef(false);
  const { handleOpen: handleOpenWrongDoctorSuccess, modalProps: wrongDoctorSuccessModalProps } = useModal();
  const deleteTurnQuestionAffterVisit = useMemo(() => shuffle(deleteTurnQuestion.affter_visit), [deleteTurnQuestion]);
  const {
    handleOpen: handleOpenWaitingTimeModal,
    handleClose: handleCloseWaitingTimeModal,
    modalProps: waitingTimeModalProps,
  } = useModal();
  const { handleOpen: handleOpenWaitingTimeFollowUpModal, modalProps: waitingTimeFollowUpModalProps } = useModal();
  const [isWattingTimeFollowUpLoadingButton, setIsWattingTimeFollowUpLoadingButton] = useState(false);
  const [hasHolidays, setHasHolidays] = useState(false);
  const { handleOpen: handleOpenWidgetModal, handleClose: handleCloseWidgetModal, modalProps: widgetModalProps } = useModal();
  const {
    handleOpen: handleOpenClosePromptWidgetModal,
    handleClose: handleCloseClosePromptWidgetModal,
    modalProps: closePromptWidgetModalProps,
  } = useModal();

  const [widgetApp, setWidgetApp] = useState<string | null>(null);
  const [doctorUserId, setDoctorUserId] = useState<number | string | null>(null);
  const [resolvedDoctorSlug, setResolvedDoctorSlug] = useState<string | null>(null);
  const [doctorProfileResolved, setDoctorProfileResolved] = useState(false);
  // which booking slug the resolution above belongs to (it is not reset before the next receipt's first render)
  const [doctorProfileResolvedFor, setDoctorProfileResolvedFor] = useState<string | null>(null);
  const [doctorFullName, setDoctorFullName] = useState<{ name: string; family: string }>({ name: '', family: '' });
  const [isAccessChatLoading, setIsAccessChatLoading] = useState(true);
  const [isAccessChatReady, setIsAccessChatReady] = useState(false);
  const [isAccessChatFailed, setIsAccessChatFailed] = useState(false);
  const [reportOpenSignal, setReportOpenSignal] = useState(0);
  const [isHamdastReceiptLoading, setIsHamdastReceiptLoading] = useState(false);
  const hasFetchedWidgetRef = useRef(false);
  const isFetchingRef = useRef(false);
  const lastFetchedKeyRef = useRef<string>('');
  const accessChatRequestedBookIdRef = useRef<string | null>(null);
  const getReceiptDetails = useGetReceiptDetails({
    book_id: bookId as string,
    center_id: centerId as string,
    pincode: pincode as string,
    // Receipt data is stable for a booked visit; without these the default
    // react-query config refetches on every window focus/remount.
  }, { refetchOnWindowFocus: false, staleTime: 60_000 });



  // Error handling function
  const getErrorStatusCode = () => {
    if (getReceiptDetails.error && axios.isAxiosError(getReceiptDetails.error)) {
      return getReceiptDetails.error.response?.status;
    }
    return null;
  };

  const handleRetry = () => {
    getReceiptDetails.refetch();
  };
  const { pdfGenerator, isGenerating: isPdfGenerating } = usePdfGenerator({
    ref: 'receipt',
    fileName: 'Paziresh24-Receipt',
    orientation: 'portrait',
    pageSize: 'a4',
    scale: 2,
  });
  const { removeBookApi, centerMap } = useBookAction();
  const shouldShowRateAppModal = useFeatureIsOn('receipt:rate-app-modal');
  const rateAppModalInfo = useFeatureValue<any>('receipt:rate-app-info', {});
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userPednding = useUserInfoStore(state => state.pending);
  const { handleOpenLoginModal } = useLoginModalContext();
  const centerType = centerId === '5532' ? CenterType.consult : CenterType.clinic;
  const bookDetailsData = useMemo(
    () => getReceiptDetails.isSuccess && getReceiptDetails.data?.data?.data,
    [getReceiptDetails.status, getReceiptDetails?.data],
  );
  // The booking's own id. After the new payment the URL holds the reference code (/receipt/<center>/<reference_code>/),
  // which the receipt API accepts but the cancellation policy, cancel and share-link services answer «not found» for;
  // every call that names the booking uses this. For any other receipt it is the URL's id, unchanged.
  const receiptBookId = receiptBookingId(bookId, bookDetailsData) as string;
  const getCancellationPolicyStatus = useGetCancellationPolicyStatus({ book_id: receiptBookId }, { enabled: false });
  // current_time: server now (unix seconds) sent with the book by /user/v1/book; no separate time API.
  const possibilityBeingVisited = bookDetailsData?.book_time && bookDetailsData?.current_time != null
    ? !isAfterPastDaysFromTimestamp({
      numberDay: 3,
      currentTime: bookDetailsData.current_time,
      timestamp: bookDetailsData.book_time,
    })
    : false;
  const notificationGrantAccsesModalText = useFeatureValue('receipt:notification-grant-modal', '');
  const showDoctorAvailabilityWarning = useFeatureValue('show-doctor-availability-warning', '');
  const doctorName = bookDetailsData?.doctor?.display_name;

  const { data: receiptAppointmentDoctorForPic, isFetching: isReceiptAppointmentDoctorForPicFetching } = useQuery(
    ['receiptAppointmentDoctorForPic', bookId],
    () => getAppointmentDoctor(bookId as string),
    {
      enabled: typeof bookId === 'string' && !!bookId,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: 5 * 60 * 1000,
      retry: 2,
    },
  );

  const widgetDoctorUserId = useMemo(() => {
    const uid = receiptAppointmentDoctorForPic?.user_id;
    if (uid === undefined || uid === null || uid === '') return null;
    return uid;
  }, [receiptAppointmentDoctorForPic?.user_id]);

  // After payment the receipt opens by reference code (/receipt/<center>/<reference_code>/), and the appointment-doctor
  // lookup answers {} for it: the live receipt rollout asks again with the booking's own id, so it is decided the same
  // way as from «نوبت‌های من». Only the rollout uses this; widgets and the avatar keep the lookup above.
  const receiptFullBookId = receiptBookId;
  const rolloutLookupBookId = receiptFullBookId && receiptFullBookId !== bookId ? receiptFullBookId : undefined;
  const { data: rolloutAppointmentDoctor } = useQuery(
    ['receiptAppointmentDoctorByBookId', rolloutLookupBookId],
    () => getAppointmentDoctor(rolloutLookupBookId as string),
    { enabled: !!rolloutLookupBookId, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 5 * 60 * 1000, retry: 2 },
  );
  const rolloutDoctorUserId = widgetDoctorUserId ?? (rolloutLookupBookId ? rolloutAppointmentDoctor?.user_id || null : null);

  const receiptDoctorAvatar = useMemo(() => {
    if (!bookDetailsData || typeof bookDetailsData !== 'object' || !bookDetailsData.doctor) return undefined;
    const uid = receiptAppointmentDoctorForPic?.user_id;
    if (uid === undefined || uid === null || uid === '') return PIC_USER_IMAGE_FALLBACK_URL;
    return picUserImageUrl(uid);
  }, [bookDetailsData, receiptAppointmentDoctorForPic]);

  useEffect(() => {
    if (!pincode && !isLogin && !userPednding) {
      router.replace(`/login?redirect_url=${router.asPath}`);
    }
  }, [isLogin, userPednding, pincode]);

  useEffect(() => {
    const doctorSlug = bookDetailsData?.doctor?.slug;

    if (!doctorSlug) {
      setDoctorUserId(null);
      setResolvedDoctorSlug(null);
      setDoctorProfileResolved(true);
      setDoctorFullName({ name: '', family: '' });
      return;
    }

    setDoctorProfileResolved(false);

    const hasDoctorUserId = (value: unknown) => value !== undefined && value !== null && value !== '';
    const looksLikeUuid = (value: unknown) =>
      typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

    const getSlugFromRedirectRoute = (route: string) => {
      try {
        const path = route.startsWith('http') ? new URL(route).pathname : route;
        const match = path.match(/^\/dr\/([^/?#]+)\/?$/);
        return match?.[1] ?? null;
      } catch {
        return null;
      }
    };

    const getRedirectRouteFromData = (data: unknown) => {
      if (!data || typeof data !== 'object') {
        return null;
      }

      const redirect = (data as { redirect?: { route?: unknown } }).redirect;
      return typeof redirect?.route === 'string' ? redirect.route : null;
    };

    type DoctorProfileHit = { slug: string; user_id?: number | string | null };

    const fetchProfileBySlug = async (slug: string, visitedSlugs: Set<string>): Promise<DoctorProfileHit | null> => {
      let currentSlug: string | null = slug;

      while (currentSlug && !visitedSlugs.has(currentSlug)) {
        visitedSlugs.add(currentSlug);

        try {
          const doctorProfileResponse = await drProfileClient.get(`/api/doctors/${encodeURIComponent(currentSlug)}`);
          const redirectRoute = getRedirectRouteFromData(doctorProfileResponse.data);
          const redirectedSlug = redirectRoute ? getSlugFromRedirectRoute(redirectRoute) : null;

          if (redirectedSlug && redirectedSlug !== currentSlug) {
            currentSlug = redirectedSlug;
            continue;
          }

          return {
            slug: currentSlug,
            user_id: doctorProfileResponse.data?.user_id ?? null,
          };
        } catch (error) {
          const redirectRoute = axios.isAxiosError(error) ? getRedirectRouteFromData(error.response?.data) : null;
          const redirectedSlug = redirectRoute ? getSlugFromRedirectRoute(redirectRoute) : null;

          if (redirectedSlug && redirectedSlug !== currentSlug) {
            currentSlug = redirectedSlug;
            continue;
          }

          return null;
        }
      }

      return null;
    };

    const fetchDoctorUserId = async () => {
      try {
        const visitedSlugs = new Set<string>();
        let hit = await fetchProfileBySlug(doctorSlug, visitedSlugs);

        // Book/receipt often store a short slug (e.g. دکتر-سیامک-رحمانی) that has no user_id and is
        // not the canonical GB-targeted slug (…-3). Resolve via owner id or numbered suffix.
        if (!hit || !hasDoctorUserId(hit.user_id)) {
          const doctorId = bookDetailsData?.doctor?.id;
          const serverId = bookDetailsData?.doctor?.server_id;

          if (doctorId != null && serverId != null) {
            try {
              const { data } = await drProfileClient.get(`/api/doctors/${encodeURIComponent(String(doctorId))}/${serverId}/`, {
                timeout: 4000,
              });
              if (data?.slug && hasDoctorUserId(data?.user_id)) {
                hit = { slug: data.slug, user_id: data.user_id };
              }
            } catch {
              // ignore — try UUID /1/ or suffix probe below
            }
          }

          if ((!hit || !hasDoctorUserId(hit.user_id)) && looksLikeUuid(doctorId)) {
            try {
              const { data } = await drProfileClient.get(`/api/doctors/${encodeURIComponent(String(doctorId))}/1/`, {
                timeout: 4000,
              });
              if (data?.slug && hasDoctorUserId(data?.user_id)) {
                hit = { slug: data.slug, user_id: data.user_id };
              }
            } catch {
              // ignore
            }
          }
        }

        if ((!hit || !hasDoctorUserId(hit.user_id)) && !/-\d+$/.test(doctorSlug)) {
          for (let n = 0; n <= 9; n += 1) {
            const candidate = `${doctorSlug}-${n}`;
            const candidateHit = await fetchProfileBySlug(candidate, visitedSlugs);
            if (candidateHit && hasDoctorUserId(candidateHit.user_id)) {
              hit = candidateHit;
              break;
            }
          }
        }

        if (!hit) {
          setDoctorUserId(null);
          setResolvedDoctorSlug(null);
          setDoctorFullName({ name: '', family: '' });
          return;
        }

        setDoctorUserId(hit.user_id ?? null);
        setResolvedDoctorSlug(hit.slug);

        try {
          const encodedSlug = encodeURIComponent(hit.slug);
          const { data: doctorFullNameResponse } = await drProfileClient.get(`/api/doctors/${encodedSlug}/fullname`, {
            timeout: 5000,
          });

          setDoctorFullName({
            name: doctorFullNameResponse?.name ?? '',
            family: doctorFullNameResponse?.family ?? '',
          });
        } catch {
          setDoctorFullName({ name: '', family: '' });
        }
      } finally {
        setDoctorProfileResolved(true);
        setDoctorProfileResolvedFor(doctorSlug);
      }
    };

    fetchDoctorUserId();
  }, [bookDetailsData?.doctor?.slug, bookDetailsData?.doctor?.id, bookDetailsData?.doctor?.server_id]);

  const fetchWidgetAndCheckAddons = useCallback(async () => {
    if (
      !centerId ||
      !bookId ||
      !widgetDoctorUserId ||
      hasFetchedWidgetRef.current ||
      isFetchingRef.current ||
      widgetModalProps.isOpen
    ) {
      return;
    }

    isFetchingRef.current = true;

    try {
      setIsHamdastReceiptLoading(true);
      try {
        const widgetsResponse = await hamdastClient.get(`/api/v1/widgets/`, {
          params: { user_id: widgetDoctorUserId },
        });

        const widgets = widgetsResponse.data || [];
        const targetWidget = widgets.find((widget: any) =>
          widget.placement?.includes('booking_flow::ONLINE_VISIT_CHANNEL_BUTTON'),
        );

        if (targetWidget) {
          splunkInstance('dashboard').sendEvent({
            group: 'receipt_online_visit',
            type: 'widgets_online_visit_channel_button',
            event: {
              viewer_user_id: user?.id,
              appointment_id: bookId,
              center_id: centerId,
              doctor_user_id: widgetDoctorUserId,
              widget_app: targetWidget.app,
            },
          });
        }

        if (!targetWidget?.app || !targetWidget?.placements_metadata?.center_info?.center_ids?.includes(centerId)) {
          hasFetchedWidgetRef.current = true;
          return;
        }

        void prefetchOneApp(queryClient, { appKey: targetWidget.app, pageKey: 'flows' }, ['ONLINE_VISIT_CHANNEL_BUTTON']);

        const addonsResponse = await apiGatewayClient.get('/v1/hamdast/addons/receipt', {
          params: {
            medical_center_id: centerId,
            appointment_id: bookId,
          },
        });

        splunkInstance('dashboard').sendEvent({
          group: 'receipt_online_visit',
          type: 'hamdast_addons_receipt',
          event: {
            viewer_user_id: user?.id,
            appointment_id: bookId,
            center_id: centerId,
            doctor_user_id: widgetDoctorUserId,
            addon_apps: addonsResponse.data?.apps,
            data: addonsResponse.data
          },
        });

        const apps = addonsResponse.data?.apps || [];

        if (apps.includes(targetWidget.app)) {
          setWidgetApp(targetWidget.app);
          handleOpenWidgetModal();
        }

        hasFetchedWidgetRef.current = true;
      } finally {
        setIsHamdastReceiptLoading(false);
      }
    } catch (error) {
      hasFetchedWidgetRef.current = true;
    } finally {
      isFetchingRef.current = false;
    }
  }, [
    centerId,
    bookId,
    widgetDoctorUserId,
    handleOpenWidgetModal,
    widgetModalProps.isOpen,
    user?.id,
    queryClient,
  ]);


  useEffect(() => {
    if (notifPrepromptShownRef.current) return;
    if (!getReceiptDetails.isSuccess || !bookDetailsData) return;
    if (hasDoctorIdentity(user)) return;
    if (!notifSupported || notifHasPermission) return;
    notifPrepromptShownRef.current = true;
    openNotifModal();
  }, [getReceiptDetails.isSuccess, bookDetailsData, user, notifSupported, notifHasPermission, openNotifModal]);

  useEffect(() => {
    if (getReceiptDetails.isSuccess) {
      if (getReceiptDetails.data.data?.data?.center?.waiting_time === 'بیشتر از یک ساعت' && !shouldShowRateAppModal) {
        handleOpenWaitingTimeModal();
        return;
      }

      if (
        shouldOpenRateAppModal({
          isPwa: isPWA(),
          isActiveTurn: !!isActiveTurn,
          isFeatureOn: shouldShowRateAppModal,
          showPromoteApp: !!customize.showPromoteApp,
          isBookRequest: !!getReceiptDetails?.data?.data?.data?.is_book_request,
          // Read here, not from usePwa: its value is false until its own effect runs, and a cached receipt is already 'success' on mount.
          downloadSource: (() => {
            try {
              return localStorage.getItem(APP_DOWNLOAD_SOURCE_KEY);
            } catch {
              return null;
            }
          })(),
        })
      ) {
        handleOpenRateAppModal();
        return;
      }
    }
  }, [getReceiptDetails.status, getReceiptDetails?.data]);

  useEffect(() => {
    if (document.referrer.includes('shaparak.ir') && bookDetailsData) {
      sendBookEvent({
        bookInfo: {
          center_id: centerId,
          from: bookDetailsData.book_time,
          reference_code: bookDetailsData.reference_code,
        },
        doctorInfo: {
          doctor_name: doctorName,
          group_expertises: bookDetailsData.doctor.display_expertise,
          server_id: bookDetailsData.server_id,
          center_type_name: bookDetailsData.is_online_visit ? 'ویزیت آنلاین' : bookDetailsData.server_id === 1 ? 'مطب' : 'بیمارستان',
          center_tell: bookDetailsData.center.display_number,
          center_address: bookDetailsData.center.address,
          service_alias_title: bookDetailsData?.services?.[0]?.title,
          service_id: bookDetailsData?.services?.[0]?.id,
        },
        userInfo: {
          ...bookDetailsData.patient,
        },
      });
    }
  }, [bookDetailsData]);

  const duration = moment.duration(
    moment(bookDetailsData.book_time * 1000)
      .add(1, 'hour')
      .diff(moment(bookDetailsData?.current_time * 1000)),
  );

  let minutes = Math.floor(duration.minutes());
  let seconds = Math.floor(duration.seconds());

  let formattedDuration = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  useEffect(() => {
    // Prefetch the doctor profile page
    router.prefetch('/patient/appointments');
  }, []);

  const turnStatus = {
    deletedTurn: bookDetailsData?.is_deleted ?? false,
    expiredTurn: bookDetailsData?.book_status === 'expired',
    requestedTurn: bookDetailsData?.is_book_request ?? false,
    notVisitedTurn: bookDetailsData?.book_status === 'not_visited',
    visitedTurn: bookDetailsData?.book_status === 'visited',
  };

  // ROLLBACK (owner, 2026-10-12): uncomment the next line and remove the hard-enable below to restore the GrowthBook gate
  // const acceptanceTimelineEnabled = useFeatureIsOn('receipt:online-visit-acceptance-status|enabled');
  const acceptanceTimelineEnabled = true;
  const timelineState = useMemo(
    () =>
      acceptanceTimelineEnabled && centerType === CenterType.consult
        ? getOnlineVisitTimelineState(bookDetailsData)
        : null,
    [acceptanceTimelineEnabled, centerType, bookDetailsData],
  );
  const timelineViewSentRef = useRef(false);
  const prevTimelineStateRef = useRef<OnlineVisitTimelineState | null>(null);

  useEffect(() => {
    if (!timelineState || timelineViewSentRef.current) return;
    timelineViewSentRef.current = true;
    splunkInstance('booking').sendEvent({
      group: 'receipt_online_visit',
      type: 'acceptance_timeline_view',
      event: {
        book_id: bookDetailsData?.book_id,
        center_id: centerId,
        slug: resolvedDoctorSlug ?? bookDetailsData?.doctor?.slug,
        status: timelineState,
        flag: 'receipt:online-visit-acceptance-status',
      },
    });
  }, [timelineState]);

  useEffect(() => {
    const prev = prevTimelineStateRef.current;
    prevTimelineStateRef.current = timelineState;
    if (!timelineState || !prev || prev === timelineState) return;
    splunkInstance('booking').sendEvent({
      group: 'receipt_online_visit',
      type: 'acceptance_timeline_status_change',
      event: {
        book_id: bookDetailsData?.book_id,
        center_id: centerId,
        slug: resolvedDoctorSlug ?? bookDetailsData?.doctor?.slug,
        from_status: prev,
        to_status: timelineState,
      },
    });
  }, [timelineState]);

  useEffect(() => {
    if (timelineState !== 'awaiting') return;
    const refetchIfVisible = () => {
      if (document.visibilityState === 'visible') getReceiptDetails.refetch();
    };
    const intervalId = setInterval(refetchIfVisible, 30000);
    window.addEventListener('focus', refetchIfVisible);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', refetchIfVisible);
    };
  }, [timelineState]);

  const onlineVisitCancelReasons = useMemo(() => {
    if (turnStatus.notVisitedTurn) return [...ONLINE_VISIT_CANCEL_REASONS_BEFORE_VISIT];
    if (turnStatus.expiredTurn) return getExpiredOnlineVisitCancelReasons(deleteTurnQuestionAffterVisit);
    return deleteTurnQuestionAffterVisit;
  }, [turnStatus.notVisitedTurn, turnStatus.expiredTurn, deleteTurnQuestionAffterVisit]);
  const isActiveTurn =
    !!bookDetailsData && !turnStatus.deletedTurn && !turnStatus.visitedTurn && !turnStatus.expiredTurn && possibilityBeingVisited;

  useEffect(() => {
    if (centerId && bookId && widgetDoctorUserId) {
      const fetchKey = `${centerId}-${bookId}-${widgetDoctorUserId}`;

      if (lastFetchedKeyRef.current !== fetchKey) {
        hasFetchedWidgetRef.current = false;
        isFetchingRef.current = false;
        lastFetchedKeyRef.current = fetchKey;
      }

      if (!hasFetchedWidgetRef.current && !isFetchingRef.current) {
        fetchWidgetAndCheckAddons();
      }
    }
  }, [centerId, bookId, widgetDoctorUserId, fetchWidgetAndCheckAddons]);

  useEffect(() => {
    const serviceTypeId = bookDetailsData?.services?.[0]?.service_type_id;
    const currentBookId = bookDetailsData?.book_id;
    const doctorFirstName = doctorFullName.name?.trim();
    const doctorFamilyName = doctorFullName.family?.trim();

    if (
      serviceTypeId !== 9 ||
      !currentBookId ||
      !bookDetailsData?.reference_code ||
      !bookDetailsData?.patient?.cell ||
      !bookDetailsData?.patient?.name ||
      !bookDetailsData?.patient?.family ||
      !doctorUserId ||
      !resolvedDoctorSlug ||
      !doctorFirstName ||
      !doctorFamilyName ||
      accessChatRequestedBookIdRef.current === currentBookId
    ) {
      return;
    }

    accessChatRequestedBookIdRef.current = currentBookId;
    setIsAccessChatLoading(true);
    setIsAccessChatReady(false);
    setIsAccessChatFailed(false);

    let isCancelled = false;

    const requestAccessChat = async (): Promise<void> => {
      try {
        await apiGatewayClient.get('/v1/appointments/access-chat', {
          params: {
            book_id: currentBookId,
            ref_id: bookDetailsData.reference_code,
            patient_cell: bookDetailsData.patient.cell,
            doctor_user_id: String(doctorUserId),
            patient_name: bookDetailsData.patient.name,
            patient_family: bookDetailsData.patient.family,
            doctor_name: doctorFirstName,
            doctor_family: doctorFamilyName,
          },
        });

        if (!isCancelled) {
          setIsAccessChatReady(true);
          setIsAccessChatLoading(false);
          setIsAccessChatFailed(false);
        }
      } catch {
        if (!isCancelled) {
          setIsAccessChatLoading(false);
          setIsAccessChatReady(false);
          setIsAccessChatFailed(true);
        }
      }
    };

    requestAccessChat();

    return () => {
      isCancelled = true;
    };
  }, [
    bookDetailsData?.book_id,
    bookDetailsData?.services,
    bookDetailsData?.reference_code,
    bookDetailsData?.patient?.cell,
    bookDetailsData?.patient?.name,
    bookDetailsData?.patient?.family,
    doctorUserId,
    resolvedDoctorSlug,
    doctorFullName.name,
    doctorFullName.family,
  ]);


  useEffect(() => {
    if (bookDetailsData?.services?.[0]?.service_type_id !== 9 || String(centerId) !== CENTERS.CONSULT) {
      setIsAccessChatLoading(false);
      setIsAccessChatReady(false);
      setIsAccessChatFailed(false);
      accessChatRequestedBookIdRef.current = null;
    }
  }, [centerId, bookDetailsData?.services, bookDetailsData?.book_id]);

  const isShowRemoveButtonForOnlineVisit =
    !!bookDetailsData && !turnStatus.deletedTurn && !turnStatus.visitedTurn && possibilityBeingVisited;
  const canShowBookInPersonBanner = turnStatus.notVisitedTurn || turnStatus.expiredTurn;
  const showOptionalButton = centerType === 'clinic' && !turnStatus.deletedTurn && !turnStatus.expiredTurn && !turnStatus.requestedTurn && bookDetailsData?.services?.[0]?.service_type_id !== 9;
  const showConsultSupportFallback =
    centerType === 'consult' &&
    bookDetailsData?.services?.[0]?.service_type_id !== 9 &&
    !turnStatus?.deletedTurn;
  const showSecondaryReceiptActions = showConsultSupportFallback || showOptionalButton || turnStatus.requestedTurn;

  const cancellationPolicy = getCancellationPolicyStatus.data?.data;
  const isRefundChoiceOn = useFeatureIsOn(REFUND_DESTINATION_CHOICE_FLAG);
  // سیاست لغو امروز فقط برای server_id≠1 گرفته می‌شود؛ با فلگ انتخاب مقصد، برای server_id=1 (مثل ویزیت آنلاین) هم.
  const needsCancellationPolicy = bookDetailsData?.doctor?.server_id != 1 || isRefundChoiceOn;
  // ویزیت آنلاین: «لغو نوبت» از Plasmic (ReceiptActionButtons) است و مستقیم deleteBook می‌زند.
  // فقط با فلگ: دکمهٔ Plasmic پنهان و دکمهٔ لغو خود اپ (مودال انتخاب مقصد) جایش. بی‌فلگ: همان امروز.
  const replacePlasmicCancel = isRefundChoiceOn && centerType === 'consult';
  const showAppCancelForOnlineVisit =
    replacePlasmicCancel && !!bookDetailsData && !bookDetailsData.is_deleted && bookDetailsData.book_status !== 'visited';
  // دیالوگ لغو همین دکمه (ویزیت آنلاین، غیر از گفت‌وگوی متنی service_type_id=9): همان دیالوگ سادهٔ امروزِ Plasmic
  // («آیا از لغو نوبت مطمئن هستید؟» + لغو/انصراف) به‌اضافهٔ فقط بخش انتخاب مقصد استرداد.
  // عمداً بدون پیشنهاد نوبت حضوری و بدون انتخاب دلیل لغو: لغو Plasmic هیچ‌کدام را نداشت و لغو را به انتخاب دلیل
  // وابسته نمی‌کرد؛ آوردنشان تصمیم محصولی دیگری است. اگر همکاری بعداً آن بخش‌ها را به این دیالوگ اضافه کرد،
  // <RefundDestinationChoice> و commitRefundChoice در handleRemoveBookTurn را حفظ کند (انتخاب مقصد استرداد).
  const isSimpleOnlineVisitCancel = replacePlasmicCancel && bookDetailsData?.services?.[0]?.service_type_id !== 9;
  // server_id≠1: همان شرط امروز. server_id=1 با فلگ: فقط وقتی واقعاً در حال گرفتن است (کوئری غیرفعال بی‌داده همیشه isLoading است).
  const policyLoading =
    bookDetailsData?.doctor?.server_id != 1
      ? getCancellationPolicyStatus.isLoading
      : isRefundChoiceOn && getCancellationPolicyStatus.isFetching;
  // فلگ بعد از کلیک روشن شد (مثلاً لاگین وسط کار): سیاست را همان موقع بگیر.
  useEffect(() => {
    if (
      removeModalProps.isOpen &&
      bookDetailsData?.doctor?.server_id == 1 &&
      isRefundChoiceOn &&
      !getCancellationPolicyStatus.isFetched &&
      !getCancellationPolicyStatus.isFetching
    )
      getCancellationPolicyStatus.refetch();
  }, [removeModalProps.isOpen, bookDetailsData?.doctor?.server_id, isRefundChoiceOn]);
  const refundReceipt = useRefundReceipt({
    bookId: bookId as string,
    // the booking id first, then the URL's, the reference code only as a fallback
    bookIds: receiptKatibeInvoiceIds(bookDetailsData, bookId),
    enabled: turnStatus.deletedTurn && bookDetailsData?.doctor?.server_id == 1,
    page: 'receipt',
  });

  /** Saves the refund destination the patient picked; `false` = do not cancel. */
  const commitRefundChoice = async () => {
    if (await refundChoice.commit()) return true;
    toast.error('ثبت مقصد استرداد انجام نشد. لطفاً دوباره تلاش کنید.');
    return false;
  };

  const handleRemoveBookTurn = async () => {
    if (!(await commitRefundChoice())) return;
    removeBookApi.mutate(
      {
        center_id: bookDetailsData.center_id,
        national_code: bookDetailsData.patient?.national_code,
        reference_code: bookDetailsData.reference_code,
        book_id: receiptBookId,
        isBookRequest: turnStatus.requestedTurn,
      },
      {
        onSuccess: data => {
          if (data.data.status === ClinicStatus.SUCCESS) {
            handleCloseRemoveModal();
            toast.success(data.data?.message);
            if (centerType === 'consult') {
              splunkInstance('doctor-profile').sendEvent({
                group: 'my-turn',
                type: 'delete-turn-reason',
                event: {
                  terminal_id: getCookie('terminal_id'),
                  viewer_user_id: user?.id,
                  book_id: bookId,
                  doctorName: doctorName,
                  expertise: bookDetailsData.doctor?.display_expertise,
                  trackingCode: bookDetailsData?.reference_code,
                  // دیالوگ سادهٔ فلگ‌دار دلیل نمی‌پرسد؛ نشانه بجای null تا در Splunk جدا شود (بی‌فلگ: همان reasonDeleteTurn)
                  reason: reasonDeleteTurn ?? (isSimpleOnlineVisitCancel ? 'refund_choice_simple_cancel' : reasonDeleteTurn),
                  isVisited: turnStatus.visitedTurn,
                },
              });
            }
            if (reasonDeleteTurn === WRONG_DOCTOR_CANCEL_REASON) {
              handleOpenWrongDoctorSuccess();
            } else {
              router.push('/patient/appointments');
            }
            return;
          }
          if (data.data?.status) {
            toast.error(data.data.message ?? data.data?.[0]?.message);
          } else {
            handleCloseRemoveModal();
            toast.success(data.data.message ?? data.data?.[0]?.message);
            if (reasonDeleteTurn === WRONG_DOCTOR_CANCEL_REASON) {
              handleOpenWrongDoctorSuccess();
            } else {
              router.push('/patient/appointments');
            }
          }
        },
        onError: (error: any) => {
          if (axios.isAxiosError(error)) {
            const statusCode = error.response?.status;
            const errorMessage = error.response?.data?.message;

            // Handle specific error codes for remove book action
            switch (statusCode) {
              case 400:
                toast.error('درخواست لغو نوبت نامعتبر است');
                break;
              case 401:
                toast.error('برای لغو نوبت باید وارد حساب کاربری خود شوید');
                break;
              case 403:
                toast.error('شما دسترسی لازم برای لغو این نوبت را ندارید');
                break;
              case 404:
                toast.error('نوبت مورد نظر یافت نشد');
                break;
              case 409:
                toast.error('امکان لغو این نوبت وجود ندارد');
                break;
              case 422:
                toast.error('اطلاعات ارسالی معتبر نیست');
                break;
              case 429:
                toast.error('تعداد درخواست‌های شما از حد مجاز بیشتر است');
                break;
              case 500:
              case 502:
              case 503:
              case 504:
                toast.error('مشکلی در سرور رخ داده است. لطفاً بعداً تلاش کنید');
                break;
              default:
                toast.error(errorMessage || 'خطایی در لغو نوبت رخ داده است');
            }
          } else {
            toast.error('خطایی در لغو نوبت رخ داده است');
          }
        },
      },
    );
  };

  const handleBookInPerson = async () => {
    setIsBookInPersonLoading(true);
    if (!(await commitRefundChoice())) {
      setIsBookInPersonLoading(false);
      return;
    }
    removeBookApi.mutate(
      {
        center_id: bookDetailsData.center_id,
        national_code: bookDetailsData.patient?.national_code,
        reference_code: bookDetailsData.reference_code,
        book_id: receiptBookId,
        isBookRequest: turnStatus.requestedTurn,
      },
      {
        onSuccess: data => {
          if (data.data.status === ClinicStatus.SUCCESS) {
            handleCloseRemoveModal();
            toast.success(data.data?.message);
            splunkInstance('doctor-profile').sendEvent({
              group: 'my-turn',
              type: 'delete-turn-reason',
              event: {
                terminal_id: getCookie('terminal_id'),
                viewer_user_id: user?.id,
                book_id: bookId,
                doctorName: doctorName,
                expertise: bookDetailsData.doctor?.display_expertise,
                trackingCode: bookDetailsData?.reference_code,
                reason: ONLINE_VISIT_BOOK_IN_PERSON_CANCEL_REASON,
                isVisited: turnStatus.visitedTurn,
              },
            });
            const doctorSlug = bookDetailsData?.doctor?.slug ?? resolvedDoctorSlug;
            if (doctorSlug) {
              router.push(`/booking/${doctorSlug}`);
            }
            return;
          }
          if (data.data?.status) {
            toast.error(data.data.message ?? data.data?.[0]?.message);
          } else {
            handleCloseRemoveModal();
            toast.success(data.data.message ?? data.data?.[0]?.message);
            const doctorSlug = bookDetailsData?.doctor?.slug ?? resolvedDoctorSlug;
            if (doctorSlug) {
              router.push(`/booking/${doctorSlug}`);
            }
          }
        },
        onError: (error: any) => {
          if (axios.isAxiosError(error)) {
            toast.error(error.response?.data?.message || 'خطایی در لغو نوبت رخ داده است');
          } else {
            toast.error('خطایی در لغو نوبت رخ داده است');
          }
        },
        onSettled: () => setIsBookInPersonLoading(false),
      },
    );
  };

  const handleRemoveBookClick = () => {
    if (needsCancellationPolicy) {
      getCancellationPolicyStatus.remove();
      getCancellationPolicyStatus.refetch();
    }
    if (!isLogin) {
      handleOpenLoginModal({ state: true, postLogin: handleOpenRemoveModal });
      return;
    }
    handleOpenRemoveModal();
  };

  // The receipt short link builds only when the «لینک قبض نوبت» row is
  // clicked; the built value stays in page state so later copies never call
  // saman again.
  const [receiptLink, setReceiptLink] = useState<{ status: 'idle' | 'building' | 'ready' | 'error'; url?: string }>({
    status: 'idle',
  });
  // Next keeps this page mounted when only [bookId]/[centerId] change (e.g. «نوبت‌های من» → another receipt),
  // so the built link must belong to the receipt on screen: reset it on every receipt change, and drop a reply
  // that arrives for a receipt the user already left (it used to share the previous receipt's link).
  const receiptLinkKey = `${centerId ?? ''}/${bookId ?? ''}/${pincode ?? ''}`;
  const receiptLinkKeyRef = useRef(receiptLinkKey);
  receiptLinkKeyRef.current = receiptLinkKey;
  useEffect(() => {
    setReceiptLink({ status: 'idle' });
  }, [receiptLinkKey]);
  // `{ silent: true }` (the redesigned receipt's share): resolve to the link, no clipboard write, no toast
  const handleBuildReceiptLink = async (opts?: { silent?: boolean }): Promise<string | undefined> => {
    if (receiptLink.status === 'ready') return receiptLink.url;
    if (receiptLink.status === 'building') return;
    if (!bookDetailsData?.book_id) return;
    const silent = opts?.silent === true;
    const key = receiptLinkKey;
    setReceiptLink({ status: 'building' });
    try {
      const { data } = await getReceiptShareUrl({
        book_id: receiptBookId,
        center_id: centerId as string,
        ...(pincode ? { pincode: pincode as string } : {}),
      });
      const shareUrl = data?.share_url ?? data?.data?.share_url;
      if (receiptLinkKeyRef.current !== key) return; // the user moved to another receipt meanwhile
      if (!shareUrl) {
        splunkInstance('booking').sendEvent({
          group: 'receipt_share',
          type: 'share_link_failed',
          event: {
            book_id: bookDetailsData?.book_id,
            center_id: centerId,
            error_code: 'SHARE_URL_EMPTY',
          },
        });
        setReceiptLink({ status: 'error' });
        if (!silent) toast.error('دریافت لینک رسید ناموفق بود؛ لطفاً دوباره تلاش کنید.');
        return;
      }
      splunkInstance('booking').sendEvent({
        group: 'receipt_share',
        type: 'share_link_created',
        event: {
          book_id: bookDetailsData?.book_id,
          center_id: centerId,
        },
      });
      setReceiptLink({ status: 'ready', url: shareUrl });
      if (silent) return shareUrl;
      // The built link lands in the clipboard right away (same toast as the
      // copyable rows). If the browser denies a delayed write, the row still
      // shows the link and its copy icon is the manual path.
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast('کپی شد.', {
          position: 'top-center',
          className: '!bg-black !p-2 !text-white',
          duration: 1000,
        });
      } catch {
        // clipboard write rejected (no fresh gesture/permission) — ignore.
      }
      return shareUrl;
    } catch {
      if (receiptLinkKeyRef.current !== key) return;
      splunkInstance('booking').sendEvent({
        group: 'receipt_share',
        type: 'share_link_failed',
        event: {
          book_id: bookDetailsData?.book_id,
          center_id: centerId,
          error_code: 'SHARE_URL_ERROR',
        },
      });
      setReceiptLink({ status: 'error' });
      if (!silent) toast.error('دریافت لینک رسید ناموفق بود؛ لطفاً دوباره تلاش کنید.');
    }
  };
  const handleMyTrunButtonAction = () => {
    router.push({
      pathname: '/patient/appointments',
      query: {
        type: turnStatus.requestedTurn ? 'book_request' : 'book',
      },
    });
  };

  const handleStartChatClick = () => {
    if (isAccessChatLoading) {
      return;
    }

    if (isAccessChatFailed || !isAccessChatReady) {
      toast.error('مشکلی در ارتباط با پزشک به وجود آمده است، چند دقیقه دیگر تلاش کنید.');
      return;
    }

    window.open(`https://messaging-back.paziresh24.com/api/external/conversations/${bookId}`);
  };

  const handleOnlineVisitSupportClick = () => {
    if (!bookDetailsData) return;
    splunkInstance('booking').sendEvent({
      group: 'support-receipt',
      type: 'click-support',
      event: {
        doctor_id: bookDetailsData?.doctor?.id,
        slug: bookDetailsData?.doctor?.slug,
        server_id: bookDetailsData?.doctor?.server_id,
        doctor_name: doctorName,
        book_id: bookDetailsData.book_id,
        reference_code: bookDetailsData.reference_code,
        book_date: bookDetailsData.book_time_strings,
      },
    });
    window.location.assign(supportNewRequestPath({ department: 3 }));
  };

  const handleSafeCallAction = () => {
    splunkInstance('booking').sendEvent({
      group: 'safe-call',
      type: 'patient',
      event: {
        action: 'receipt',
        data: {
          referenceCode: bookDetailsData.reference_code,
          book_id: bookId,
          viewer_user_id: user?.id,
          doctor: { centerId: bookDetailsData.center_id, name: bookDetailsData?.doctor?.doctor_name },
        },
      },
    });
  };

  const handleRedirectToStore = () => {
    location.assign(getRatingAppLink || '#');
    splunkInstance('booking').sendEvent({
      group: 'rate app',
      type: 'rate app click button',
      event: {
        data: {
          referenceCode: bookDetailsData.reference_code,
          book_id: bookId,
          viewer_user_id: user?.id,
          doctor: { centerId: bookDetailsData.center_id, name: bookDetailsData?.doctor?.doctor_name },
        },
      },
    });
  };

  // the redesigned receipt carries the doctor and the status itself: opt-in preview (?receipt_design=mine), or the
  // live rollout on the offices Luthuli turned on for the new payment (receiptLuthuliRollout.ts), real money facts only
  const bookSlugForRollout: string | undefined = bookDetailsData?.doctor?.slug || undefined;
  const rolloutSlugResolved = !bookSlugForRollout || (doctorProfileResolved && doctorProfileResolvedFor === bookSlugForRollout);
  // the new payment already decided the rollout when the booking was made: read its mark, never ask again
  // widening to every in-person booking: the GrowthBook flag (off by default) or this browser's own preview
  const receiptRedesignAll = useFeatureIsOn(RECEIPT_REDESIGN_ALL_FLAG);
  const [receiptPreview, setReceiptPreview] = useState(false);
  useEffect(() => setReceiptPreview(isLogin && isReceiptPreviewOn(user?.id)), [isLogin, user?.id]);
  const receiptRolloutOn = useMemo(
    () =>
      !!bookDetailsData &&
      centerId?.toString() !== '5532' &&
      !bookDetailsData?.is_online_visit &&
      !bookDetailsData?.is_book_request &&
      bookDetailsData?.book_status !== 'requested' &&
      bookDetailsData?.services?.[0]?.service_type_id != 9 &&
      (isNewPaymentBooking(bookDetailsData, bookId) || isReceiptRolloutCenter(centerId) || receiptRedesignAll || receiptPreview),
    [bookDetailsData, centerId, bookId, receiptRedesignAll, receiptPreview],
  );
  // the redesign's doctor photo, the same in the ticket and in its cancel sheet (receiptDoctorAvatar is empty when
  // the URL holds the reference code)
  const redesignDoctorAvatar = !widgetDoctorUserId && rolloutDoctorUserId ? picUserImageUrl(rolloutDoctorUserId) : receiptDoctorAvatar;
  // the redesign's «نوبت دوباره»: the canonical slug only once its resolution belongs to this booking
  const redesignDoctorSlug: string | undefined = (rolloutSlugResolved && bookSlugForRollout ? resolvedDoctorSlug : null) ?? bookDetailsData?.doctor?.slug ?? undefined;
  const receiptRedesign = useReceiptRedesign(
    bookDetailsData,
    centerId?.toString(),
    getReceiptDetails.isLoading,
    receiptRolloutOn,
  );
  const receiptLive = receiptRedesign === 'live';
  // declared after receiptLive (the live receipt asks Katibe with the reference code)
  const refundChoice = useRefundDestinationChoice({
    // Katibe finds the booking only by the core's reference code (tbl_transfer metadata.book_id; the UUID from «نوبت‌های من»
    // answers 404 and the choice never shows). The live receipt (server-1 offices only) asks with it; others as before.
    // only for a new-payment booking: an older one keeps its UUID, as before the receipt was widened
    bookId: (receiptLive && isNewPaymentBooking(bookDetailsData, bookId) && bookDetailsData?.reference_code
      ? String(bookDetailsData.reference_code)
      : bookId) as string,
    isOpen: removeModalProps.isOpen,
    // فقط وقتی سیاست لغو صریحاً «پرداخت‌شده و قابل استرداد» گفته.
    // ویزیت آنلاین: `refundable` سیاست لغو (مهلت ساعتی پزشک) بر آن اعمال نمی‌شود و لغوش همیشه مسترد می‌شود؛ فقط is_paid.
    // دیزاین جدید: نوبت پیش‌پرداخت در مهلت قفل‌شدهٔ ۱۰۰٪ (سیاست لغوِ قدیمی برایش refundable:false می‌گوید)
    eligible:
      (!turnStatus.requestedTurn &&
        centerType !== CenterType.consult &&
        !!bookDetailsData?.reference_code &&
        receiptLive &&
        newPaymentRefundableNow(bookCommerceV2(bookDetailsData), bookDetailsData?.book_time, Date.now())) ||
      (!turnStatus.requestedTurn &&
        getCancellationPolicyStatus.isSuccess &&
        !!cancellationPolicy?.is_paid &&
        (centerType === CenterType.consult || !!cancellationPolicy?.refundable)),
    context: {
      page: 'receipt',
      request_visit: !!turnStatus.requestedTurn,
      online_visit: centerType === CenterType.consult,
      policy_status: getCancellationPolicyStatus.status,
      is_paid: cancellationPolicy?.is_paid ?? null,
      refundable: cancellationPolicy?.refundable ?? null,
    },
  });
  const ticketReceipt = receiptRedesign === 'mine' || receiptLive;
  const receiptCancelInfo = useReceiptCancelInfo(ticketReceipt ? bookDetailsData : undefined, undefined, receiptLive);
  // live: whether it was paid online and how much, only from the backend and only for the patient's own session
  // (like the invoice page: never for a ?pincode= link visitor). The cancellation policy speaks only where this page
  // already trusts it (server_id ≠ 1); otherwise Katibe's invoice (paid and consistent) is the only «paid» signal.
  // only the account that owns the booking (sub-users included) asks Katibe and the policy for its money
  const liveOwner = receiptLive && isLogin && !pincode && isBookingOwner(bookDetailsData, user?.id);
  const livePolicyTrusted = liveOwner && bookDetailsData?.doctor?.server_id != 1;
  useEffect(() => {
    if (livePolicyTrusted && !getCancellationPolicyStatus.isFetched && !getCancellationPolicyStatus.isFetching) getCancellationPolicyStatus.refetch();
  }, [livePolicyTrusted]);
  // Katibe finds a booking by the core's reference code (tbl_transfer metadata.book_id), not by its UUID (404); a 403
  // (not logged in) stops: ask with the reference code first, then the booking's own id, then the URL's
  const liveInvoiceIds = useMemo(() => receiptKatibeInvoiceIds(bookDetailsData, bookId), [bookDetailsData, bookId]);
  const liveInvoice = useGetBookingInvoiceAny(liveInvoiceIds, liveOwner);
  // منبعِ واحدِ مبلغ و وضعیت: فاکتورِ چک‌اوتِ کتیبه (receipt_id = book_id)، برای آنلاین و پرداخت در مطب، روی هر دستگاه.
  // نبودش (نوبتِ قدیمی، ۴۰۴/۴۰۰ یا هنوز برای مطب روشن نشده) ⇒ مسیرهای قبلی پایین.
  const checkoutIds = useMemo(() => checkoutReceiptIds(bookDetailsData, bookId), [bookDetailsData, bookId]);
  const checkoutReceipt = useGetCheckoutReceipt(checkoutIds, liveOwner);
  const checkoutMoney = liveOwner ? checkoutReceiptMoney(checkoutReceipt.data) : null;
  // «پرداخت در مطب» روی دستگاهی که نوبت را نگرفته و فاکتورِ چک‌اوت ندارد: مبلغ را از پیش‌فاکتورِ لوتولی بخوان (quote_jti در پاسخ رسید است)
  const officeBookNow = officeVisitBook(bookDetailsData, bookId);
  const officeQuoteId = bookCommerceV2(bookDetailsData)?.quote_jti;
  const officeQuote = useQuery(
    ['receiptOfficeQuote', bookDetailsData?.doctor?.id, bookDetailsData?.doctor?.server_id, officeQuoteId],
    () => fetchQuotePayableToman(bookDetailsData?.doctor?.id, bookDetailsData?.doctor?.server_id, officeQuoteId),
    {
      enabled: liveOwner && !checkoutMoney && officeBookNow.office && officeBookNow.toman == null && typeof officeQuoteId === 'string',
      staleTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  );
  const receiptLiveMoney = useMemo(() => {
    if (!receiptLive) return undefined;
    const policy = livePolicyTrusted ? getCancellationPolicyStatus.data?.data : undefined;
    const inv = liveOwner ? liveInvoice.data : undefined;
    const invPaid = !!inv && inv.state === 'paid' && inv.consistent && Number(inv.paid_amount) > 0;
    // «پرداخت در مطب»: پولی آنلاین نرفته؛ مبلغِ همین نوبت و جملهٔ «مبلغِ دیگری لازم نیست» را نشان بده
    const officeBook = officeVisitBook(bookDetailsData, bookId);
    if (checkoutMoney)
      return {
        office: checkoutMoney.office,
        officeToman: checkoutMoney.office ? checkoutMoney.toman : null,
        isPaid: checkoutMoney.paidOnline,
        paidToman: checkoutMoney.paidOnline ? checkoutMoney.toman : null,
        paymentPending: false,
      };
    return {
      office: officeBook.office && !invPaid && !policy?.is_paid,
      officeToman: officeBook.toman ?? officeQuote.data ?? null,
      isPaid: policy ? !!policy.is_paid : invPaid ? true : undefined,
      paidToman: invPaid ? Math.round(Number(inv!.paid_amount) / 10) : null,
      // recorded but not confirmed yet; a booking with no online payment (no invoice, or a cancelled one) is not «pending»
      paymentPending: !invPaid && !bookDetailsData?.is_deleted && isPaymentSettling(inv),
    };
  }, [receiptLive, liveOwner, livePolicyTrusted, getCancellationPolicyStatus.data, liveInvoice.data, bookDetailsData, bookId, officeQuote.data, checkoutMoney]);
  const statusText = useMemo(() => {
    if (turnStatus.deletedTurn && turnStatus.requestedTurn) return 'درخواست شما لغو شده است';
    if (turnStatus.deletedTurn) return 'نوبت شما لغو شده است';
    if (turnStatus.expiredTurn && centerType !== 'consult') return 'زمان نوبت شما به پایان رسیده است';
    if (turnStatus.expiredTurn && centerType === 'consult') return '';
    if (turnStatus.requestedTurn) return '';
    return 'نوبت شما با موفقیت ثبت شد';
  }, [turnStatus, centerType]);

  useEffect(() => {
    if (bookDetailsData?.book_time && centerId !== CENTERS.CONSULT && bookDetailsData?.center?.type_id == 1) {
      const bookDate = moment(bookDetailsData.book_time * 1000);
      const bookDateStr = bookDate.format('YYYY-MM-DD');
      const startDate = bookDate.clone().subtract(3, 'days').format('YYYY-MM-DD');
      const endDate = bookDate.clone().add(3, 'days').format('YYYY-MM-DD');

      axios
        .get(`https://apigw.paziresh24.com/v1/holidays?start_date=${startDate}&end_date=${endDate}`)
        .then(response => {
          // Get the appointment date as a moment object for comparison
          const appointmentDate = moment(bookDateStr);

          // Create an array of all dates in the range
          const allDates = [];
          const currentDate = moment(startDate);
          const lastDate = moment(endDate);

          while (currentDate.isSameOrBefore(lastDate)) {
            allDates.push(currentDate.format('YYYY-MM-DD'));
            currentDate.add(1, 'days');
          }

          // Get holidays from API response
          const apiHolidays = response.data && response.data.length > 0 ? response.data.map((holiday: any) => holiday.date) : [];

          // Add Fridays (Iranian weekend) to the holiday list
          const allHolidays = [...apiHolidays];

          allDates.forEach(date => {
            const dayOfWeek = moment(date).day();
            // In moment.js, Friday is day 5 (0 is Sunday, 1 is Monday, etc.)
            if (dayOfWeek === 5 && !allHolidays.includes(date)) {
              allHolidays.push(date);
            }
          });

          if (allHolidays.length > 0) {
            // Find if there are holidays before and after the appointment date
            const holidaysBeforeAppointment = allHolidays.some((date: string) => moment(date).isBefore(appointmentDate));

            const holidaysAfterAppointment = allHolidays.some((date: string) => moment(date).isAfter(appointmentDate));

            // Set hasHolidays to true only if the appointment is between holidays
            if (holidaysBeforeAppointment && holidaysAfterAppointment) {
              setHasHolidays(true);
            }
          }
        })
        .catch(error => {
          console.error('Error fetching holidays:', error);
        });
    }
  }, [bookDetailsData?.book_time]);

  // Prefer canonical resolved slug for GB targeting (book slug can omit suffix like `-3`).
  useLayoutEffect(() => {
    const slugForGrowthbook = resolvedDoctorSlug ?? bookDetailsData?.doctor?.slug;

    if (!bookDetailsData?.book_id || !slugForGrowthbook) {
      return;
    }

    growthbook.loadFeatures({ skipCache: true });
    growthbook.setAttributes({
      ...growthbook.getAttributes(),
      slug: slugForGrowthbook,
      book_id: bookId,
      center_id: centerId,
      is_book_request: bookDetailsData?.is_book_request,
      doctor_city: bookDetailsData?.center?.city?.en_slug,
    });

    return () => {
      growthbook.setAttributes({
        ...growthbook.getAttributes(),
        slug: undefined,
      });
    };
  }, [
    bookDetailsData?.book_id,
    bookDetailsData?.doctor?.slug,
    bookDetailsData?.is_book_request,
    bookDetailsData?.center?.city?.en_slug,
    resolvedDoctorSlug,
    bookId,
    centerId,
  ]);

  useEffect(() => {
    if (bookDetailsData?.book_id && bookDetailsData?.doctor?.id) {
      splunkInstance('booking').sendEvent({
        group: 'view-receipt-page',
        type: 'view-receipt-page',
        event: {
          doctor_id: bookDetailsData?.doctor?.id,
          slug: resolvedDoctorSlug ?? bookDetailsData?.doctor?.slug,
          server_id: bookDetailsData?.doctor?.server_id,
          doctor_name: doctorName,
          book_id: bookDetailsData.book_id,
          reference_code: bookDetailsData.reference_code,
          book_date: bookDetailsData.book_time_strings,
          center_id: centerId,
          user_id: user?.id,
          is_doctor: hasDoctorIdentity(user),
        },
      });
    }
  }, [bookDetailsData?.book_id, bookDetailsData?.doctor?.id]);

  useEffect(() => {
    if (action && getReceiptDetails?.data) {
      if (action === 'open_channel') {
        const selected_channel = bookDetailsData?.selected_online_visit_channel;
        const isRedirectToHami = bookDetailsData?.doctor.online_visit_channels?.some?.((item: any) => item.type == 'whatsapp')
        if (!widgetApp) {
          if (isRedirectToHami) {
            return window.location.assign(`https://apigw.paziresh24.com/v1/luthuli/n8n-nelson/webhook/hami-chat?book_id=${bookId}`)
          }
          window.location.assign(
            decodeURIComponent(
              selected_channel?.channel_link.replace(
                'https://www.paziresh24.com/send-event-handler?openInBrowser=1&url=',
                '',
              ),
            ),
          );
        }
      }
    }
  }, [action, bookDetailsData, widgetApp]);

  // Show error component if there's an error
  if (getReceiptDetails.isError) {
    const errorStatusCode = getErrorStatusCode();
    return (
      <>
        <Seo title="خطا در بارگذاری رسید نوبت" noIndex />
        <div className="flex flex-col-reverse items-start w-full max-w-screen-lg mx-auto md:flex-row space-s-0 md:space-s-5 md:py-10">
          <div className="w-full md:basis-4/6">
            <ReceiptError
              statusCode={errorStatusCode || 500}
              message={
                getReceiptDetails.error && typeof getReceiptDetails.error === 'object' && 'message' in getReceiptDetails.error
                  ? String((getReceiptDetails.error as any).message)
                  : undefined
              }
              onRetry={handleRetry}
            />
          </div>
        </div>
      </>
    );
  }

  // never wait on Luthuli: today's receipt shows at once for every doctor; only an office in the rollout
  // switches to the redesign when Luthuli answers (owner 2026-11-17: no loader across the platform)

  const receiptPending = getReceiptDetails.isLoading && !bookDetailsData?.book_id;

  return (
    <>
      <Seo title="رسید نوبت" noIndex />
      {isHamdastReceiptLoading && (
        <div
          className="fixed inset-0 z-[1000] flex  items-center justify-center bg-white/95 backdrop-blur-[1px]"
          aria-busy="true"
          aria-live="polite"
        >
          <div className='flex flex-col justify-center items-center gap-2'>
            <Loading />
            <span className='text-sm'>لطفا کمی صبر کنید...</span>
          </div>
        </div>
      )}
      {/* until the booking arrives, which receipt it gets is unknown: a neutral placeholder, never today's receipt
          skeleton (it flashed the old layout before the new one, owner 2026-11-22: «انگار لودینگ قبض قبلی نشون میده») */}
      {receiptPending && (
        <div className="w-full max-w-[480px] mx-auto px-5 pt-5 md:px-0 md:py-10" aria-busy="true" data-testid="receipt-pending">
          <div className="flex flex-col gap-4 p-4 bg-white border border-solid rounded-2xl border-slate-200">
            <div className="flex items-center gap-3">
              <Skeleton w="3rem" h="3rem" rounded="full" />
              <div className="flex flex-col gap-2">
                <Skeleton w="9rem" h="1rem" rounded="md" />
                <Skeleton w="6rem" h="0.8rem" rounded="md" />
              </div>
            </div>
            <Skeleton w="100%" h="1rem" rounded="md" />
            <Skeleton w="80%" h="1rem" rounded="md" />
            <Skeleton w="100%" h="1rem" rounded="md" />
            <Skeleton w="60%" h="1rem" rounded="md" />
          </div>
        </div>
      )}
      <div
        className={classNames('flex flex-col-reverse items-start w-full max-w-screen-lg mx-auto md:flex-row space-s-0 md:space-s-5 md:py-10', {
          'md:justify-center': ticketReceipt,
          hidden: receiptPending,
        })}
      >
        {/* the redesigned receipt is one column on desktop too (its ticket carries the doctor); there it sits on the page
            itself, without the white frame around it */}
        <div
          className={classNames(
            'w-full bg-white md:rounded-lg shadow-card',
            ticketReceipt ? 'md:w-[480px] md:basis-auto md:bg-transparent md:shadow-none' : 'md:basis-4/6',
          )}
        >
          <div id="receipt" className={classNames('flex flex-col px-5 pt-5 space-y-4', { 'md:px-0 md:pt-0': ticketReceipt })}>
            {(!!statusText || !!timelineState) && !ticketReceipt && (
              <>
                {getReceiptDetails.isSuccess ? (
                  timelineState ? (
                    <OnlineVisitStatusTimeline state={timelineState} />
                  ) : (
                    <div className="flex flex-col items-center justify-center space-y-3">
                      {turnStatus.deletedTurn || turnStatus.expiredTurn ? (
                        <ErrorIcon className="text-red-500" />
                      ) : (
                        <SuccessIcon className="text-green-600" />
                      )}
                      <Text
                        fontWeight="bold"
                        className={classNames('text-green-600', {
                          'text-red-500': turnStatus.deletedTurn || turnStatus.expiredTurn,
                        })}
                      >
                        {statusText}
                      </Text>
                    </div>
                  )
                ) : (
                  <>
                    <div className="flex flex-col items-center w-full">
                      <Skeleton w="2.9rem" h="2.9rem" rounded="full" className="mb-4" />
                      <Skeleton w="10rem" h="1.1rem" rounded="md" />
                    </div>
                  </>
                )}
              </>
            )}
            {hasHolidays && (
              <Alert severity="info" className="p-3 font-medium text-cyan-800 text-sm">
                به دلیل اینکه نوبت شما در بازه‌ی بین التعطیلی است، لطفا پیش از مراجعه، از طریق شماره تلفن مطب، از حضور پزشک در مطب اطمینان
                حاصل کنید.
              </Alert>
            )}
            {showDoctorAvailabilityWarning && (
              <Alert severity="warning" className="p-3 font-medium text-orange-800 text-sm">
                باتوجه به شرایط حال حاضر، احتمال عدم حضور پزشک وجود دارد. لطفا قبل از مراجعه، از طریق تماس با مطب/مرکز درمانی از حضور ایشان
                مطمئن شوید.
              </Alert>
            )}

            <BookInfo
              turnData={bookDetailsData}
              receiptLinkData={receiptLink}
              onBuildReceiptLink={handleBuildReceiptLink}
              loading={getReceiptDetails.isLoading}
              possibilityBeingVisited={possibilityBeingVisited}
              centerId={centerId?.toString()!}
              bookId={bookId as string}
              doctorUserId={doctorUserId ?? widgetDoctorUserId}
              doctorProfilePending={!!bookDetailsData?.doctor?.slug && !doctorProfileResolved}
              redesignDoctor={{ name: doctorName, expertise: bookDetailsData?.doctor?.display_expertise, avatar: redesignDoctorAvatar }}
              redesignDoctorSlug={redesignDoctorSlug}
              redesignStatusText={statusText}
              redesignActions={{ onCancel: handleRemoveBookClick, onDownload: pdfGenerator, downloading: isPdfGenerating, onMyTurns: handleMyTrunButtonAction }}
              redesignViewer={pincode ? 'link' : 'owner'}
              redesignReady={growthbook.ready && !userPednding}
              redesignRolloutOn={receiptRolloutOn}
              redesignLive={receiptLiveMoney}
              redesignRefund={<RefundTicketBlock receipt={refundReceipt} />}
            />
            {/* the redesigned ticket draws the refund inside itself; today's receipt keeps the card below */}
            <RefundReceiptCard receipt={ticketReceipt ? null : refundReceipt} />
            {/* a turn given by the opening queue: its one-line question, here because a patient who watched the result
                is brought straight to this receipt (openingQueueProfile.tsx receiptPath) */}
            {typeof oq === 'string' && !!oq && !pincode && getReceiptDetails.isSuccess && (
              <ResultFeedback ticket={{ ticket_id: oq }} className="pb-4" onAnswer={score => sendOpeningQueueEvent('feedback', { slug: bookDetailsData?.doctor?.slug ?? '', ticket_id: oq, center_id: String(centerId ?? '') }, { score, state: 'booked', where: 'receipt' })} />
            )}
          </div>
          {bookDetailsData?.services?.[0]?.service_type_id === 9 && !turnStatus?.deletedTurn && (
            <>
              {getReceiptDetails.isSuccess ? (

                <div className="flex flex-col gap-2 p-5">
                  {
                    Date.now() <= (bookDetailsData?.book_time + 3 * 24 * 60 * 60) * 1000 && (
                      <Button block onClick={handleStartChatClick} icon={<ChatIcon />} loading={isAccessChatLoading}>
                        شروع گفت‌وگو با پزشک
                      </Button>
                    )
                  }
                  <Button block variant="secondary" theme="error" icon={<TrashIcon />} onClick={handleRemoveBookClick}>
                    لغو نوبت
                  </Button>
                  {centerType === 'consult' && bookDetailsData.book_id && growthbook.ready && !userPednding && (
                    <>
                      <Fragment
                        name="ReceiptActionButtons"
                        props={{
                          bookDetailsData: {
                            ...bookDetailsData,
                            doctor: { ...bookDetailsData.doctor, display_name: doctorName },
                            selected_online_visit_channel: {
                              ...bookDetailsData?.selected_online_visit_channel,
                              channel_link: decodeURIComponent(
                                bookDetailsData?.selected_online_visit_channel?.channel_link.replace(
                                  'https://www.paziresh24.com/send-event-handler?openInBrowser=1&url=',
                                  '',
                                ),
                              ),
                            },
                          },
                          specialities: [],
                          currentUserId: user.id,
                          hideCancel: replacePlasmicCancel,
                        }}
                        variants={{
                          type: 'visitOnline',
                        }}
                      />
                      <Button block size="sm" variant="secondary" onClick={handleOnlineVisitSupportClick}>
                        پشتیبانی
                      </Button>
                    </>
                  )}
                </div>
              ) : (
                <ReceiptButtonLoading />
              )}
            </>
          )}
          {bookDetailsData.book_id && growthbook.ready && !userPednding && showSecondaryReceiptActions && !ticketReceipt && (
            <div className="p-5">
              {showConsultSupportFallback && (
                <div className="flex flex-col gap-2">
                  <Fragment
                    name="ReceiptActionButtons"
                    props={{
                      bookDetailsData: {
                        ...bookDetailsData,
                        doctor: { ...bookDetailsData.doctor, display_name: doctorName },
                        selected_online_visit_channel: {
                          ...bookDetailsData?.selected_online_visit_channel,
                          channel_link: decodeURIComponent(
                            bookDetailsData?.selected_online_visit_channel?.channel_link.replace(
                              'https://www.paziresh24.com/send-event-handler?openInBrowser=1&url=',
                              '',
                            ),
                          ),
                        },
                      },
                      specialities: [],
                      currentUserId: user.id,
                      hideCancel: replacePlasmicCancel,
                    }}
                    variants={{
                      type: 'visitOnline',
                    }}
                  />
                  {showAppCancelForOnlineVisit && (
                    <Button block variant="secondary" theme="error" icon={<TrashIcon />} onClick={handleRemoveBookClick}>
                      لغو نوبت
                    </Button>
                  )}
                  <Button block size="sm" variant="secondary" onClick={handleOnlineVisitSupportClick}>
                    پشتیبانی
                  </Button>
                </div>
              )}
              {showOptionalButton && !ticketReceipt && (
                <>
                  {getReceiptDetails.isSuccess ? (
                    <div className="flex flex-col space-y-3">
                      <div className="flex space-s-3">
                        <Button block variant="secondary" onClick={pdfGenerator} disabled={isPdfGenerating}>
                          {isPdfGenerating ? 'در حال آماده‌سازی...' : 'دانلود رسید نوبت'}
                        </Button>
                      </div>
                      <div className="flex space-s-3">
                        <Button block variant="secondary" onClick={handleMyTrunButtonAction}>
                          نوبت های من
                        </Button>
                        <Button block variant="secondary" theme="error" icon={<TrashIcon />} onClick={handleRemoveBookClick}>
                          لغو نوبت
                        </Button>
                      </div>
                      <Button block variant="secondary" onClick={() => centerMap(bookDetailsData.center?.location)}>
                        مشاهده در نقشه و مسیریابی
                      </Button>
                    </div>
                  ) : (
                    <ReceiptButtonLoading />
                  )}
                </>
              )}
              {turnStatus.requestedTurn && (
                <div className="flex flex-col space-y-3">
                  <Button block variant="secondary" onClick={handleMyTrunButtonAction}>
                    درخواست‌های من
                  </Button>
                  {!turnStatus.deletedTurn && (
                    <Button block variant="secondary" theme="error" icon={<TrashIcon />} onClick={handleRemoveBookClick}>
                      لغو درخواست
                    </Button>
                  )}
                </div>
              )}
              {/* {centerType === 'consult' && !shouldUsePlasmicActionButtons && (
                <div className="grid gap-2">
                  {!!bookDetailsData && !turnStatus.deletedTurn && possibilityBeingVisited && (
                    <div className="flex flex-col gap-2 md:flex-row md:justify-between md:gap-2">
                      <MessengerButton
                        channel={
                          bookDetailsData.selected_online_visit_channel?.type
                            ? bookDetailsData?.selected_online_visit_channel
                            : bookDetailsData?.doctor?.online_visit_channels?.filter(
                                (item: any) => !(item.type as string).endsWith('_number'),
                              )[0]
                        }
                      />
                      {bookDetailsData.doctor.online_visit_channels?.some(
                        (channel: { type: string }) => channel.type === 'secure_call',
                      ) && <SecureCallButton bookId={bookDetailsData.book_id} extraAction={handleSafeCallAction} />}
                    </div>
                  )}

                  {isShowRemoveButtonForOnlineVisit && (
                    <Button block variant="secondary" theme="error" icon={<TrashIcon />} onClick={handleRemoveBookClick}>
                      {turnStatus.visitedTurn ? 'استرداد وجه' : 'لغو نوبت'}
                    </Button>
                  )}

                  {!!bookDetailsData &&
                    !turnStatus.deletedTurn &&
                    possibilityBeingVisited &&
                    bookDetailsData?.current_time > moment(bookDetailsData.book_time * 1000).unix() && (
                      <>
                        <Divider />
                        <div className="relative flex flex-col space-y-2">
                          <Button
                            size="sm"
                            className="text-orange-600 border-orange-300 hover:bg-orange-50"
                            block
                            variant="secondary"
                            onClick={handleOpenWaitingTimeFollowUpModal}
                            disabled={
                              bookDetailsData?.current_time <
                              moment(bookDetailsData.book_time * 1000)
                                .add(1, 'hour')
                                .unix()
                            }
                          >
                            پیگیری تاخیر پزشک
                            {bookDetailsData?.current_time <
                              moment(bookDetailsData.book_time * 1000)
                                .add(1, 'hour')
                                .unix() && (
                              <Chips>
                                <Timer
                                  defaultTime={formattedDuration}
                                  target={
                                    moment(bookDetailsData.book_time * 1000)
                                      .add(1, 'hour')
                                      .unix() - bookDetailsData?.current_time
                                  }
                                  className="!text-slate-800 font-medium"
                                />
                              </Chips>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            className="border-slate-300 text-slate-500 hover:bg-slate-50"
                            block
                            variant="secondary"
                            onClick={() => {
                              splunkInstance('doctor-profile').sendEvent({
                                group: 'support-receipt',
                                type: 'request-support-book',
                                event: {
                                  doctor_id: bookDetailsData?.doctor?.id,
                                  slug: bookDetailsData?.doctor?.slug,
                                  server_id: bookDetailsData?.doctor?.server_id,
                                  doctor_name: doctorName,
                                  book_id: bookDetailsData.book_id,
                                  reference_code: bookDetailsData.reference_code,
                                  book_date: bookDetailsData.book_time_strings,
                                },
                              });
                              location.assign(
                                `https://support.paziresh24.com/ticketbyturn/?book-id=${bookDetailsData.book_id}&pincode=${
                                  (pincode as string) ?? (user.id && md5(user.id))
                                }`,
                              );
                            }}
                          >
                            درخواست پشتیبانی این نوبت
                          </Button>
                        </div>
                      </>
                    )}
                </div>
              )} */}
            </div>
          )}
          {(!bookDetailsData.book_id || !growthbook.ready || userPednding) && (
            <div className="p-5">
              <ReceiptButtonLoading />
            </div>
          )}
        </div>
        <div className={classNames('w-full p-3 mb-2 bg-white md:rounded-lg shadow-card md:mb-0 md:basis-2/6 ', { hidden: ticketReceipt })}>
          <DoctorInfo
            className="p-4 rounded-lg bg-slate-100"
            avatar={receiptDoctorAvatar}
            fullName={doctorName}
            expertise={bookDetailsData.doctor?.display_expertise}
            isLoading={
              getReceiptDetails.isLoading ||
              (!!bookId &&
                typeof bookId === 'string' &&
                isReceiptAppointmentDoctorForPicFetching &&
                receiptAppointmentDoctorForPic === undefined)
            }
          />
        </div>
        {centerId === CENTERS.CONSULT && !isSimpleOnlineVisitCancel ? (
          <OnlineVisitCancelModal
            modalProps={removeModalProps}
            title={turnStatus.notVisitedTurn ? 'لغو نوبت ویزیت آنلاین' : 'لطفا دلیل درخواست استرداد وجه را انتخاب کنید'}
            confirmLabel={turnStatus.requestedTurn ? 'لغو درخواست' : 'لغو نوبت'}
            selectedReason={reasonDeleteTurn}
            onReasonChange={setReasonDeleteTurn}
            onConfirm={handleRemoveBookTurn}
            onBookInPerson={canShowBookInPersonBanner ? handleBookInPerson : undefined}
            reasons={onlineVisitCancelReasons}
            isLoading={removeBookApi.isLoading || refundChoice.isLoading || policyLoading}
            isBookInPersonLoading={isBookInPersonLoading}
            showInPersonBanner={canShowBookInPersonBanner}
          >
            <RefundDestinationChoice choice={refundChoice} />
            {!refundChoice.showChoice && bookDetailsData?.doctor?.server_id != 1 && getCancellationPolicyStatus.data?.data?.is_paid && (
              <Alert severity="warning" className="mb-4 flex items-center gap-3 p-3">
                <WarningIcon className="w-5" />
                <Text fontSize="sm" fontWeight="medium">
                  {getCancellationPolicyStatus.data?.data?.refundable
                    ? 'وجه پرداختی شما پس از لغو نوبت مسترد می‌شود؛ زمان واریز به بانک شما بستگی دارد.'
                    : 'با توجه به قوانین استرداد مرکز، وجه پرداختی شما مسترد نخواهد شد.'}
                </Text>
              </Alert>
            )}
          </OnlineVisitCancelModal>
        ) : (
          // ویزیت آنلاین با فلگ refund-destination-choice هم از همین دیالوگ ساده می‌گذرد (isSimpleOnlineVisitCancel)؛
          // بخش انتخاب مقصد استرداد (RefundDestinationChoice) را در هر تغییری در این دیالوگ نگه دارید.
          ticketReceipt && !turnStatus.requestedTurn ? (
            // redesigned receipt (preview, or the live rollout): the same cancel flow, told in one minimal sheet
            <Modal name="receipt-1" noHeader {...removeModalProps}>
              <ReceiptCancelSheet
                info={receiptCancelInfo}
                avatar={redesignDoctorAvatar}
                // the money only where today's dialog tells it (server_id ≠ 1)
                policy={redesignCancelPolicy(bookDetailsData?.doctor?.server_id, !!policyLoading, getCancellationPolicyStatus.data?.data)}
                hideMoney={refundChoice.showChoice}
                loading={removeBookApi.isLoading || refundChoice.isLoading || policyLoading}
                onConfirm={handleRemoveBookTurn}
                onClose={handleCloseRemoveModal}
              >
                <RefundDestinationChoice choice={refundChoice} />
              </ReceiptCancelSheet>
            </Modal>
          ) : (
          <Modal name="receipt-1"
            title={
              turnStatus.requestedTurn
                ? 'آیا از لغو درخواست اطمینان دارید؟'
                : isSimpleOnlineVisitCancel
                ? 'آیا از لغو نوبت مطمئن هستید؟'
                : 'آیا از لغو نوبت اطمینان دارید؟'
            }
            {...removeModalProps}
          >
            <RefundDestinationChoice choice={refundChoice} />
            {!refundChoice.showChoice && bookDetailsData?.doctor?.server_id != 1 && getCancellationPolicyStatus.data?.data?.is_paid && (
              <Alert severity="warning" className="mb-4 flex items-center gap-3 p-3">
                <WarningIcon className="w-5" />
                <Text fontSize="sm" fontWeight="medium">
                  {getCancellationPolicyStatus.data?.data?.refundable
                    ? 'وجه پرداختی شما پس از لغو نوبت مسترد می‌شود؛ زمان واریز به بانک شما بستگی دارد.'
                    : 'با توجه به قوانین استرداد مرکز، وجه پرداختی شما مسترد نخواهد شد.'}
                </Text>
              </Alert>
            )}
            <div className="flex space-s-2">
              <Button
                theme="error"
                block
                onClick={handleRemoveBookTurn}
                loading={removeBookApi.isLoading || refundChoice.isLoading || policyLoading}
              >
                {turnStatus.requestedTurn ? 'لغو درخواست' : 'لغو نوبت'}
              </Button>
              <Button theme="error" variant="secondary" block onClick={handleCloseRemoveModal}>
                انصراف
              </Button>
            </div>
          </Modal>
          )
        )}
        <WrongDoctorCancelSuccessModal
          modalProps={wrongDoctorSuccessModalProps}
          doctorSlug={bookDetailsData?.doctor?.slug ?? resolvedDoctorSlug ?? ''}
          expertiseName={bookDetailsData?.doctor?.display_expertise}
        />
        <Modal name="receipt-2" title="احتمال معطلی بیش از یک ساعت!" {...waitingTimeModalProps}>
          <div className="flex flex-col space-y-3">
            <Text fontWeight="medium">نوبت شما ثبت شد ولی با توجه به گزارش کاربران، احتمال معطلی بیش از یک ساعت در مرکز وجود دارد.</Text>
            <Button block onClick={() => handleCloseWaitingTimeModal()}>
              مشاهده رسید نوبت
            </Button>
          </div>
        </Modal>
        <Modal name="receipt-3" {...waitingTimeFollowUpModalProps} title="پیگیری تاخیر پزشک">
          <form
            method="post"
            onSubmit={() => {
              splunkInstance('doctor-profile').sendEvent({
                group: 'support-receipt',
                type: 'follow-doctor-delay',
                event: {
                  doctor_id: bookDetailsData?.doctor?.id,
                  slug: bookDetailsData?.doctor?.slug,
                  server_id: bookDetailsData?.doctor?.server_id,
                  doctor_name: doctorName,
                  book_id: bookDetailsData.book_id,
                  reference_code: bookDetailsData.reference_code,
                  book_date: bookDetailsData.book_time_strings,
                },
              });
              setIsWattingTimeFollowUpLoadingButton(true);
            }}
            action={`${publicRuntimeConfig.API_GATEWAY_BASE_URL}/v1/support/doctordelayfollowup`}
            className="flex flex-col space-y-3"
          >
            <Alert severity="warning" className="p-2">
              <Text fontWeight="medium" fontSize="sm" className="text-orange-700">
                با ارسال این فرم شما تایید می کنید که در زمان مقرر در پیامرسان انتخاب شده به پزشک پیام ارسال کرده اید و هنوز پاسخی دریافت
                نکرده اید.
              </Text>
            </Alert>
            <input name="book-id" value={bookDetailsData.book_id} type="hidden" />
            <input name="pincode" value={(pincode as string) ?? (user.id && md5(user.id))} type="hidden" />
            <TextField name="description" label="توضیحات" multiLine className="h-28" />
            <Button type="submit" loading={isWattingTimeFollowUpLoadingButton}>
              ارسال درخواست پیگیری
            </Button>
          </form>
        </Modal>
        <Modal name="receipt-4" title={rateAppModalInfo?.modal_title} {...rateAppModal}>
          <div className="flex flex-col items-center space-y-3">
            <SuccessIcon className="text-green-600" />
            <Text fontWeight="bold" className="text-green-600">
              {rateAppModalInfo?.title}
            </Text>
            <Text className="text-center" fontSize="sm" fontWeight="medium">
              {rateAppModalInfo?.description?.replace('{appDownloadSource}', appDownloadSource || '')}
            </Text>
            <Button block onClick={handleRedirectToStore}>
              {rateAppModalInfo?.button_rate_app_text}
            </Button>
            <Button variant="secondary" className="" block onClick={handleCloseRateAppModal}>
              {rateAppModalInfo?.button_show_receipt_text}
            </Button>
          </div>
        </Modal>
      <NotificationPermissionModal isOpen={notifShowModal} onClose={closeNotifModal} />
        {widgetApp && (
          <>
            <HamdastAppModal
              {...widgetModalProps}
              onClose={handleOpenClosePromptWidgetModal}
              noHeader
              noLine
            >
              <AppFrame
                dontShowNotification
                appKey={widgetApp}
                params={['flows', 'ONLINE_VISIT_CHANNEL_BUTTON']}
                queries={{ medical_center_id: centerId, appointment_id: bookId, doctor_user_id: widgetDoctorUserId }}
                reportOpenSignal={reportOpenSignal}
                onReportSubmit={() => {
                  handleCloseClosePromptWidgetModal();
                  handleCloseWidgetModal();
                }}
                onHamdastClose={handleCloseWidgetModal}
              />
            </HamdastAppModal>
            <Modal name="receipt-5" {...closePromptWidgetModalProps} noHeader>
              <div className='flex flex-col gap-3'>
                <span>
                  من دستیار پزشک هستم؛
                </span>
                <span className='font-medium'>
                  برای تشخیص و درمان بهتر، لطفاً این بخش را تکمیل کنید تا شرح حال شما مستقیماً برای پزشک ارسال شود.
                </span>

                <Button onClick={closePromptWidgetModalProps.onClose}>به سوالات می‌خواهم پاسخ بدهم</Button>
                <Divider />
                <Button
                  variant='text'
                  size='sm'
                  onClick={() => {
                    handleCloseClosePromptWidgetModal();
                    setReportOpenSignal(signal => signal + 1);
                  }}
                >
                  آیا مشکلی برای تکمیل شرح حال وجود دارد؟
                </Button>
              </div>
            </Modal>
          </>
        )}
      </div>
    </>
  );
};

const ReceiptButtonLoading = () => {
  return (
    <>
      <div className="flex items-center justify-between">
        <Skeleton w="49%" h="2.8rem" rounded="lg" />
        <Skeleton w="49%" h="2.8rem" rounded="lg" />
      </div>
      <div className="flex justify-between items-center !mt-3">
        <Skeleton w="49%" h="2.8rem" rounded="lg" />
        <Skeleton w="49%" h="2.8rem" rounded="lg" />
      </div>
      <div className="!mt-3">
        <Skeleton w="100%" h="2.8rem" rounded="lg" />
      </div>
    </>
  );
};

Receipt.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter shouldShowPromoteApp={false} {...page.props.config} showFooter={false}>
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

export default Receipt;
