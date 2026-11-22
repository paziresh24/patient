import { samanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import { search } from '@/common/apis/services/search/search';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import Card from '@/common/components/atom/card';
import ErrorBoundary from '@/common/components/layouts/errorBoundary';
import Skeleton from '@/common/components/atom/skeleton';
import Text from '@/common/components/atom/text/text';
import { getImageUrl } from '@/common/utils/getImageUrl';
import { splunkInstance } from '@/common/services/splunk';
import moment from 'jalali-moment';
import { useQueries } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import type { DoctorCardV2Props } from '@/modules/search/components/productCard/doctorCardV2/doctorCardV2';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildUniversitySuggestionEvent,
  UNIVERSITY_SUGGESTION_REF,
  UniversitySuggestionEventType,
  UniversitySuggestionPlacement,
} from './events';
import {
  expertisesOf,
  REAL_TURN_CHECKED,
  realTurnSuggestions,
  SAMAN_BATCHES,
  SAMAN_CHECKED,
  samanOpenCandidates,
  UniversityContext,
  universityCandidates,
  UniversitySuggestion,
} from './rank';
import { firstRealTurn } from './realTurn';

/** The new search card (Mohammad's design 2, `stack`), loaded only when there is something to show. */
const DoctorCardV2 = dynamic<DoctorCardV2Props>(() => import('@/modules/search/components/productCard/doctorCardV2/doctorCardV2').then(m => m.DoctorCardV2), {
  ssr: false,
  loading: () => <Skeleton w="100%" h="9rem" rounded="lg" />,
});

/** Same value the center page's doctor list sends (pages/center/[slug].tsx, getCenterDoctorLinks). */
const HOSPITAL_RESULT_TYPE = 'پزشکان+بیمارستانی';

interface Props {
  context: UniversityContext;
  /** The profile's `expertises` ({ expertises: [...], group_expertises: [...] }). */
  expertises: any;
  /** The doctor whose page this is — never suggested. */
  ownSlug: string;
  /** His display name: his other profiles are never suggested either; a service page gets services. */
  ownName?: string;
  /** City slug of his university center (the university-wide search runs there). */
  citySlug?: string;
  /** The page's own centers (profile/booking shape): where «nearest» is measured from when the hits lack it. */
  ownCenters?: any[];
  placement: UniversitySuggestionPlacement;
  /**
   * Booking page: no card around it, and these lines above the list (no title = the list's own heading). They are part
   * of the component so that nothing is left on screen when nobody has a turn.
   */
  plain?: { title?: string; subtitle?: string };
  /**
   * Profile card: shown in the reserved place when nobody has a free turn (so nothing below moves), a link to the
   * page of the doctor's own university center — its doctors only, never outside the university.
   */
  emptyLink?: { title: string; href: string };
}

/**
 * Search requests: the doctor's own university centers (tiers 1–2) and two university-wide lists of his
 * specialty (tiers 3–4) — the index's `university` filter (every city of the university) and the city's hospital
 * doctors, since the index's `university_name` is missing for about half of a hospital's doctors (center 272,
 * 2026-11-18); rank.ts keeps only hits with a center of the university (UNIVERSITY_OF_CENTER).
 */
export const universitySearchRequests = (context: UniversityContext, expertises: any, citySlug?: string) => {
  // Profile shape: expertises[].slug + group_expertises[].en_slug; booking-page shape: expertises[].expertise.slug +
  // expertises[].expertise_groups[].en_slug.
  const list: any[] = Array.isArray(expertises?.expertises) ? expertises.expertises : [];
  const expertiseSlug: string | undefined = list.map(item => item?.slug ?? item?.expertise?.slug).find(Boolean);
  const groupSlug: string | undefined =
    expertises?.group_expertises?.[0]?.en_slug ?? list.map(item => item?.expertise_groups?.[0]?.en_slug).find(Boolean);
  const city = citySlug || 'ir';
  return [
    ...context.centerIds.map(center => ({ route: '', query: { center, result_type: HOSPITAL_RESULT_TYPE, limit: 50 } })),
    ...(expertiseSlug
      ? [{ route: `ir/${expertiseSlug.startsWith('exp-') ? expertiseSlug : `exp-${expertiseSlug}`}`, query: { university: context.university, limit: 50 } }]
      : []),
    ...(groupSlug ? [{ route: `${city}/${groupSlug}`, query: { result_type: HOSPITAL_RESULT_TYPE, limit: 50 } }] : []),
  ];
};

