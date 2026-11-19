import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { raviApisClient } from '@/common/apis/client';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import {
  REVIEWS_PAGE_SIZE,
  fetchAppointmentDate,
  fetchAvgWaiting,
  fetchCenterName,
  fetchDoctorRate,
  fetchDoctorReviews,
  fetchInsights,
  fetchMyDoctorSlug,
  fetchSummaryText,
} from './api';

const KEY = 'doctorReviews';
const DAY = 24 * 60 * 60 * 1000;

/** Slug from the signed-in session; ravi's own answer wins, the profile store is the fallback. */
export const useMyDoctorSlug = () => {
  const storeSlug = useUserInfoStore(state => state.info?.provider?.slug);
  const query = useQuery([KEY, 'slug'], fetchMyDoctorSlug, { retry: 0, staleTime: 10 * 60 * 1000 });
  return { slug: query.data ?? storeSlug ?? undefined, isLoading: query.isLoading };
};

export const useDoctorReviewsList = (enabled: boolean) =>
  useInfiniteQuery([KEY, 'list'], ({ pageParam = 0 }) => fetchDoctorReviews(pageParam), {
    enabled,
    retry: 1,
    refetchOnWindowFocus: false,
    getNextPageParam: (last, pages) => {
      const done = last.isLastPage === true || last.items.length < REVIEWS_PAGE_SIZE || last.rawCount === 0;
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
export const useInsights = (enabled: boolean) =>
  useQuery([KEY, 'insights'], async () => (await fetchInsights()) ?? false, { enabled, retry: 0, staleTime: 10 * 60 * 1000 });

export const useSummary = (slug: string | undefined, enabled: boolean) =>
  useQuery([KEY, 'summary', slug], async () => {
    const output = await fetchSummaryText(slug!);
    if (!output) throw new Error('empty');
    return output;
  }, { enabled: Boolean(slug) && enabled, retry: 0, staleTime: 10 * 60 * 1000 });
