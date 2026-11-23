import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { raviApisClient } from '@/common/apis/client';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import {
  REVIEWS_PAGE_SIZE,
  fetchAllRatings,
  fetchAppointmentDate,
  fetchAvgWaiting,
  fetchCenterName,
  fetchDoctorRate,
  fetchDoctorReviews,
  fetchInsights,
  fetchMyDoctor,
  fetchSummaryText,
} from './api';

const KEY = 'doctorReviews';
const DAY = 24 * 60 * 60 * 1000;

/**
 * The signed-in doctor: ravi's own answer wins, the profile store is the fallback.
 * doctorUserId is whose replies count as «پاسخ پزشک» (the store's id when ravi does not say).
 */
export const useMyDoctor = () => {
  const store = useUserInfoStore(state => state.info);
  const query = useQuery([KEY, 'me'], fetchMyDoctor, { retry: 0, staleTime: 10 * 60 * 1000 });
  const slug = query.data?.slug ?? store?.provider?.slug ?? undefined;
  const doctorUserId = query.data?.userId ?? (store?.id != null ? String(store.id) : undefined);
  return { slug, doctorUserId, isLoading: query.isLoading };
};

export const useDoctorReviewsList = (enabled: boolean) =>
  useInfiniteQuery([KEY, 'list'], ({ pageParam = 0 }) => fetchDoctorReviews(pageParam), {
    enabled,
    retry: 1,
    refetchOnWindowFocus: false,
    getNextPageParam: (last, pages) => {
      // rawCount (replies included) is what the server returned for `limit`; filtered items would end paging early.
      const done = last.isLastPage === true || last.rawCount < REVIEWS_PAGE_SIZE;
      return done ? undefined : pages.length * REVIEWS_PAGE_SIZE;
    },
  });

export const useDoctorRate = (slug?: string) =>
  useQuery([KEY, 'rate', slug], () => fetchDoctorRate(slug!), { enabled: Boolean(slug), retry: 0, staleTime: 5 * 60 * 1000 });

export const useAvgWaiting = (slug?: string) =>
  useQuery([KEY, 'waiting', slug], () => fetchAvgWaiting(slug!), { enabled: Boolean(slug), retry: 0, staleTime: 5 * 60 * 1000 });

export const useCenterName = (centerId?: string) =>
  useQuery([KEY, 'center', centerId], () => fetchCenterName(centerId!), { enabled: Boolean(centerId), retry: 0, staleTime: DAY });

export const useAppointmentDate = (bookId?: string) =>
  useQuery([KEY, 'appointment', bookId], () => fetchAppointmentDate(bookId!), { enabled: Boolean(bookId), retry: 0, staleTime: DAY });

export const usePatientFullName = (userId?: string) =>
  useQuery(
    [KEY, 'patient', userId],
    async () => {
      const { data } = await raviApisClient.get('/ravi/v1/patient-name', { params: { user_id: userId } });
      const patient = Array.isArray(data) ? data[0] : data;
      return patient?.name ? [patient.name, patient.family].filter(Boolean).join(' ') : null;
    },
    { enabled: Boolean(userId), retry: 0, staleTime: DAY },
  );

/** Resolves to null when the doctor is outside the insights pilot — then the legacy summary shows. */
/** All the doctor's ratings (newest 1,000 at most), read once for the star distribution. */
export const useAllRatings = (enabled: boolean) =>
  useQuery([KEY, 'allRatings'], fetchAllRatings, { enabled, retry: 1, staleTime: 10 * 60 * 1000, refetchOnWindowFocus: false });

export const useInsights = (enabled: boolean) =>
  useQuery([KEY, 'insights'], async () => (await fetchInsights()) ?? false, { enabled, retry: 0, staleTime: 10 * 60 * 1000 });

export const useSummary = (slug: string | undefined, enabled: boolean) =>
  useQuery([KEY, 'summary', slug], async () => {
    const output = await fetchSummaryText(slug!);
    if (!output) throw new Error('empty');
    return output;
  }, { enabled: Boolean(slug) && enabled, retry: 0, staleTime: 10 * 60 * 1000 });
