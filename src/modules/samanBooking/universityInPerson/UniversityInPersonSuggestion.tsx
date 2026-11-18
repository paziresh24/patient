import { samanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import { search } from '@/common/apis/services/search/search';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import Card from '@/common/components/atom/card';
import ErrorBoundary from '@/common/components/layouts/errorBoundary';
import Skeleton from '@/common/components/atom/skeleton';
import Text from '@/common/components/atom/text/text';
import { splunkInstance } from '@/common/services/splunk';
import RecommendCard from '@/modules/booking/components/recommend/card/card';
import { formatSamanAvailabilityTime } from '@/modules/booking/functions/mapSamanAvailabilityToCenters';
import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildUniversitySuggestionEvent,
  UNIVERSITY_SUGGESTION_REF,
  UniversitySuggestionEventType,
  UniversitySuggestionPlacement,
} from './events';
import {
  bookableSuggestions,
  BookableSuggestion,
  expertisesOf,
  SAMAN_BATCHES,
  SAMAN_CHECKED,
  UniversityContext,
  universityCandidates,
} from './rank';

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
  placement: UniversitySuggestionPlacement;
  /**
   * Booking page: no card around it, and these lines above the list instead of the card heading. They are
   * part of the component so that nothing is left on screen when nobody is bookable.
   */
  plain?: { title: string; subtitle?: string };
}

/**
 * Search requests: the doctor's own university centers (tiers 1–2) and two university-wide lists of his
 * specialty (tiers 3–4) — the index's `university` filter and the city's hospital doctors, since the
 * index's `university_name` is missing for about half of a hospital's doctors (center 272, 2026-11-18);
 * rank.ts keeps only hits with a center of the university (UNIVERSITY_OF_CENTER).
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

export const useUniversityInPersonSuggestion = ({ context, expertises, ownSlug, ownName, citySlug, placement }: Props) => {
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
      searchSettled ? universityCandidates(hits, context, ownExpertises, ownSlug, Math.floor(Date.now() / 1000), ownName) : [],
    [searchSettled, hits, context, ownExpertises, ownSlug, ownName],
  );
  // Saman in batches: the next SAMAN_CHECKED only when nobody of the previous ones is bookable, at most
  // SAMAN_BATCHES — Isfahan has 40+ candidates per specialty and the bookable ones are often past the first 8
  // (live check 2026-11-18: 5 of 11 profiles found someone in 8, 10 of 11 when all were checked).
  const [batches, setBatches] = useState(1);
  const checked = candidates.slice(0, SAMAN_CHECKED * batches);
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
  const batchDoctors = useMemo(
    () => (searchSettled && samanSettled ? bookableSuggestions(checked, availability.map(result => result.data)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searchSettled, samanSettled, checked, availability.map(result => result.dataUpdatedAt).join()],
  );
  const expand = searchSettled && samanSettled && !batchDoctors.length && candidates.length > checked.length && batches < SAMAN_BATCHES;
  useEffect(() => {
    if (expand) setBatches(count => count + 1);
  }, [expand]);
  const ready = searchSettled && samanSettled && !expand;
  const doctors = ready ? batchDoctors : [];

  const track = (type: UniversitySuggestionEventType, fields?: Record<string, unknown>) =>
    splunkInstance('search').sendEvent(buildUniversitySuggestionEvent(type, { slug: ownSlug, placement, context }, fields));

  const reported = useRef(false);
  useEffect(() => {
    if (reported.current || !ready) return;
    reported.current = true;
    const counts = { candidate_count: candidates.length, checked_count: checked.length };
    if (doctors.length) {
      track('view', {
        shown_doctors: doctors.map(doctor => doctor.slug),
        shown_tiers: doctors.map(doctor => doctor.tier),
        shown_centers: doctors.map(doctor => doctor.centerId),
        ...counts,
      });
    } else {
      const reason = searchFailed ? 'search_error' : !candidates.length ? 'no_candidate' : samanFailed ? 'saman_error' : 'no_bookable';
      track('empty', { reason, ...counts });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return { doctors, isLoading: !ready, track };
};

const centerName = (doctor: BookableSuggestion) =>
  (doctor.hit?.centers ?? []).find((center: any) => String(center?.id) === doctor.centerId)?.name as string | undefined;

/** The suggested doctor's page, tagged so a later booking can be traced to this suggestion. */
export const suggestionUrl = (doctor: BookableSuggestion) => {
  const base = String(doctor.hit?.url || `/dr/${doctor.slug}/`).split(/[?#]/)[0];
  return `${base}?ref=${UNIVERSITY_SUGGESTION_REF}`;
};

export const suggestionHeading = (doctors: BookableSuggestion[]) =>
  doctors.every(doctor => doctor.tier <= 2) ? 'نوبت حضوری از پزشکان همین مرکز درمانی' : 'نوبت حضوری از پزشکان همین دانشگاه';

const Suggestion = (props: Props) => {
  const { doctors, isLoading, track } = useUniversityInPersonSuggestion(props);
  if (isLoading) return props.plain ? <Skeleton w="100%" h="10rem" rounded="lg" /> : null;
  if (!doctors.length) return null;

  const list = (
    <RecommendCard
      listOfDoctors={doctors.map(doctor => ({
        id: doctor.slug,
        image: doctor.hit?.image,
        displayName: doctor.hit?.title ?? doctor.hit?.display_name,
        displayExpertise: doctor.hit?.display_expertise,
        displayAddress: centerName(doctor),
        isBulk: !!doctor.hit?.is_bulk,
        isOnline: false,
        ratesCount: doctor.hit?.rates_count,
        rate: doctor.hit?.satisfaction ?? (doctor.hit?.star ? doctor.hit.star * 20 : 0),
        url: suggestionUrl(doctor),
        action: [
          {
            title: 'دریافت نوبت',
            description: doctor.slot ? `اولین نوبت: ${formatSamanAvailabilityTime(doctor.slot)}` : '',
            outline: false,
          },
        ],
      }))}
      clickRecommendEvent={(slug, element) => {
        const index = doctors.findIndex(doctor => doctor.slug === slug);
        const doctor = doctors[index];
        if (!doctor) return;
        track('click-doctor', { doctor: slug, position: index + 1, tier: doctor.tier, center_id: doctor.centerId, slot: doctor.slot, element });
      }}
    />
  );

  if (props.plain)
    return (
      <div className="flex flex-col gap-3" data-testid="university-inperson-suggestion">
        <Text fontWeight="bold" className="leading-6">
          {props.plain.title}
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
    <Card className="!rounded-none md:!rounded-lg space-y-3" data-testid="university-inperson-suggestion">
      <Text fontWeight="bold" className="leading-6">
        {suggestionHeading(doctors)}
      </Text>
      {list}
    </Card>
  );
};

/** Hidden (and reported) on a render error instead of breaking the booking card around it. */
export const UniversityInPersonSuggestion = (props: Props) => (
  <ErrorBoundary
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
