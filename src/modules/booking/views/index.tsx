import { onlineVisitFactorUrl } from '@/common/utils/onlineVisitFactorUrl';
import haptic from '@/common/utils/haptics';
import isEmpty from 'lodash/isEmpty';
import { toast } from 'react-hot-toast';

// Apis
import { useBookRequest } from '@/common/apis/services/booking/bookRequest';

// Hooks
import { useFeatureIsOn, useFeatureValue } from '@growthbook/growthbook-react';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { uniqMessengers } from '../functions/uniqMessengers';
import { useBookingProfileData } from '../hooks/useBookingProfileData';

// Components
import Autocomplete from '@/common/components/atom/autocomplete';
import Button from '@/common/components/atom/button';
import Divider from '@/common/components/atom/divider';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import TextField from '@/common/components/atom/textField';
import InfoIcon from '@/common/components/icons/info';
import InputMask from 'react-input-mask';
import UniversityInPersonSuggestion from '@/modules/samanBooking/universityInPerson/UniversityInPersonSuggestion';
import { universityCity, universityContext, universityContextOfCenter } from '@/modules/samanBooking/universityInPerson/rank';
import Recommend from '../components/recommend';
import { getDemandLine, getLocalPrivateSpecialistsConfig } from '@/modules/samanBooking/localPrivateSpecialists/config';
import {
  LocalPrivateSpecialistsList,
  LocalPrivateSpecialistsRecommend,
} from '@/modules/samanBooking/localPrivateSpecialists/LocalPrivateSpecialists';
import BookingErrorInline from '@/modules/samanBooking/localPrivateSpecialists/BookingErrorInline';
import DemandLine from '@/modules/samanBooking/localPrivateSpecialists/DemandLine';

// Booking Steps
import Wrapper from '../components/wrapper';
import SelectCenter from './selectCenter';
import SelectService from './selectService';
import SelectTimeWrapper from './selectTime/wrapper';
import SelectUserWrapper from './selectUser/wrapper';
import TurnRequest, { TurnRequestInformation } from './turnRequest/turnRequest';

// Analytics
import { sendGaEvent } from '@/common/services/sendGaEvent';
import { sendBookEvent } from '../events/book';
import { sendSelectCenterEvent } from '../events/selectCenter';
import { sendSelectServiceEvent } from '../events/selectService';
import { sendFirstFreeTimeEvent, sendOtherFreeTimeEvent } from '../events/selectTime';
import { reformattedDoctorInfoForEvent } from '../functions/reformattedDoctorInfoForEvent';

// Constants
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import { CENTERS } from '@/common/types/centers';
import { bookingInsurance, previewOpensFactor } from '@/modules/visitPricePreview/visitPricePreview';
import { getRealService, insToCoverage, setRealService, useVisitFeeV2On } from '@/modules/visitFeeV2/realPrice';
import { markJustBooked } from '@/modules/visitPricePreview/receiptRedesign';
import {
  fullRefundHours,
  loadVisitFeeV2State,
  clearVisitFeeV2Price,
  setVisitFeeV2Price,
  startVisitFeeV2,
  visitFeeV2Next,
} from '@/modules/visitFeeV2/visitFeeV2';
import { MMDP24_BALE_URL, shouldShowMmdpClinicSupport } from '../utils/mmdpClinicSupport';

// Global Store
import { UserInfo, useUserInfoStore } from '@/modules/login/store/userInfo';