const centerOf = (doctor: { hit?: any }, centerId: string) =>
  (doctor.hit?.centers ?? []).find((center: any) => String(center?.id) === centerId) as
    | { id?: string; name?: string; city_name?: string; center_type?: number; user_center_id?: string }
    | undefined;

export const useUniversityInPersonSuggestion = ({ context, expertises, ownSlug, ownName, citySlug, ownCenters, placement }: Props) => {
  const requests = useMemo(() => universitySearchRequests(context, expertises, citySlug), [context, expertises, citySlug]);
  const pages = useQueries({
    queries: requests.map(params => ({
      queryKey: [ServerStateKeysEnum.Search, 'university-inperson', params],
      queryFn: () => search({ ...params, timeout: 5000 }),
      retry: 1,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    })),
  });
  const searchSettled = pages.every(page => page.isSuccess || page.isError);
  const searchFailed = pages.length > 0 && pages.every(page => page.isError);
  const hits = useMemo(
    () => pages.flatMap(page => page.data?.search?.result ?? []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pages.map(page => page.dataUpdatedAt).join()],
  );
  const ownExpertises = useMemo(() => expertisesOf(expertises), [expertises]);
  const candidates = useMemo(
    () =>
      searchSettled
        ? universityCandidates(hits, context, ownExpertises, ownSlug, Math.floor(Date.now() / 1000), ownName, ownCenters ?? [])
        : [],
    [searchSettled, hits, context, ownExpertises, ownSlug, ownName, ownCenters],
  );

  // 1) Saman picks whom to check, in batches: the next SAMAN_CHECKED only when nobody so far has a real turn.
  const [batches, setBatches] = useState(1);
  const checked = useMemo(() => candidates.slice(0, SAMAN_CHECKED * batches), [candidates, batches]);
  // Same key as useSamanDoctorAvailabilityStatus: opening that doctor's page later reuses the answer.
  const availability = useQueries({
    queries: checked.map(candidate => ({
      queryKey: [ServerStateKeysEnum.SamanDoctorAvailabilityStatus, candidate.slug],
      queryFn: () => samanDoctorAvailabilityStatus(candidate.slug),
      retry: 1,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    })),
  });
  const samanSettled = availability.every(result => result.isSuccess || result.isError);
  const samanFailed = availability.length > 0 && availability.every(result => result.isError);
  const samanOpen = useMemo(
    () => (searchSettled && samanSettled ? samanOpenCandidates(checked, availability.map(result => result.data)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searchSettled, samanSettled, checked, availability.map(result => result.dataUpdatedAt).join()],
  );

  // 2) The real turn, as the booking page reads it on this site (realTurn.ts), for the first REAL_TURN_CHECKED.
  const toCheck = useMemo(() => samanOpen.slice(0, REAL_TURN_CHECKED), [samanOpen]);
  const host = typeof window === 'undefined' ? '' : window.location.host;
  const realTurns = useQueries({
    queries: toCheck.map(candidate => ({
      queryKey: ['university-real-turn', host, candidate.slug, candidate.centerId],
      queryFn: () =>
        firstRealTurn(
          { slug: candidate.slug, centerId: candidate.centerId, userCenterId: centerOf(candidate, candidate.centerId)?.user_center_id },
          Math.floor(Date.now() / 1000),
        ),
      retry: 0,
      staleTime: 5 * 60_000,
      refetchOnWindowFocus: false,
    })),
  });
  const realSettled = realTurns.every(result => result.isSuccess || result.isError);
  const realFailed = realTurns.length > 0 && realTurns.every(result => result.isError);
  const shown = useMemo(
    () => (samanSettled && realSettled ? realTurnSuggestions(toCheck, realTurns.map(result => result.data ?? undefined)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [samanSettled, realSettled, toCheck, realTurns.map(result => result.dataUpdatedAt).join()],
  );

  // fewer than three with a real turn and room left for real reads: the next Saman batch (Saman is cheap; the real
  // reads stay at REAL_TURN_CHECKED per view — once that many are Saman-open, more Saman answers would never be read)
  const expand =
    searchSettled &&
    samanSettled &&
    realSettled &&
    shown.length < 3 &&
    samanOpen.length < REAL_TURN_CHECKED &&
    candidates.length > checked.length &&
    batches < SAMAN_BATCHES;
  useEffect(() => {
    if (expand) setBatches(count => count + 1);
  }, [expand]);
  const ready = searchSettled && samanSettled && realSettled && !expand;
  const doctors = ready ? shown : [];

  const track = (type: UniversitySuggestionEventType, fields?: Record<string, unknown>) =>
    splunkInstance('search').sendEvent(buildUniversitySuggestionEvent(type, { slug: ownSlug, placement, context }, fields));

  const reported = useRef(false);
  useEffect(() => {
    if (reported.current || !ready) return;
    reported.current = true;
    const counts = {
      candidate_count: candidates.length,
      checked_count: checked.length,
      saman_open_count: samanOpen.length,
      real_checked_count: toCheck.length,
    };
    if (doctors.length) {
      track('view', {
        shown_doctors: doctors.map(doctor => doctor.slug),
        shown_tiers: doctors.map(doctor => doctor.tier),
        shown_centers: doctors.map(doctor => doctor.centerId),
        shown_slots: doctors.map(doctor => doctor.slot),
        shown_km: doctors.map(doctor => (doctor.distanceKm === null ? null : Math.round(doctor.distanceKm))),
        ...counts,
      });
    } else {
      const reason = searchFailed
        ? 'search_error'
        : !candidates.length
        ? 'no_candidate'
        : samanFailed
        ? 'saman_error'
        : !samanOpen.length
        ? 'no_bookable'
        : realFailed
        ? 'turn_check_error'
        : 'no_real_turn';
      track('empty', { reason, ...counts });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // the answer failed (not «nobody has a turn»): the profile box then claims nothing about the other doctors
  const failed = ready && !doctors.length && (searchFailed || samanFailed || realFailed);
  return { doctors, isLoading: !ready, failed, track };
};

/** The suggested doctor's page, tagged so a later booking can be traced to this suggestion. */
export const suggestionUrl = (doctor: Pick<UniversitySuggestion, 'hit' | 'slug'>) => {
  const base = String(doctor.hit?.url || `/dr/${doctor.slug}/`).split(/[?#]/)[0];
  return `${base}?ref=${UNIVERSITY_SUGGESTION_REF}`;
};

/** Straight to the time step at that center and service — the free turn the card shows is the one found there. */
export const suggestionBookingUrl = (doctor: Pick<UniversitySuggestion, 'slug' | 'centerId' | 'serviceId'>) =>
  `/booking/${encodeURIComponent(doctor.slug)}/?centerId=${encodeURIComponent(doctor.centerId)}&serviceId=${encodeURIComponent(
    doctor.serviceId,
  )}&ref=${UNIVERSITY_SUGGESTION_REF}`;

/**
 * The list's heading, by where the doctors are (owner 2026-11-19: «عنوان هم خوب نیست»): the patient wants a turn
 * soon, so the line says who has one and where — the hospital's name when all are there, else the city, else
 * «nearest».
 */
export const suggestionHeading = (doctors: UniversitySuggestion[]) => {
  const centerNames = new Set(doctors.map(doctor => (doctor.tier <= 2 ? centerOf(doctor, doctor.centerId)?.name?.trim() : '') || ''));
  if (doctors.every(doctor => doctor.tier <= 2) && centerNames.size === 1 && !centerNames.has(''))
    return `پزشکانی که در ${Array.from(centerNames)[0]} نوبت خالی دارند`;
  const cities = new Set(doctors.map(doctor => centerOf(doctor, doctor.centerId)?.city_name?.trim() || ''));
  if (cities.size === 1 && !cities.has(''))
    return `پزشکانی که در ${Array.from(cities)[0]} نوبت خالی دارند`;
  return 'نزدیک‌ترین پزشکانی که نوبت خالی دارند';
};

/** «فردا ساعت ۰۸:۴۰» / «۱۴ آذر ساعت ۰۸:۴۰» in Tehran time, whatever the visitor's device clock zone. */
export const slotText = (slot: number) =>
  moment
    .unix(slot)
    .utcOffset(210)
    .locale('fa')
    .calendar(undefined, {
      sameDay: '[امروز] ساعت HH:mm',
      nextDay: '[فردا] ساعت HH:mm',
      nextWeek: 'dddd jD jMMMM ساعت HH:mm',
      sameElse: 'jD jMMMM ساعت HH:mm',
    });

/** «اولین نوبت: ۱۴ آذر ساعت ۰۸:۴۰» — the real free time found, in the new card's own line. */
const slotTopTitle = (slot: number) => `<span>اولین نوبت: <b>${slotText(slot)}</b></span>`;

/** The center's name, with its city when it is another city than the doctor's own. */
const placeLine = (doctor: UniversitySuggestion) => {
  const center = centerOf(doctor, doctor.centerId);
  const name = center?.name?.trim() ?? '';
  const city = center?.city_name?.trim() ?? '';
  return !doctor.sameCity && city && !name.includes(city) ? `${name}، ${city}` : name;
};

/**
 * Profile card height, kept from the first paint to the answer (owner 2026-11-19: «جای کارد را رزرو کن … راهی که بطور
 * معمول برای cls استفاده می‌کنند»): the card appeared ~4 s after the page and pushed the address down — CLS 0.12 on a
 * 390 px phone (Dr. Afshar, live). Heading + one card measured 255 px; more doctors scroll sideways, so the height
 * does not depend on how many are found.
 */
// 255 px measured with a one-line heading; the heading may take two lines (a hospital's long name) and narrower cards in
// the sideways row wrap more — 312 px holds both.
export const PROFILE_CARD_MIN_HEIGHT = 'min-h-[312px]';

/** The profile box when there is no list: the same reserved height, so nothing below moves (never collapsed). */
export const ProfileEmptyBox = ({ link, failed, onClick }: { link?: Props['emptyLink']; failed?: boolean; onClick?: () => void }) => (
  <Card
    className={`!rounded-none md:!rounded-lg space-y-3 ${PROFILE_CARD_MIN_HEIGHT} flex flex-col items-center justify-center text-center`}
    data-testid="university-inperson-empty"
  >
    <Text fontWeight="bold" className="leading-6">
      {failed ? 'پزشکان دیگرِ همین دانشگاه' : 'فعلاً پزشک دیگری از همین دانشگاه نوبت خالی ندارد'}
    </Text>
    {link && (
      <a
        href={link.href}
        className="inline-block rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-primary hover:border-primary"
        onClick={onClick}
      >
        {link.title}
      </a>
    )}
  </Card>
);

const Suggestion = (props: Props) => {
  const { doctors, isLoading, failed, track } = useUniversityInPersonSuggestion(props);
  const reserved = `!rounded-none md:!rounded-lg space-y-3 ${PROFILE_CARD_MIN_HEIGHT}`;
  if (isLoading)
    return props.plain ? (
      <Skeleton w="100%" h="10rem" rounded="lg" />
    ) : (
      <Card className={reserved} data-testid="university-inperson-loading" aria-busy="true">
        <Skeleton w="60%" h="1.25rem" rounded="md" />
        <Skeleton w="100%" h="11.5rem" rounded="lg" />
      </Card>
    );
  if (!doctors.length)
    return props.plain ? null : (
      <ProfileEmptyBox
        link={props.emptyLink}
        failed={failed}
        onClick={() => track('click-center', { href: props.emptyLink?.href })}
      />
    );

  const heading = suggestionHeading(doctors);
  const several = doctors.length > 1 && !props.plain;
  const list = (
    // several doctors on the profile: side by side, swiped — one card's height whatever the count
    <div
      className={several ? 'flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-2 [scrollbar-width:thin]' : 'flex flex-col gap-2.5'}
      {...(several ? { role: 'list', 'aria-label': heading, tabIndex: 0 } : {})}
    >
      {doctors.map((doctor, index) => {
        const hit = doctor.hit ?? {};
        const name = [hit.prefix, hit.title ?? hit.display_name].filter(Boolean).join(' ');
        const center = centerOf(doctor, doctor.centerId);
        const click = (element: string) =>
          track('click-doctor', {
            doctor: doctor.slug,
            position: index + 1,
            tier: doctor.tier,
            center_id: doctor.centerId,
            slot: doctor.slot,
            km: doctor.distanceKm === null ? null : Math.round(doctor.distanceKm),
            element,
          });
        return (
          // the card sits in the profile's narrow column: its desktop layout (the in-person box half the width, time and
          // place cut to «۱۴ د…», live check 2026-11-19) is undone — the box takes the full width, as on a phone
          <div
            key={doctor.slug}
            data-testid="university-suggestion-card"
            {...(several ? { role: 'listitem' } : {})}
            className={`[&>[data-doctor-card-v2]]:!m-0 [&>[data-doctor-card-v2]]:!w-full [&>[data-doctor-card-v2]]:!h-full [&_[data-doctor-card-v2]_.grid-cols-2]:!grid-cols-1${
              several ? ' w-[88%] shrink-0 snap-start' : ''
            }`}
          >
            <DoctorCardV2
              variant="stack"
              kind={center?.center_type === 2 ? 'hospital' : 'clinic'}
              // not `live`: that mounts the search card's own booking tap, which ignores this link and picks a center
              // from Saman (an office outside the university, another service) — the box must open the turn checked here
              flatBoxes
              slug={doctor.slug}
              title={name}
              subTitle={hit.display_expertise}
              url={{ destination: suggestionUrl(doctor), title: name }}
              avatarSrc={getImageUrl(hit.image, 'https://cdn.paziresh24.com') || undefined}
              avatarAltText={[name, hit.display_expertise].filter(Boolean).join(' ')}
              avatarVerifiedTick={hit.is_bulk === false}
              satisfactionPercent={hit.satisfaction}
              rateCount={hit.rates_count}
              badges={hit.badges ?? []}
              address={placeLine(doctor)}
              centers={center ? [center] : []}
              actionButtons={[{ title: 'نوبت‌دهی', outline: false, top_title: slotTopTitle(doctor.slot), url: suggestionBookingUrl(doctor) }]}
              eventTrigger={(element: string) => click(element)}
            />
          </div>
        );
      })}
    </div>
  );

  if (props.plain)
    return (
      <div className="flex flex-col gap-3" data-testid="university-inperson-suggestion">
        <Text fontWeight="bold" className="leading-6">
          {props.plain.title || heading}
        </Text>
        {props.plain.subtitle && (
          <Text fontSize="sm" className="leading-6 text-slate-600">
            {props.plain.subtitle}
          </Text>
        )}
        {list}
      </div>
    );
  return (
    <Card className={reserved} data-testid="university-inperson-suggestion">
      <Text fontWeight="bold" className="leading-6">
        {heading}
      </Text>
      {list}
    </Card>
  );
};

/** Hidden (and reported) on a render error instead of breaking the booking card around it. */
export const UniversityInPersonSuggestion = (props: Props) => (
  <ErrorBoundary
    // the profile's reserved place stays (a collapsing box would move the page); the booking page has none
    fallback={props.plain ? null : <ProfileEmptyBox link={props.emptyLink} failed />}
    onError={(error: Error) =>
      splunkInstance('search').sendEvent(
        buildUniversitySuggestionEvent(
          'error',
          { slug: props.ownSlug, placement: props.placement, context: props.context },
          { name: error?.name, message: String(error?.message ?? '').slice(0, 200) },
        ),
      )
    }
  >
    <Suggestion {...props} />
  </ErrorBoundary>
);

export default UniversityInPersonSuggestion;