// Types
import { useGetNationalCodeConfirmation } from '@/common/apis/services/booking/getNationalCodeConfirmation';
import { useInquiryIdentityInformation } from '@/common/apis/services/booking/inquiryIdentityInformation';
import { useUnsuspend } from '@/common/apis/services/booking/unsuspend';
import { useSearch } from '@/common/apis/services/search/search';
import Alert from '@/common/components/atom/alert';
import Loading from '@/common/components/atom/loading';
import { FakeData } from '@/common/constants/fakeData';
import useApplication from '@/common/hooks/useApplication';
import useCustomize from '@/common/hooks/useCustomize';
import useModal from '@/common/hooks/useModal';
import { splunkInstance } from '@/common/services/splunk';
import classNames from '@/common/utils/classNames';
import { convertNumberToStringGender } from '@/common/utils/convertNumberToStringGender';
import SearchCard from '@/modules/search/components/card/card';
import { doctorSlugFromSearchHit, useRaviCardRate } from '@/modules/profile/hooks/useDoctorRateDetails';
import { useSearchRouting } from '@/modules/search/hooks/useSearchRouting';
import { getErrorMessage } from '@/common/utils/errorHandler';
import moment from 'jalali-moment';
import random from 'lodash/random';
import { defaultMessengers } from '../constants/defaultMessengers';
import { reformattedCentersProperty } from '../functions/reformattedCentersProperty';
import { reformattedServicesProperty } from '../functions/reformattedServicesProperty';
import {
  getScopedInPersonAvailability,
  isCenterBookingAvailable,
  mapSamanAvailabilityToCenters,
} from '../functions/mapSamanAvailabilityToCenters';
import { mergeBookableCentersFromDoctorCenters } from '../functions/mergeBookableCentersFromDoctorCenters';
import { isInvalidProfileServiceId, mapDoctorCenterServices, resolveBookableServiceId } from '../functions/mapDoctorCenterServices';
import { useSamanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import { useSamanCenterBookingSettings } from '@/common/apis/services/booking/samanCenterBookingSettings';
import { useDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import { getDoctorCenters } from '@/common/apis/services/doctor/getDoctorCenters';
import { isBookingInsuranceEnabled, useCenterInsurances } from '@/common/apis/services/doctor/getCenterInsurances';
import { useDoctorCenterDescriptions } from '@/common/apis/services/doctor/getDoctorCenterDescriptions';
import { useDoctorOnlineChannels } from '@/common/apis/services/doctor/getDoctorOnlineChannels';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { useQuery } from '@tanstack/react-query';
import useBooking from '../hooks/booking';
import useFirstFreeTime from '../hooks/selectTime/useFirstFreeTime';
import { Center } from '../types/selectCenter';
import { Service } from '../types/selectService';
import { growthbook } from 'src/pages/_app';
import getConfig from 'next/config';
import { template, templateSettings } from 'lodash';
import { useGetServices } from '@/common/apis/services/profile/services';
import { toastActionble } from '@/common/utils/toastActionble';
import useResponsive from '@/common/hooks/useResponsive';
import { bookRequestAvailability } from '@/common/apis/services/booking/bookRequestAvailability';
import { useBookingAddon } from '../hooks/useBookingAddon';
import { BookingAddonModal } from '../components/bookingAddonModal';
import { clearUxIssueContext, setUxIssueContext } from '@/common/services/rum/uxIssue';
import { isDabbehRolloutSlug } from '@/modules/dabbeh/rollout';
import { isPsychologistProfile } from '@/modules/profile/utils/psychologistWording';
import { serverNow } from '@/modules/dabbeh/functions/serverClock';
import dynamic from 'next/dynamic';
import { useBookingOpeningFlag, useBookingOpeningQueueFlag } from '../functions/bookingOpeningFlag';
import { letOpeningCentersInEarly, tehranWaitDay } from '../functions/openingQueue';
import { useOpeningQueue } from '../hooks/useOpeningQueue';
import { useBookingOpeningFlow } from '../hooks/useBookingOpeningFlow';
import { leaveFullDoctor } from '../utils/fromSearchCard';

// opening countdown (flag `booking-opening-countdown`): only flagged doctors' pages ever load these
const BookingOpeningPanel = dynamic(() => import('../components/bookingOpening/bookingOpeningPanel'), { ssr: false });
const OpeningNotice = dynamic(() => import('../components/bookingOpening/openingNotice'), { ssr: false });
const OpeningQueuePanel = dynamic(() => import('../components/openingQueue/openingQueuePanel'), { ssr: false });
/** how long the in-person time step waits for GrowthBook's features on a direct link, at most (see flagsPending) */
const FLAGS_WAIT_MS = 2500;
interface BookingStepsProps {
  slug: string;
  defaultStep?: SELECT_CENTER | SELECT_SERVICES | SELECT_TIME | SELECT_USER | BOOK_REQUEST;
  className?: string;
}

type SELECT_CENTER = {
  step: 'SELECT_CENTER';
  payload: Partial<Payloads>;
};
type SELECT_SERVICES = {
  step: 'SELECT_SERVICES';
  payload: Pick<Payloads, 'centerId'>;
};
type SELECT_TIME = {
  step: 'SELECT_TIME';
  payload: Pick<Payloads, 'centerId' | 'serviceId'>;
};
type SELECT_USER = {
  step: 'SELECT_USER';
  payload: Pick<Payloads, 'centerId' | 'serviceId' | 'timeId'>;
};

type BOOK_REQUEST = {
  step: 'BOOK_REQUEST';
  payload: Pick<Payloads, 'centerId' | 'serviceId' | 'timeId'>;
};

type Payloads = {
  centerId: string;
  serviceId: string;
  timeId: string;
};
templateSettings.interpolate = /{{([\s\S]+?)}}/g;

export type Step = 'SELECT_CENTER' | 'SELECT_SERVICES' | 'SELECT_TIME' | 'SELECT_USER' | 'BOOK_REQUEST';

const BookingSteps = (props: BookingStepsProps) => {
  const router = useRouter();
  const { customize } = useCustomize();
  const isApplication = useApplication();
  const { slug, defaultStep, className } = props;
  const { isMobile } = useResponsive();
  const { data, profile, isLoading } = useBookingProfileData(slug, {
    enabled: !!slug,
  });
  const centers = profile?.centers ?? (data && 'data' in data ? data.data?.centers : undefined);
  const samanAvailability = useSamanDoctorAvailabilityStatus(slug, {
    enabled: !!slug,
  });
  // «صف باز شدن نوبت‌ها» (functions/openingQueue): off = this page behaves exactly as before
  const queueFlagOn = useBookingOpeningQueueFlag(slug);
  // A direct link (one shared in a Telegram group at 8:00) opens this page before GrowthBook has its features: the queue
  // flag reads off for that moment, the normal time step asked getFreeTurn (a five-minute hold on a turn the queue gives)
  // and its «نوبت خالی موجود نیست» sheet stayed over the queue (usability test 2026-11-16). Until the features are in,
  // at most FLAGS_WAIT_MS, the in-person time step waits and a center Saman calls closed is not dropped.
  const [flagsWaitOver, setFlagsWaitOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setFlagsWaitOver(true), FLAGS_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const growthbookConfigured = !!getConfig()?.publicRuntimeConfig?.GROWTHBOOK_CLIENT_KEY;
  const flagsPending = growthbookConfigured && !growthbook?.ready && !flagsWaitOver;
  // «شمارش معکوس باز شدن نوبت‌ها» (functions/bookingOpeningFlag): off = this page behaves exactly as before.
  // The queue replaces it where both are on.
  const countdownFlagOn = useBookingOpeningFlag(slug);
  const openingOn = countdownFlagOn && !queueFlagOn;
  const doctorCentersQuery = useQuery([ServerStateKeysEnum.DoctorCenters, slug], () => getDoctorCenters(slug), {
    enabled: !!slug,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const enrichedCenters = useMemo(() => {
    if (!centers) return centers;
    let list = samanAvailability.data ? mapSamanAvailabilityToCenters(centers, samanAvailability.data) : centers;

    // getDoctorCenters already returns only centers with has_bookable_services === true.
    // Allowlist profile centers and add bookable centers missing from full-profile (e.g. online 5532).
    if (doctorCentersQuery.isSuccess && Array.isArray(doctorCentersQuery.data) && doctorCentersQuery.data.length > 0) {
      list = mergeBookableCentersFromDoctorCenters(list, doctorCentersQuery.data);
    }

    return list;
  }, [centers, samanAvailability.data, doctorCentersQuery.data, doctorCentersQuery.isSuccess]);
  const [center, setCenter] = useState<any>();
  const [service, setService] = useState<any>();
  const [user, setUser] = useState<any>({});
  const defaultCenterHydratedRef = useRef<string | null>(null);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const bookEvent = useFeatureValue<{
    destination?: string;
    enable_online_visit?: string;
    skip_call_booking?: string;
  }>('events::book', {});
  const [timeId, setTimeId] = useState('');
  const [selectedTime, setSelectedTime] = useState(0);
  const bookRequest = useBookRequest();
  const getTurnTimeout = useRef<any>();
  const messengers = useFeatureValue<any>('channeldescription', defaultMessengers);
  const shouldUseInquiryIdentityInformation = useFeatureValue<{ ids: string[] }>('booking:inquiry-identity-information|center-list', {
    ids: [],
  });
  const onlineVisitDoctorList = useFeatureValue<{ slugs: string[] }>('booking:online-visit-recommend-modal', {
    slugs: [],
  });
  // Per-profile override (config.ts): the «full» modal lists same-city private specialists instead.
  const localSpecialistsConfig = getLocalPrivateSpecialistsConfig(slug);
  // University doctor (owner 2026-11-18): the «نوبت پر شده» modal and the queue's «not booked» end suggest
  // in-person doctors of the same center, then the same university, bookable now — never online visit or
  // doctors outside the university; on paziresh24.com and on the university's own site alike.
  const universityCtx = useMemo(
    () =>
      localSpecialistsConfig
        ? null
        : universityContextOfCenter(center?.id, customize?.partnerKey) ?? universityContext(enrichedCenters, customize?.partnerKey),
    [localSpecialistsConfig, center?.id, customize?.partnerKey, enrichedCenters],
  );
  const universitySuggestion = (placement: 'booking-full' | 'booking-queue', plain: { title: string; subtitle?: string }) =>
    universityCtx && profile ? (
      <UniversityInPersonSuggestion
        // a new center (another university or center) is a new list: fresh batches and its own view/empty event
        key={`${universityCtx.university}:${universityCtx.centerIds.join(',')}`}
        context={universityCtx}
        expertises={{ expertises: profile.expertises }}
        ownSlug={slug}
        ownName={profile.display_name}
        citySlug={universityCity(enrichedCenters, universityCtx) ?? profile.city_en_slug}
        placement={placement}
        plain={plain}
      />
    ) : null;
  const shouldShowOnlineVistRecommendModal =
    !localSpecialistsConfig && !universityCtx && onlineVisitDoctorList?.slugs?.includes?.(profile?.slug);

  const shouldShowMessengers = false;

  const {
    handleOpen: handleOpenTurnTimeOutModal,
    handleClose: handleCloseTurnTimeOutModal,
    modalProps: turnTimeOutModalProps,
  } = useModal();
  const { handleOpen: handleOpenInsuranceModal, modalProps: insuranceModalProps } = useModal();
  const { handleOpen: handleOpenRecommendModal, handleClose: handleCloseRecommendModal, modalProps: recommendModalProps } = useModal();
  const { handleOpen: handleOpenErrorModal, handleClose: handleCloseErrorModal, modalProps: errorModalProps } = useModal();
  const [errorModalMetaData, setErrorModalMetaData] = useState<any>({});
  const { handleOpen: handleOpenBirthDateModal, handleClose: handleCloseBirthDateModal, modalProps: birthDateModalProps } = useModal();
  const birthDateInputValue = useRef<any>(null);
  const [insuranceName, setInsuranceName] = useState('');
  const [firstFreeTimeErrorText, setFirstFreeTimeErrorText] = useState('');
  // config.inlineOnBookingError: the getFreeTurn error shown in the page (no bottom sheet).
  const [inlineFreeTurnError, setInlineFreeTurnError] = useState<{ message: string; status?: number } | null>(null);
  // config.inlineOnBookingError: no in-person center bookable now → the suggestion under the closed centers too.
  const showInlineClosedSuggestion =
    !!localSpecialistsConfig?.inlineOnBookingError &&
    !customize?.partnerKey &&
    !!samanAvailability.data &&
    !!enrichedCenters?.length &&
    !getScopedInPersonAvailability(enrichedCenters, samanAvailability.data).bookingAvailable;
  /** Clinic freeturn-error support — allowlisted doctors only, never consult/online. */
  // موقتاً برای همه پزشکان غیرفعال شد؛ فقط دکتر طاهری (config.inlineOnBookingError) روشن است — owner 2026-10-29.
  // برای فعال‌سازی دوباره برای همه: const showMmdpClinicSupport = shouldShowMmdpClinicSupport(slug, center?.id);
  const showMmdpClinicSupport = !!localSpecialistsConfig?.inlineOnBookingError && shouldShowMmdpClinicSupport(slug, center?.id);
  const mmdpClinicSupportLink = showMmdpClinicSupport ? (
    <a
      href={MMDP24_BALE_URL}
      target="_blank"
      rel="noopener noreferrer"
      dir="rtl"
      className="block w-full py-1 text-center text-xs leading-relaxed no-underline text-slate-500"
    >
      پشتیبانی نوبت دهی در بله و تلگرام:{' '}
      <span dir="ltr" className="inline-block font-semibold text-sky-600" style={{ direction: 'ltr', unicodeBidi: 'bidi-override' }}>
        @MMDP24
      </span>
    </a>
  ) : null;
  const { handleBook, isLoading: bookLoading } = useBooking();
  const visitFeeV2Busy = useRef(false);
  // «آزادسازی حق ویزیت» برای همهٔ بیماران، هر مطب با کلیدِ rolloutِ لوتولی (realPrice.ts: visitFeeV2Decision):
  // rollout=true + خدمتِ قیمت‌دار در همین مطب + نوبتِ حضوری (نه 5532). نبودِ کلید، شکستِ لوتولی یا هر حالتِ دیگر ⇒ مسیرِ امروز.
  const visitFeeV2On = useVisitFeeV2On(slug, profile?.id, profile?.server_id ?? center?.server_id, center, service?.id);
  useEffect(() => {
    // کارتِ مراجعه‌کننده و دکمهٔ «ادامه» مبلغِ همین مطب و خدمت را نشان دهند (مطبِ بی rollout ⇒ هیچ قیمتِ واقعی)
    if (!slug || !center?.id) return;
    setRealService(slug, service?.id, visitFeeV2On ? center.user_center_id : '');
    if (visitFeeV2On) clearVisitFeeV2Price(slug);
  }, [visitFeeV2On, slug, center?.id, center?.user_center_id, service?.id]);
  const [visitFeeV2Loading, setVisitFeeV2Loading] = useState(false);
  const getNationalCodeConfirmation = useGetNationalCodeConfirmation();
  const inquiryIdentityInformation = useInquiryIdentityInformation();
  const unsuspend = useUnsuspend();
  const { changeRoute } = useSearchRouting();
  const getFirstFreeTime = useFirstFreeTime({
    enabled: false,
    centerId: center?.id,
    serviceId: service?.id,
    serverId: center?.server_id || '',
    userCenterId: service?.user_center_id || center?.user_center_id,
  });
  const searchData = useSearch(
    {
      route: decodeURIComponent(`ir/${profile?.expertises?.[0]?.expertise_groups?.[0]?.en_slug}`),
      query: {
        turn_type: 'consult',
      },
    },
    {
      enabled: recommendModalProps.isOpen && shouldShowOnlineVistRecommendModal,
    },
  );
  const substituteDoctor = useMemo(() => searchData.data?.search?.result?.[random(0, 2)] ?? {}, [searchData.data]);
  const raviRate = useRaviCardRate(doctorSlugFromSearchHit(substituteDoctor));
  const [step, setStep] = useState<Step>(defaultStep?.step ?? 'SELECT_CENTER');
  // queue flag on, in-person time step: while the queue service says this center's opening is on, the time step
  // is the queue (no getFreeTurn at all); otherwise, and when the service cannot be reached, the normal path
  const openingQueue = useOpeningQueue({
    enabled: queueFlagOn && step === 'SELECT_TIME' && !!center?.id && center.id !== CENTERS.CONSULT,
    centerId: center?.id,
    serviceId: service?.id,
    userCenterId: service?.user_center_id ?? center?.user_center_id,
    serverId: center?.server_id,
  });
  const queueMode = openingQueue.holdsTimeStep;
  // an entry that ended without a turn is shown where else to go, the way the «نوبت پر شده» modal does
  const queueRecommendGroup = profile?.expertises?.[0]?.expertise_groups?.[0]?.name;
  // the wait is named by its day («تا فردا», «تا شنبهٔ هفتهٔ بعد»): the next opening's, when the service gave one
  const queueNextOpening = Date.parse(openingQueue.ticket?.next_opening ?? openingQueue.window?.next_opening ?? '');
  const queueWaitDay = Number.isFinite(queueNextOpening) ? tehranWaitDay(queueNextOpening, serverNow()) : null;
  const queueRecommend =
    openingQueue.phase === 'not_booked' && profile && (universityCtx || !customize?.partnerKey) ? (
      universityCtx ? (
        universitySuggestion('booking-queue', {
          title: `نمی‌خواهید تا ${queueWaitDay ?? 'نوبت‌دهی بعدی'} صبر کنید؟`,
          subtitle: 'این پزشکان همین حالا در همین مرکز یا دانشگاه نوبت حضوری دارند.',
        })
      ) : localSpecialistsConfig ? (
        <LocalPrivateSpecialistsRecommend config={localSpecialistsConfig} ownSlug={slug} />
      ) : (
        <div className="flex flex-col gap-3" data-testid="opening-queue-recommend">
          <div className="flex flex-col gap-1">
            <Text fontWeight="bold">{`نمی‌خواهید تا ${queueWaitDay ?? 'نوبت‌دهی بعدی'} صبر کنید؟`}</Text>
            <Text fontSize="sm" className="leading-6 text-slate-600">
              {queueRecommendGroup ? `این پزشک‌های ${queueRecommendGroup} ویزیت آنلاین دارند.` : 'این پزشک‌ها ویزیت آنلاین دارند.'}
            </Text>
          </div>
          <Recommend
            doctorId={profile.id}
            city={profile.city_en_slug}
            category={profile.expertises?.[0]?.expertise?.name}
            centerId={center?.id}
            limit={3}
          />
        </div>
      )
    ) : undefined;
  useEffect(() => setInlineFreeTurnError(null), [step, center?.id, service?.id]);
  const inPersonCenterIds = useMemo(
    () => (enrichedCenters ?? []).filter((c: any) => String(c.id) !== CENTERS.CONSULT).map((c: any) => String(c.id)),
    [enrichedCenters],
  );
  // opening countdown, flag on only: the chosen center is kept while it is closed, and at this browser's fireAt
  // the page goes to the time step by itself — SelectTimeUi then sends the one getFreeTurn
  const openingFlow = useBookingOpeningFlow({
    slug,
    enabled: openingOn,
    step,
    fallbackCenterId: inPersonCenterIds.length === 1 ? inPersonCenterIds[0] : null,
    refetchSaman: () => samanAvailability.refetch(),
    onAdvance: target => {
      const selectedCenter = enrichedCenters?.find((c: any) => c.id === target.centerId);
      if (!selectedCenter) return;
      defaultCenterHydratedRef.current = null;
      setService(undefined);
      setCenter(selectedCenter);
      if (target.serviceId) {
        handleChangeStep('SELECT_TIME', { centerId: target.centerId, serviceId: target.serviceId }, { replaceUrl: true });
      } else {
        handleChangeStep('SELECT_SERVICES', { centerId: target.centerId }, { replaceUrl: true });
      }
    },
    onBackToCountdown: () => {
      setStep('SELECT_CENTER');
      router.replace(`/booking/${slug}/`, undefined, { shallow: true });
    },
  });
  /** the timeId of the turn getFreeTurn holds, written to the URL so a reload books it instead of asking again */
  const heldTimeIdRef = useRef<string | null>(null);
  const openingInPerson = openingOn && !!center?.id && center.id !== CENTERS.CONSULT;
  // flag on: no getFreeTurn before Saman says this center is open (the center step counts down instead). Once let
  // go for this time step it stays let go: a later Saman refresh must never hide the held turn or ask again.
  const openingHoldNow =
    openingInPerson &&
    !samanAvailability.isError &&
    (!samanAvailability.data || !isCenterBookingAvailable(center.id, samanAvailability.data));
  const openingHoldKey = `${center?.id}:${service?.id}`;
  const openingHoldReleasedRef = useRef<string | null>(null);
  if (step !== 'SELECT_TIME') openingHoldReleasedRef.current = null;
  else if (!openingHoldNow && service?.id) openingHoldReleasedRef.current = openingHoldKey;
  const openingHold = openingHoldNow && openingHoldReleasedRef.current !== openingHoldKey;
  const openingCenter = openingFlow.target ? enrichedCenters?.find((c: any) => c.id === openingFlow.target?.centerId) : undefined;
  const openingCenterName = openingCenter
    ? openingCenter.center_type === 1
      ? `مطب ${profile?.display_name ?? ''}`.trim()
      : openingCenter.name
    : undefined;
  const centerBookingSettingsQuery = useSamanCenterBookingSettings(center?.id, center?.user_center_id, {
    enabled: !!center?.id && !!center?.user_center_id && step !== 'SELECT_CENTER',
  });
  const centerWithSettings = useMemo(() => {
    if (!center) return center;
    if (!centerBookingSettingsQuery.data) return center;
    return { ...center, settings: centerBookingSettingsQuery.data };
  }, [center, centerBookingSettingsQuery.data]);
  const insuranceEnabled = isBookingInsuranceEnabled(centerWithSettings?.settings?.booking_enable_insurance);
  const centerInsurancesQuery = useCenterInsurances(center?.id, {
    enabled: insuranceEnabled && step === 'SELECT_USER',
  });
  const centerDescriptionsQuery = useDoctorCenterDescriptions(slug, center?.id, {
    enabled: step === 'SELECT_USER' && !!slug && !!center?.id && center?.id !== CENTERS.CONSULT,
  });
  const isOnlineVisitSelectUser =
    step === 'SELECT_USER' && (center?.id === CENTERS.CONSULT || String(defaultStep?.payload?.centerId) === CENTERS.CONSULT);
  const onlineChannelsQuery = useDoctorOnlineChannels(slug, {
    enabled: isOnlineVisitSelectUser && !!slug,
  });
  const onlineVisitChannelTypes = onlineChannelsQuery.data ?? [];
  const doctorMessenger = uniqMessengers(onlineVisitChannelTypes, Object.keys(messengers));
  const userCenterDescription = centerDescriptionsQuery.data?.user_center_description?.trim() || '';
  const centerWithBookingData = useMemo(() => {
    if (!centerWithSettings) return centerWithSettings;
    if (!centerInsurancesQuery.data) return centerWithSettings;
    return { ...centerWithSettings, insurances: centerInsurancesQuery.data };
  }, [centerWithSettings, centerInsurancesQuery.data]);
  const { data: services } = useGetServices({ slug, center_id: center?.id }, { enabled: !!center?.id && !!service?.id });
  const checkBookRequestAvailability = useFeatureIsOn('check-book-request-availablility');

  const activeCenterId = center?.id ?? defaultStep?.payload?.centerId;
  const doctorCenterServicesQuery = useDoctorCenterServices(slug, activeCenterId, {
    enabled: !!slug && !!activeCenterId && step !== 'SELECT_CENTER',
  });

  const centerBookableServices = useMemo(() => {
    if (!center) return [];
    if (doctorCenterServicesQuery.isSuccess && doctorCenterServicesQuery.data) {
      return mapDoctorCenterServices(doctorCenterServicesQuery.data, center.user_center_id);
    }
    if (doctorCenterServicesQuery.isError) {
      return center.services ?? [];
    }
    return [];
  }, [center, doctorCenterServicesQuery.isSuccess, doctorCenterServicesQuery.isError, doctorCenterServicesQuery.data]);

  const centerServicesLoading =
    !!activeCenterId && step !== 'SELECT_CENTER' && doctorCenterServicesQuery.isLoading && !doctorCenterServicesQuery.isError;

  // What the request layer cannot know about a slow or failed booking call (see uxIssue.ts).
  useEffect(() => {
    setUxIssueContext({
      step,
      doctor_name: profile?.display_name,
      center_id: center?.id,
      user_center_id: center?.user_center_id,
      service_id: service?.id,
    });
    return clearUxIssueContext;
  }, [step, profile?.display_name, center?.id, center?.user_center_id, service?.id]);

  useEffect(() => {
    defaultCenterHydratedRef.current = null;
  }, [defaultStep?.payload?.centerId, defaultStep?.step]);

  useEffect(() => {
    if (!defaultStep?.payload?.centerId || !enrichedCenters || step === 'BOOK_REQUEST') return;

    const selectedCenter = enrichedCenters.find((c: any) => c.id === defaultStep.payload.centerId);
    if (!selectedCenter) return;
    // opening countdown: the held turn's timeId went into the URL for a reload, not to leave the time step
    if (heldTimeIdRef.current && (defaultStep.payload as Payloads)?.timeId === heldTimeIdRef.current && step === 'SELECT_TIME') return;

    setCenter(selectedCenter);

    if (defaultStep.step === 'SELECT_USER' && (defaultStep.payload as Payloads)?.timeId) {
      setTimeId((defaultStep.payload as Payloads).timeId);
    }

    if (defaultStep.step === 'SELECT_CENTER') {
      setStep('SELECT_CENTER');
      return;
    }

    setStep(defaultStep.step === 'SELECT_TIME' || defaultStep.step === 'SELECT_USER' ? defaultStep.step : 'SELECT_SERVICES');
  }, [enrichedCenters, defaultStep?.payload?.centerId, defaultStep?.step, (defaultStep?.payload as any)?.timeId]);

  useEffect(() => {
    if (!samanAvailability.data || !enrichedCenters || flagsPending) return;

    const centerId = defaultStep?.payload?.centerId ?? router.query.centerId?.toString();
    if (!centerId) return;
    // «صف ثبت نوبت» (rollout profile only): the queue holds this slot (timeId) at a center Saman reports full
    if (router.query.timeId && isDabbehRolloutSlug(slug)) return;

    const inList = enrichedCenters.some((c: any) => c.id === centerId);
    const available = isCenterBookingAvailable(centerId, samanAvailability.data);
    if (!inList || !available) {
      // opening queue (flag on): a center that is not open yet stays chosen, the time step asks the queue service
      // (without this a refresh while «در صف ثبت شدید» lost the center and landed on the center step)
      if (queueFlagOn && inList && centerId !== CENTERS.CONSULT) return;
      // opening countdown (flag on): keep the chosen center/service and count down on the center step
      if (openingOn && inList && centerId !== CENTERS.CONSULT) {
        // a held turn, or the «full» notice, stays where it is
        if (router.query.timeId || openingFlow.notice) return;
        const serviceId = router.query.serviceId?.toString();
        openingFlow.keepTarget({ centerId, serviceId: serviceId && serviceId !== '-1' ? serviceId : undefined });
        setStep('SELECT_CENTER');
        router.replace(`/booking/${slug}/`, undefined, { shallow: true });
        return;
      }
      router.replace(`/booking/${slug}/`);
    }
  }, [
    samanAvailability.data,
    enrichedCenters,
    defaultStep?.payload?.centerId,
    router.query.centerId,
    slug,
    openingOn,
    queueFlagOn,
    flagsPending,
  ]);

  useEffect(() => {
    growthbook.setAttributes({
      ...growthbook.getAttributes(),
      slug,
      center_id: center?.id,
      service_id: service?.id,
    });

    return () => {
      growthbook.setAttributes({
        ...growthbook.getAttributes(),
        slug: undefined,
        center_id: undefined,
        service_id: undefined,
      });
    };
  }, [slug, center]);

  const handleBookActionInternal = async (user: any, skipAddonCheck: boolean = false) => {
    // if (center.id === CENTERS.CONSULT && !user.messengerType && shouldShowMessengers) return toast.error('لطفا پیام رسان را انتخاب کنید.');
    const { insurance_id } = user;
    sendGaEvent({ action: 'P24DrsPage', category: 'book request button', label: 'book request button' });

    if (!skipAddonCheck) {
      const addonResult = await bookingAddon.checkAndExecuteAddon(user);
      if (addonResult === 'completed') {
        return;
      }
      if (addonResult === 'show_form') {
        return;
      }
    }

    let reserveId: string | undefined = timeId;
    let slotFrom: number | undefined = selectedTime || undefined;

    if (!reserveId) {
      const freeturnData = await getFirstFreeTime.getFirstFreeTime();
      if (!freeturnData.timeId) return toast.error(freeturnData?.message ?? 'خطا در دریافت نوبت خالی پزشک.');
      sendFirstFreeTimeEvent({
        data: {
          full_date: freeturnData?.full_date,
          status: freeturnData?.status,
          message: freeturnData?.message,
          difference_freeTurn_profile_by_real: center?.freeturn != null ? getFirstFreeTime.timeStamp! - center.freeturn : undefined,
        },
        doctorInfo: reformattedDoctorInfoForEvent({ center: { ...center, service_id: center?.server_id }, service, doctor: profile }),
      });
      reserveId = freeturnData.timeId;
      slotFrom = freeturnData.from;
    }

    // «آزادسازی حق ویزیت» (مطبی که لوتولی rollout کرده، برای همهٔ بیماران): پیش‌فاکتورِ لوتولی ⇒ نگه‌داشتِ نوبت‌دهیِ v2 ⇒ پرداختِ کتیبه.
    // تنها جایی که چیزی متعهد می‌شود همین‌جاست، بعد از انتخابِ صریحِ مطب و خدمت؛ هر مطبِ دیگر مسیرِ امروز
    if (visitFeeV2On) {
      // این مطب هرگز به /api/bookِ قدیم نمی‌رود: بی زمانِ معلوم (مثلاً بعد از reload) از نو زمان بگیرد
      if (!profile?.id || !service?.id || !slotFrom) {
        toast.error('لطفاً زمانِ نوبت را دوباره انتخاب کنید.');
        handleChangeStep('SELECT_TIME');
        return;
      }
      if (visitFeeV2Busy.current) return;
      visitFeeV2Busy.current = true;
      setVisitFeeV2Loading(true);
      const heldCode = reserveId;
      const next = await visitFeeV2Next(
        () =>
          startVisitFeeV2({
            ownerId: String(profile.id),
            serverId: String(profile.server_id ?? center.server_id ?? 1),
            center: { id: center.id, user_center_id: center.user_center_id, name: center.name, address: center.address, center_type: center.center_type },
            service: { id: service.id, alias_title: service.alias_title, duration: service.duration },
            from: slotFrom!,
            patient: { name: user?.name, family: user?.family, national_code: user?.national_code, cell: user?.cell },
            // همان بیمه‌ای که مبلغِ کنارِ «ادامه» با آن حساب شد: بیمهٔ کارتِ همین مراجعه‌کننده (استعلامِ لوتولی، یا اصلاحِ
            // دستیِ خودِ بیمار که برنده است — owner 2026-11-17)؛ خدمتِ بی‌بیمه ⇒ بی coverage. یک منبع برای هر دو: bookingInsurance
            coverage: insToCoverage(bookingInsurance(slug, user?.id)),
            doctor: { name: profile.display_name ?? undefined, slug },
            beforeReserve: heldCode
              ? () => unsuspend.mutateAsync({ center_id: center.id, server_id: String(center.server_id ?? 1), request_code: heldCode })
              : undefined,
          }),
        // پرداخت در مطب: نوبت همین حالا قطعی است؛ همان فاکتورِ «پرداخت در مطب» با دکمهٔ «ثبت نوبت»، بعد رسید
        { centerId: String(center.id), officePaid: () => getRealService(slug)?.place === 'office' },
      );
      if (next.kind === 'go') {
        haptic('success');
        if (next.held) {
          // همان فاکتورِ پیش‌نمایش، با مبلغ و شرطِ لغوِ واقعیِ پیش‌فاکتور
          const held = loadVisitFeeV2State(next.bookId);
          const payable = held?.display?.payable?.amount;
          if (slug && typeof payable === 'number')
            setVisitFeeV2Price(slug, { price_toman: Math.round(payable / 10), cancel_hours: fullRefundHours(held?.display?.cancellation_policy) });
        }
        return void router.replace(next.url);
      }
      visitFeeV2Busy.current = false;
      setVisitFeeV2Loading(false);
      if (next.kind === 'error') {
        toast.error(next.message, { duration: 10000 });
        // نگه‌داشت بعد از آزادسازیِ وقت رد شد: وقتِ قبلی دیگر نگه داشته نیست
        if (next.toTime) handleChangeStep('SELECT_TIME');
        return;
      }
      // next.kind === 'legacy': لوتولی این مطب/خدمت را نپذیرفت و وقتِ معلق هنوز دست‌نخورده است ⇒ مسیرِ امروز (پایین)
    }

    // «صف ثبت نوبت» (rollout profile only): a slot the queue holds is booked with the code it holds now (it
    // takes the slot again every few minutes); loaded on demand, nothing for any other doctor
    const dabbeh = isDabbehRolloutSlug(slug) && reserveId ? await import('@/modules/dabbeh/formBooking').catch(() => null) : null;
    const queueSlot = !!dabbeh && !!reserveId && dabbeh.isQueueSlot(reserveId);
    if (dabbeh && queueSlot && reserveId) reserveId = await dabbeh.currentQueueRequestCode(reserveId);

    if (!!bookEvent?.skip_call_booking && !!bookEvent?.destination) {
      const compiled = template(bookEvent?.destination);
      const destination = compiled({
        center_id: center.id,
        service_id: service.id,
        slug: slug,
        request_code: reserveId,
        selected_national_code: user?.national_code,
        selected_cell: user?.cell,
        selected_name: user?.name,
        selected_family: user?.family,
        selected_online_channel: user?.messengerType,
      });
      router.replace(destination);

      return;
    }

    handleBook(
      {
        center,
        timeId: reserveId as string,
        user: {
          ...user,
          insurance_id: insurance_id !== -1 ? insurance_id : null,
          messengerType: onlineVisitChannelTypes.includes('whatsapp') ? 'hami' : 'eitaa',
        },
      },
      {
        onSuccess(data) {
          // the queue hears `booked` now, not only once «نوبت‌های من» is opened
          if (dabbeh && queueSlot && reserveId) void dabbeh.reportFormBooking(reserveId, data?.book_info?.id);
          splunkInstance('booking').sendEvent({
            group: 'booking',
            type: 'book-date',
            event: {
              user_id: user.id,
              doctor_name: profile?.display_name,
              date: moment().format('jYYYY/jMM/jDD - HH:mm'),
              preferred_book_date: moment(selectedTime * 1000).format('jYYYY/jMM/jDD - HH:mm'),
              confirmed_book_date: data?.details?.from,
              ...data?.book_info,
            },
          });
          if (user.messengerType)
            splunkInstance('booking').sendEvent({
              group: 'patient-visit-online',
              type: 'app',
              event: {
                action: user.messengerType,
              },
            });
          if (data.payment.reqiure_payment === '1') {
            if (bookEvent?.destination) {
              const compiled = template(bookEvent?.destination);
              const destination = compiled({
                center_id: center.id,
                service_id: service.id,
                slug: slug,
                selected_national_code: user?.national_code,
                selected_cell: user?.cell,
                selected_name: user?.name,
                selected_family: user?.family,
                selected_online_channel: user?.messengerType,
                book_id: data.book_info.id,
              });
              return router.replace(destination);
            }
            if (center.server_id === 1) {
              return router.replace(`/factor/${center.id}/${data.book_info.id}`);
            }
            if (isApplication) return window.open(`${data?.payment?.redirect_url}`);
            location.replace(`${data?.payment?.redirect_url}`);
            return;
          }
          sendBookEvent({
            bookInfo: {
              ...data.book_info,
            },
            doctorInfo: reformattedDoctorInfoForEvent({ center, service, doctor: profile }),
            userInfo: user,
          });
          haptic('success');
          markJustBooked(data.book_info.id); // receipt redesign preview only: «نوبت شما ثبت شد» on the receipt that follows
          // opt-in visit-price preview only: every in-person sample shows its factor first (online-paid: payment stays off there)
          if (center.server_id === 1 && center.id !== CENTERS.CONSULT && previewOpensFactor(slug)) {
            return router.replace(`/factor/${center.id}/${data.book_info.id}`);
          }
          router.replace(`/receipt/${center.id}/${data.book_info.id}`);
        },
        onExpire(data) {
          toast.error(toastActionble({ ...data }), { duration: data?.duration ?? 10000 });
          // a slot the queue held: its card in «نوبت‌های من» has the slot as it is now (a full doctor has no
          // times to pick from)
          if (queueSlot) return void router.push('/patient/appointments/');
          handleChangeStep('SELECT_TIME');
        },
        onError(data) {
          if (Object.values(data?.details ?? {})?.length > 0) {
            toast.error(
              `${data.message} \n ${Object.entries(data?.details)
                .map(item => `${item[0]}: ${item[1]}`)
                .join('\n')}`,
              {
                duration: 10000,
              },
            );
          }
          if (Object.values(data?.details ?? {})?.length == 0) {
            toast.error(toastActionble({ ...data }), { duration: data?.duration ?? 10000 });
          }

          sendGaEvent({
            action: 'P24DrsPage',
            category: 'BookError',
            label: `BookError press submit button - status: ${data.status} message: ${data.message}`,
          });
          sendGaEvent({
            action: 'bookerror',
            category: center.center_type === 1 ? 'مطب شخصی' : center.name,
            label: data.status,
          });
        },
      },
    );
  };

  const handleBookAction = async (user: any) => {
    return handleBookActionInternal(user, false);
  };

  const bookingAddon = useBookingAddon({
    slug,
    center: centerWithBookingData,
    profile,
    user,
    service,
    onBook: (user: any) => handleBookActionInternal(user, true),
    onAddonError: () => {
      if (user) {
        handleBookActionInternal(user, true);
      }
    },
  });

  const [bookRequestLoading, setBookRequestLoading] = useState(false);

  const handleBookRequest = async (dataForm: TurnRequestInformation) => {
    setBookRequestLoading(true);
    const { data } = await bookRequest.mutateAsync({
      center_id: center.id,
      service_id: service.id,
      server_id: center.server_id,
      user_center_id: center.user_center_id,
      ...(dataForm.files && { files: dataForm.files }),
      description: dataForm.description,
      gender: user.gender,
      cell: user.cell,
      name: `${user.name} ${user.family}`,
      national_code: user?.national_code ?? FakeData.NATIONAL_CODE,
    });
    if (data.status === ClinicStatus.SUCCESS) {
      haptic('success');
      return router.push(`/receipt/${center.id}/${data.result.book_request_id}`);
    }
    setBookRequestLoading(false);

    toast.error(toastActionble({ ...data }), { duration: data?.duration ?? 10000 });
  };

  const handleChangeStep = (
    key: Step,
    payload?: any,
    options?: {
      replaceUrl?: boolean;
    },
  ) => {
    setStep(key);

    const action = options?.replaceUrl ? 'replace' : 'push';

    payload &&
      router[action](
        {
          query: {
            ...router.query,
            ...payload,
          },
        },
        undefined,
        { shallow: true },
      );
  };

  useEffect(() => {
    if (!center || centerServicesLoading) return;
    if (step !== 'SELECT_SERVICES' && step !== 'SELECT_TIME' && step !== 'SELECT_USER') return;

    const payload = defaultStep?.payload as Partial<Payloads> | undefined;
    const hydrationKey = `${center.id}:${defaultStep?.step ?? step}:${payload?.serviceId ?? ''}`;
    if (defaultCenterHydratedRef.current === hydrationKey) return;

    const bookableServices = centerBookableServices;
    if (!doctorCenterServicesQuery.isSuccess && !doctorCenterServicesQuery.isError) return;

    const requestedServiceId = payload?.serviceId ?? service?.id;
    const resolvedRequestedId = resolveBookableServiceId(
      requestedServiceId != null ? String(requestedServiceId) : undefined,
      bookableServices,
    );
    const hasValidRequestedId = !isInvalidProfileServiceId(resolvedRequestedId);

    let selectedService =
      hasValidRequestedId && resolvedRequestedId
        ? bookableServices.find((item: any) => item.id?.toString() === resolvedRequestedId.toString())
        : undefined;

    if (!selectedService && bookableServices.length === 1) {
      selectedService = bookableServices[0];
    }

    if (step === 'SELECT_SERVICES' || (!selectedService && (step === 'SELECT_TIME' || step === 'SELECT_USER'))) {
      if (bookableServices.length === 1) {
        const onlyService = bookableServices[0];
        defaultCenterHydratedRef.current = hydrationKey;
        setService(onlyService);
        if (onlyService?.can_request) {
          handleChangeStep('SELECT_USER', { centerId: center.id, serviceId: onlyService.id, timeId: '-1' }, { replaceUrl: true });
        } else {
          handleChangeStep('SELECT_TIME', { centerId: center.id, serviceId: onlyService.id }, { replaceUrl: true });
        }
        return;
      }

      defaultCenterHydratedRef.current = hydrationKey;
      setService(undefined);
      if (step !== 'SELECT_SERVICES') {
        handleChangeStep('SELECT_SERVICES', { centerId: center.id, serviceId: '' }, { replaceUrl: true });
      }
      return;
    }

    if (selectedService) {
      defaultCenterHydratedRef.current = hydrationKey;
      setService(selectedService);

      if ((step === 'SELECT_TIME' || defaultStep?.step === 'SELECT_TIME') && selectedService.can_request) {
        handleChangeStep('SELECT_USER', { serviceId: selectedService.id, timeId: '-1' }, { replaceUrl: true });
      }
    }
  }, [
    center,
    centerBookableServices,
    centerServicesLoading,
    doctorCenterServicesQuery.isSuccess,
    doctorCenterServicesQuery.isError,
    step,
    defaultStep?.step,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (defaultStep?.payload as any)?.serviceId,
  ]);

  // the queue took the time step over after the normal one had begun (flags that came late): what that one opened goes
  useEffect(() => {
    if (!queueMode) return;
    handleCloseRecommendModal();
    handleCloseTurnTimeOutModal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queueMode]);

  useEffect(() => {
    // the queue holds no turn, so «زمان شما … به پایان رسیده است» has nothing to time
    if (step === 'SELECT_TIME' && !queueMode) {
      clearTimeout(getTurnTimeout.current);
      getTurnTimeout.current = setTimeout(() => {
        handleOpenTurnTimeOutModal();
      }, 300000); // 3 min}
    }

    return () => {
      clearTimeout(getTurnTimeout.current);
    };
  }, [step, queueMode]);

  // The inline error holds no turn, so «زمان شما … به پایان رسیده است» must not open over it.
  useEffect(() => {
    if (inlineFreeTurnError) clearTimeout(getTurnTimeout.current);
  }, [inlineFreeTurnError]);
  // Same for the opening countdown's «ظرفیت پر شد» (flag on only).
  useEffect(() => {
    if (openingFlow.notice?.kind === 'full') clearTimeout(getTurnTimeout.current);
  }, [openingFlow.notice]);

  /** flag on: the first free turn is held → its timeId into the URL (shallow), so a reload books it (queryHandler) */
  const handleOpeningTimeId = ({ timeId: heldTimeId }: { timeId: string }, forceClick?: boolean) => {
    if (forceClick) return; // submitted right away: the user step puts the timeId in the URL itself
    if ((router.query.timeId?.toString() ?? '') === heldTimeId) return;
    heldTimeIdRef.current = heldTimeId || null;
    if (heldTimeId) openingFlow.handleHeldTurn();
    const { timeId: _released, ...query } = router.query;
    router.replace({ query: heldTimeId ? { ...query, timeId: heldTimeId } : query }, undefined, { shallow: true });
  };

  const getInsuranceList = () => {
    let insurances: any[] = [];
    if (!isEmpty(getNationalCodeConfirmation.data?.data?.info?.insurances)) {
      insurances = Object.values(getNationalCodeConfirmation.data?.data?.info?.insurances)?.map((insurance: any) => ({
        label: insurance.name,
        value: insurance.id,
      }));
    } else {
      insurances = centerWithBookingData?.insurances?.map((item: any) => ({ label: item.name, value: item.id })) ?? [];
    }

    insurances.push({ label: 'آزاد', value: -1 });
    return insurances;
  };

  const handleClickMoreDoctors = () => {
    splunkInstance('search').sendEvent({
      group: 'booking-freeturn-error',
      type: 'booking-freeturn-error-click-doctor-card',
    });

    changeRoute({
      query: {
        turn_type: 'consult',
      },
      params: {
        city: 'ir',
        category: profile?.expertises?.[0]?.expertise_groups?.[0]?.en_slug,
      },
      previousQueries: false,
    });
  };

  const handleShowErrorModal = ({
    text,
    buttons,
  }: {
    text: string;
    buttons?: Array<{
      text?: string;
      variant?: 'primary' | 'secondary';
      onClick: () => void;
    }>;
  }) => {
    setErrorModalMetaData({
      text,
      buttons,
    });
    handleOpenErrorModal();
  };

  const handleClickDcotorCardDoctor = ({ url, doctor }: { url: string; doctor?: any }) => {
    splunkInstance('search').sendEvent({
      group: 'booking-freeturn-error',
      type: 'booking-freeturn-error-click-doctor-card',
      event: {
        slug: url.replace('/dr/', ''),
        doctor_name: profile?.display_name,
        doctor_expertice: profile?.expertises?.[0]?.expertise_groups?.[0]?.name,
        center_id: center?.id,
        service_id: service?.id,
      },
    });
    location.assign(onlineVisitFactorUrl(doctor ?? { url }));
  };

  useEffect(() => {
    if (isLogin && step === 'SELECT_USER' && center?.id && service?.id) {
      splunkInstance('booking-v2').sendEvent({
        group: 'booking',
        type: 'choose-sub-user',
        event: {
          data: {
            center_id: center.id,
            service_id: service.id,
            slug,
          },
        },
      });
    }
  }, [isLogin, step, center, service, slug]);

  return (
    <div className={classNames('p-5 bg-white rounded-lg', className)}>
      {step === 'SELECT_CENTER' && (
        <Wrapper
          title="انتخاب مرکز درمانی"
          Component={SelectCenter}
          TopComponent={
            openingOn && samanAvailability.data ? (
              <BookingOpeningPanel
                slug={slug}
                samanData={samanAvailability.data}
                target={openingFlow.target}
                centerName={openingCenterName}
                phase={openingFlow.phase}
                onFire={openingFlow.onFire}
                onManualGo={openingFlow.manualGo}
              />
            ) : undefined
          }
          data={{
            loading: (isLoading && !profile) || doctorCentersQuery.isLoading,
            centers: (() => {
              const reformatted = reformattedCentersProperty({
                centers: enrichedCenters,
                displayName: profile?.display_name,
                nowMs: openingOn || queueFlagOn ? serverNow() : undefined,
              });
              return queueFlagOn ? letOpeningCentersInEarly(reformatted, serverNow()) : reformatted;
            })(),
            doctorName: profile?.display_name,
            isPsychologist: isPsychologistProfile(profile?.expertises),
          }}
          nextStep={(center: Center) => {
            const selectedCenter = enrichedCenters.find((c: { id: string }) => c.id === center.id);
            sendSelectCenterEvent({
              center: selectedCenter,
              doctorInfo: reformattedDoctorInfoForEvent({ center: selectedCenter, doctor: profile }),
            });
            defaultCenterHydratedRef.current = null;
            if (openingOn) openingFlow.clearTarget();
            setService(undefined);
            setCenter(selectedCenter);
            handleChangeStep('SELECT_SERVICES', { centerId: center.id });
          }}
        />
      )}
      {step === 'SELECT_CENTER' && showInlineClosedSuggestion && (
        <div className="flex flex-col mt-4" data-testid="booking-closed-inline">
          <DemandLine text={localSpecialistsConfig?.demandLine} />
          <LocalPrivateSpecialistsList
            config={localSpecialistsConfig!}
            ownSlug={slug}
            placement="booking-closed"
            eventFields={localSpecialistsConfig?.demandLine ? { demand_line: true } : undefined}
          />
        </div>
      )}
      {step === 'SELECT_SERVICES' && (
        <Wrapper
          title="انتخاب خدمت"
          Component={SelectService}
          data={{
            loading: isLoading || centerServicesLoading || !center || !profile,
            services: reformattedServicesProperty({ services: centerBookableServices, center }),
            doctorName: profile?.display_name,
            center: center,
          }}
          nextStep={(service: Service) => {
            const selectedService = centerBookableServices?.find((s: any) => s.id === service.id);
            sendSelectServiceEvent(reformattedDoctorInfoForEvent({ center, service: selectedService, doctor: profile }));
            setService(selectedService);
            if (selectedService?.can_request) return handleChangeStep('SELECT_USER', { serviceId: service.id });
            handleChangeStep('SELECT_TIME', { serviceId: service.id });
          }}
        />
      )}
      {step === 'SELECT_TIME' && queueMode && (
        <Wrapper title="صف نوبت‌دهی" Component={OpeningQueuePanel} data={{ queue: openingQueue, slug, recommend: queueRecommend }} />
      )}
      {step === 'SELECT_TIME' && !queueMode && inlineFreeTurnError && localSpecialistsConfig && (
        <BookingErrorInline
          config={localSpecialistsConfig}
          ownSlug={slug}
          message={inlineFreeTurnError.message}
          status={inlineFreeTurnError.status}
          centerId={center?.id}
          support={mmdpClinicSupportLink}
        />
      )}
      {step === 'SELECT_TIME' && !queueMode && openingFlow.notice && (
        <OpeningNotice
          notice={openingFlow.notice}
          centerId={center?.id}
          serviceId={service?.id}
          userCenterId={service?.user_center_id ?? center?.user_center_id}
        />
      )}
      {step === 'SELECT_TIME' && !queueMode && !inlineFreeTurnError && !openingFlow.notice && (
        <Wrapper
          title={center?.id === CENTERS.CONSULT ? 'انتخاب زمان گفت‌وگو' : 'انتخاب زمان نوبت'}
          Component={SelectTimeWrapper}
          TopComponent={
            <>
              {profile?.feedback_visit?.two_weeks_data?.some((data: any) => data.center_id === center?.id && data.total_non_personal > 2) &&
                customize.showRateAndReviews && (
                  <>
                    <Text fontSize="sm" fontWeight="medium" className="text-orange-700">
                      <InfoIcon className="inline ml-1" />
                      با توجه به گزارشات مراجعین اخیر پزشک، احتمال عدم موفقیت شما در ویزیت (به دلایلی مثل شلوغی مرکز، عدم حضور پزشک، برخورد
                      منشی و ...) وجود دارد.
                    </Text>
                    <Divider />
                  </>
                )}
              {services?.filter((item: any) => item.service_id === service?.id)?.[0]?.description && (
                <div className="p-3 mb-5 rounded-lg bg-slate-100">
                  <InfoIcon className="inline ml-1 w-6 h-6" />
                  <Text fontSize="sm" fontWeight="semiBold">
                    {services?.filter((item: any) => item.service_id === service?.id)?.[0]?.description}
                  </Text>
                </div>
              )}
            </>
          }
          data={{
            loading:
              isLoading ||
              centerServicesLoading ||
              !center ||
              !service ||
              !profile ||
              openingHold ||
              (flagsPending && center.id !== CENTERS.CONSULT),
            centerId: center?.id ?? '',
            serviceId: service?.id ?? '',
            serverId: center?.server_id ?? '',
            isPsychologist: isPsychologistProfile(profile?.expertises),
            userCenterId: service?.user_center_id ?? center?.user_center_id,
            showOnlyFirstFreeTime: centerWithSettings?.settings?.booking_new_turn_suggestion_type === 'only_first_turn',
            // Dr. Taheri only: a late answer for a time step already left must not show its error (other doctors unchanged)
            ignoreLateErrors: !!localSpecialistsConfig?.inlineOnBookingError,
            // opening countdown (flag on): the automatic getFreeTurn lets go of this browser's previous hold
            releasePreviousHold: openingInPerson,
            onChangeTimeId: openingInPerson ? handleOpeningTimeId : undefined,
            onFirstFreeTimeError: (errorText: string, status?: number) => {
              // opening countdown (flag on): 5100 → «ظرفیت پر شد», 429 → one retry, 4600 → back to the countdown
              if (openingInPerson && openingFlow.handleFreeTurnError(errorText, status, { centerId: center?.id, serviceId: service?.id })) {
                return;
              }
              setFirstFreeTimeErrorText(errorText);
              const inline = !!localSpecialistsConfig?.inlineOnBookingError;
              sendGaEvent({
                // no modal on the inline path — its own action, so «load-errormodal» keeps counting modals only
                action: inline ? 'load-error-inline' : 'load-errormodal',
                category: `${center.city}`,
                label: `${profile?.expertises?.[0]?.expertise_groups?.[0]?.name ?? ''}`,
              });
              if (inline) return setInlineFreeTurnError({ message: errorText, status });
              handleOpenRecommendModal();
            },
            events: {
              onFirstFreeTime: ({ server_name, server_id, status, message, result, meta }: any) => {
                sendFirstFreeTimeEvent({
                  data: {
                    full_date: result?.full_date,
                    status,
                    message,
                    meta,
                    difference_freeTurn_profile_by_real: center?.freeturn != null ? result?.timestamp - center.freeturn : undefined,
                  },
                  doctorInfo: reformattedDoctorInfoForEvent({ center: { ...center, server_id, server_name }, service, doctor: profile }),
                });
              },
              onOtherFreeTime: ({ status, message }: any) =>
                sendOtherFreeTimeEvent({
                  data: { status, message },
                  doctorInfo: reformattedDoctorInfoForEvent({ center, service, doctor: profile }),
                }),
            },
          }}
          nextStep={({ timeId, timeStamp }: { timeId: string; timeStamp: number }) => {
            sendGaEvent({ action: 'P24DrsPage', category: 'submit book time', label: 'submit book time' });
            sendGaEvent({ action: 'P24DrsPage', category: 'select-earliest-time', label: 'select-earliest-time' });
            sendGaEvent({ action: 'P24DrsPage', category: 'NextButtonToLoginorReg', label: 'NextButtonToLoginorReg' });
            setTimeId(timeId);
            setSelectedTime(timeStamp);
            handleChangeStep('SELECT_USER', { timeId });
          }}
        />
      )}
      {step === 'SELECT_USER' && (
        <>
          {center?.id !== CENTERS.CONSULT && userCenterDescription && (
            <div className="p-3 mb-5 rounded-lg bg-slate-100">
              <Text fontSize="sm">{userCenterDescription}</Text>
            </div>
          )}
          {/* {center?.id === CENTERS.CONSULT && !shouldShowMessengers && (
            <div className="p-2 mb-3 rounded-md bg-slate-100">
              <Text
                fontSize="sm"
                dangerouslySetInnerHTML={{
                  __html: messengers[doctorMessenger?.[0] ?? 'phone']?.description,
                }}
              />
            </div>
          )} */}
          <Wrapper
            title="لطفاً مراجعه‌کننده را انتخاب کنید"
            Component={SelectUserWrapper}
            data={{
              loading:
                bookLoading ||
                visitFeeV2Loading ||
                getFirstFreeTime.loading ||
                getNationalCodeConfirmation.isLoading ||
                inquiryIdentityInformation.isLoading ||
                bookingAddon.bookingAddonCheckLoading ||
                !profile,
              submitButtonText: service?.free_price !== 0 ? 'ادامه' : 'ثبت نوبت',
              showTermsAndConditions: customize.showTermsAndConditions,
              shouldShowMessengers: false,
            }}
            nextStep={async (intialUser: UserInfo) => {
              let user = { ...intialUser };
              if (service?.can_request) {
                if (checkBookRequestAvailability) {
                  try {
                    const availabilityResponse = await bookRequestAvailability({
                      center_id: center.id,
                      user_center_id: service.user_center_id,
                      service_id: service.id,
                    });

                    if (availabilityResponse.available_time) {
                      const formattedTime = moment(availabilityResponse.available_time).locale('fa').calendar(undefined, {
                        sameDay: '[امروز] ساعت HH:mm',
                        nextDay: '[فردا] ساعت HH:mm',
                        sameElse: 'jD jMMMM ساعت HH:mm',
                      });
                      toast.error(`در حال حاضر امکان ثبت درخواست نوبت وجود ندارد. لطفاً ${formattedTime} تلاش کنید.`);
                      return;
                    }

                    if (!availabilityResponse.status) {
                      toast.error('در حال حاضر امکان ثبت درخواست نوبت وجود ندارد. لطفاً چند دقیقه دیگر تلاش کنید.');
                      return;
                    }
                  } catch (error) {
                    toast.error('در حال حاضر امکان ثبت درخواست نوبت وجود ندارد. لطفاً چند دقیقه دیگر تلاش کنید.');
                    return;
                  }
                }
                setUser(user);
                handleChangeStep('BOOK_REQUEST');
                return;
              }

              try {
                if (shouldUseInquiryIdentityInformation?.ids?.includes?.(center.id) && user.national_code) {
                  const { data: insurancesData } = await getNationalCodeConfirmation.mutateAsync({
                    nationalCode: user.national_code!,
                    centerId: center.id,
                  });

                  if (!insurancesData?.info?.birth_date) {
                    setUser(user);
                    handleOpenBirthDateModal();
                    return;
                  }

                  const { data: information } = await inquiryIdentityInformation.mutateAsync({
                    centerId: center.id,
                    nationalCode: user.national_code,
                    yearOfBirth: insurancesData?.info?.birth_date.split('/')[0],
                  });

                  user = {
                    ...user,
                    name: information?.info?.name,
                    family: information?.info?.family,
                    gender: convertNumberToStringGender(information?.info?.gender),
                    father_name: information?.info?.fatherName,
                    birth_date: insurancesData?.info?.birth_date,
                  };

                  const insurances: any[] = Object.values(insurancesData?.info?.insurances);

                  if (insurances.length === 1) {
                    const insurance = insurances[0];
                    user = {
                      ...user,
                      insurance_id: insurance.id,
                    };
                  } else {
                    setUser(user);
                    handleOpenInsuranceModal();
                  }

                  handleBookAction(user);
                  return;
                }
              } catch (e) {
                handleShowErrorModal({
                  text: `<p class="font-bold">در استعلام بیمه شما خطایی رخ داده است، لطفا چند دقیقه دیگر تلاش کنید.</p>
                  <p>چنانچه مایلید بیمه شما به صورت آزاد محاسبه شود، فرایند نوبت دهی را ادامه داده و در نظر داشته باشید، هزینه اضافی پرداخت شده به شما برگشت داده نخواهد شد.</p>`,
                  buttons: [
                    {
                      text: 'ادامه',
                      variant: 'primary',
                      onClick: () => {
                        setUser(user);
                        handleOpenBirthDateModal();
                        handleCloseErrorModal();
                      },
                    },
                    {
                      text: 'انصراف',
                      variant: 'secondary',
                      onClick: handleCloseErrorModal,
                    },
                  ],
                });
                return;
              }
              setUser(user);

              const finalUser = {
                ...user,
                ...(center?.id === CENTERS.CONSULT &&
                  doctorMessenger?.length === 1 && {
                    messengerType: messengers[doctorMessenger?.[0]]?.type,
                  }),
              };

              const addonResult = await bookingAddon.checkAndExecuteAddon(finalUser);
              if (addonResult === 'completed') {
                return;
              }
              if (addonResult === 'show_form') {
                return;
              }
              if (addonResult === 'no_addon' || addonResult === 'error') {
                if (!visitFeeV2On && isBookingInsuranceEnabled(centerWithSettings?.settings?.booking_enable_insurance)) {
                  handleOpenInsuranceModal();
                  return;
                }
                handleBookAction(finalUser);
                return;
              }

              // پزشکِ آزمایشیِ پیش‌پرداخت: بیمه همان کارتِ مراجعه‌کنندهٔ پیش‌نمایش است، نه پنجرهٔ قدیم
              if (!visitFeeV2On && isBookingInsuranceEnabled(centerWithSettings?.settings?.booking_enable_insurance)) {
                handleOpenInsuranceModal();
                return;
              }
              handleBookAction(finalUser);
            }}
          />
        </>
      )}
      {step === 'BOOK_REQUEST' && (
        <Wrapper
          Component={TurnRequest}
          TopComponent={
            <>
              {services?.find((item: any) => item.service_id === service?.id)?.description && (
                <div className="p-3 mb-5 rounded-lg bg-slate-100">
                  <InfoIcon className="inline ml-1 w-6 h-6" />
                  <Text
                    fontSize="sm"
                    fontWeight="semiBold"
                    dangerouslySetInnerHTML={{
                      __html: services?.find((item: any) => item.service_id === service?.id)?.description?.replace(/\n/g, '<br/>'),
                    }}
                  />
                </div>
              )}
            </>
          }
          data={{
            descriptionTitle: 'لطفا توضیحات مورد نیاز خود را وارد کنید',
            checkboxText: 'قوانین را مطالعه کردم و پذیرفتم.',
            placeholder: 'توضیحات ...',
            uploaderTitle: 'مدارک مورد نیاز خود را بارگذاری کنید',
            rulesBoxTitle: 'شرایط دریافت نوبت از پذیرش24',
            uploadRequired: services?.find((item: any) => item.service_id === service?.id)?.upload_required,
            getData: () => {},
            loading: bookRequest.isLoading || bookRequestLoading,
            center_id: center?.id,
            service_id: service?.id,
          }}
          nextStep={(data: TurnRequestInformation) => {
            if (!data.description) return toast.error('لطفا توضیحات را تکمیل کنید.');
            handleBookRequest(data);
          }}
        />
      )}

      <Modal name="booking-1" noHeader {...turnTimeOutModalProps} onClose={() => {}}>
        <div className="flex flex-col space-y-3">
          <Text fontWeight="medium">زمان شما برای دریافت نوبت به پایان رسیده است، لطفا دوباره تلاش کنید.</Text>
          <Button
            block
            onClick={() => {
              handleChangeStep('SELECT_CENTER');
              handleCloseTurnTimeOutModal();
            }}
          >
            تلاش مجدد
          </Button>
        </div>
      </Modal>
      <Modal name="booking-2" title="انتخاب بیمه" {...insuranceModalProps} noScroll>
        <div className="flex flex-col space-y-3">
          {insuranceEnabled && centerInsurancesQuery.isLoading ? (
            <div className="flex justify-center py-6">
              <Loading />
            </div>
          ) : (
            <Autocomplete
              placeholder="انتخاب کنید."
              align={isMobile ? 'top' : 'bottom'}
              onChange={e => setInsuranceName(e.target.value.value)}
              label="نام بیمه"
              options={getInsuranceList()}
            />
          )}
          <Button
            loading={bookLoading || visitFeeV2Loading || (insuranceEnabled && centerInsurancesQuery.isLoading)}
            block
            disabled={insuranceEnabled && centerInsurancesQuery.isLoading}
            onClick={() =>
              handleBookAction({
                ...user,
                insurance_id: insuranceName,
              })
            }
          >
            ثبت نوبت
          </Button>
        </div>
      </Modal>
      <Modal name="booking-3" {...errorModalProps} noHeader bodyClassName="flex flex-col space-y-2">
        <Text dangerouslySetInnerHTML={{ __html: errorModalMetaData.text }} />
        <div className="flex items-center space-s-2">
          {errorModalMetaData?.buttons?.map((button: any, index: number) => (
            <Button block key={index} variant={button.variant} onClick={button.onClick}>
              {button.text}
            </Button>
          ))}
        </div>
      </Modal>
      <Modal name="booking-4" title="تاریخ تولد خود را وارد کنید." {...birthDateModalProps} bodyClassName="flex flex-col space-y-2">
        <InputMask mask="9999/99/99" ref={birthDateInputValue}>
          {
            ((inputProps: any) => {
              return (
                <TextField
                  {...inputProps}
                  helperText="مثال: 1372/12/03"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="____/__/__"
                  className="text-center"
                />
              );
            }) as any
          }
        </InputMask>
        <Button
          onClick={async () => {
            try {
              const { data: information } = await inquiryIdentityInformation.mutateAsync({
                centerId: center.id,
                nationalCode: user.national_code,
                yearOfBirth: birthDateInputValue.current?.value?.split?.('/')[0],
              });

              const userInformation = {
                ...user,
                name: information?.info?.name,
                family: information?.info?.family,
                gender: convertNumberToStringGender(information?.info?.gender),
                father_name: information?.info?.fatherName,
                birth_date: birthDateInputValue.current?.value,
              };
              handleCloseBirthDateModal();
              handleBookAction(userInformation);
            } catch (error) {
              toast.error(getErrorMessage(error));
            }
          }}
          loading={inquiryIdentityInformation.isLoading}
          block
        >
          تایید
        </Button>
      </Modal>
      <BookingAddonModal
        isOpen={bookingAddon.bookingAddonModalProps.isOpen}
        onClose={bookingAddon.bookingAddonModalProps.onClose}
        formFields={bookingAddon.bookingAddonFormFields}
        onSubmit={bookingAddon.handleDynamicFormSubmit}
        loading={bookingAddon.bookingAddonLoading}
        title={bookingAddon.bookingAddonTitle}
        formKey={bookingAddon.bookingAddonFormKey}
      />
      <Modal
        name="booking-5"
        noHeader
        {...recommendModalProps}
        onClose={() => {
          recommendModalProps.onClose();
          // reached from the search card: back to the results; from the profile or a direct link: the profile, as before
          leaveFullDoctor(slug, () => router.replace(`/dr/${slug}`));
        }}
        bodyClassName="bg-slate-100"
        className="bg-slate-100"
      >
        {localSpecialistsConfig ? (
          <div className="flex flex-col space-y-5">
            <Text className="p-5 leading-7 bg-white rounded-lg" fontWeight="bold">
              نوبت پزشک پر شده است.
            </Text>
            <DemandLine text={getDemandLine(slug)} />
            {mmdpClinicSupportLink}
            <LocalPrivateSpecialistsRecommend config={localSpecialistsConfig} ownSlug={slug} />
          </div>
        ) : (
          <div className="flex flex-col space-y-5">
            {!shouldShowOnlineVistRecommendModal && (
              <>
                <Text className="p-5 leading-7 bg-white rounded-lg" fontWeight="bold">
                  {firstFreeTimeErrorText}
                </Text>
                <DemandLine text={getDemandLine(slug)} />
                {mmdpClinicSupportLink}
              </>
            )}
            {universityCtx ? (
              universitySuggestion('booking-full', { title: 'نوبت حضوری از پزشکان همین مرکز یا دانشگاه' })
            ) : !customize?.partnerKey && (
              <div className="flex flex-col space-y-3">
                {!shouldShowOnlineVistRecommendModal && (
                  <Text fontSize="sm" className="leading-6">
                    <Text fontWeight="bold">سایر سرویس دهندگان آنلاین {profile?.expertises?.[0]?.expertise_groups?.[0]?.name}</Text> منتخب
                    مراجعین
                  </Text>
                )}
                {profile && (
                  <>
                    {shouldShowOnlineVistRecommendModal ? (
                      <div className="flex flex-col gap-2">
                        <Alert severity="error" className="flex items-center p-3 text-red-500 space-s-2">
                          <Text className="text-sm font-medium"> {firstFreeTimeErrorText}</Text>
                        </Alert>
                        <DemandLine text={getDemandLine(slug)} />
                        {mmdpClinicSupportLink}
                        <Alert severity="success" className="p-3 text-sm font-medium text-green-700">
                          {isPsychologistProfile(profile?.expertises)
                            ? 'بدون خروج از منزل، جلسه آنلاین داشته باشید.'
                            : 'بدون خروج از منزل، آنلاین ویزیت شوید.'}
                        </Alert>
                        <div onClick={() => handleClickDcotorCardDoctor({ url: substituteDoctor.url, doctor: substituteDoctor })}>
                          {(searchData.isLoading || !substituteDoctor?.url) && (
                            <div className="flex justify-center w-full">
                              <Loading className="w-8 h-8 my-8 " />
                            </div>
                          )}
                          {searchData.isSuccess && substituteDoctor?.url && (
                            <SearchCard
                              avatarSize="lg"
                              baseInfo={{
                                displayName: substituteDoctor.title,
                                expertise: substituteDoctor.display_expertise,
                                experience: substituteDoctor.experience,
                                isVerify: true,
                                avatar: substituteDoctor.image,
                                rate: raviRate,
                                isOnline: true,
                              }}
                              className="shadow-none !py-2 lg:!py-2 cursor-pointer"
                              type="doctor"
                              actions={[
                                {
                                  text: `گفت‌وگو با ${substituteDoctor.title}`,
                                  outline: false,
                                  description: '',
                                },
                              ]}
                            />
                          )}
                        </div>
                        <Button block size="sm" className="text-xs opacity-70" variant="text" onClick={handleClickMoreDoctors}>
                          مشاهده سایر سرویس دهندگان آنلاین {profile?.expertises?.[0]?.expertise_groups?.[0]?.name}
                        </Button>
                      </div>
                    ) : (
                      <Recommend
                        doctorId={profile?.id}
                        city={profile?.city_en_slug}
                        category={profile?.expertises?.[0]?.expertise?.name}
                        centerId={center?.id}
                        limit={3}
                      />
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default BookingSteps;
