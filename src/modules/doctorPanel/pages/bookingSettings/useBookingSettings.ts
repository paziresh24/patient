import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchBookingCenters, loadBookingSettingsBundle } from '../../apis/bookingSettings';
import {
  isActiveOfficeBookingCenter,
  isOnlinePaymentActive,
  isOnlineVisitBookingCenter,
  normalizeBookingCenters,
  parseBookingDateRange,
  parseRefundHours,
  type BookingCenter,
} from './utils';

/** Nelson shows the online-visit center (5532) in this page's picker only behind this GrowthBook flag. */
export const ONLINE_VISIT_PICKER_FEATURE = 'booking-settings-online-visit-picker';

export const bookingKeys = {
  centers: (userId: number) => ['panel', 'bookingSettings', 'centers', userId] as const,
  settings: (userId: number, centerId: string) => ['panel', 'bookingSettings', 'settings', userId, centerId] as const,
};

const readDeepLinkCenterId = (): string | null => {
  const params = new URLSearchParams(window.location.search);
  return (params.get('center_id') ?? params.get('centerId'))?.trim() || null;
};

/**
 * Centers + the selected center + its settings. As in Nelson the center is chosen by the doctor (picker) unless
 * a `center_id` deep link names it; there is no auto-selection of a single center.
 */
export const useBookingSettings = () => {
  const storeUserId = useUserInfoStore(s => s.info?.id);
  const userCenters = useUserInfoStore(s => s.info?.provider?.centers);
  const includeOnlineVisit = useFeatureIsOn(ONLINE_VISIT_PICKER_FEATURE);
  const userId = storeUserId ? Number(storeUserId) : 0;

  const [pickedId, setPickedId] = useState<string | null>(null);
  useEffect(() => {
    setPickedId(readDeepLinkCenterId());
  }, []);

  // The account's own centers are already in the user store: good enough to render rows before drprofile answers.
  const placeholder = useMemo(() => (Array.isArray(userCenters) ? normalizeBookingCenters(userCenters) : undefined), [userCenters]);
  const centersQuery = useQuery(bookingKeys.centers(userId), async () => normalizeBookingCenters(await fetchBookingCenters(userId)), {
    enabled: userId > 0,
    staleTime: 5 * 60_000,
    placeholderData: placeholder?.length ? placeholder : undefined,
    keepPreviousData: true,
  });
  const centers = useMemo(
    () => (centersQuery.data ?? []).filter(center => includeOnlineVisit || !isOnlineVisitBookingCenter(center)),
    [centersQuery.data, includeOnlineVisit],
  );

  const requestedId = pickedId;
  const selectedCenter = useMemo<BookingCenter | null>(() => {
    const requested = requestedId ? centers.find(center => String(center.id) === String(requestedId)) : undefined;
    return requested ?? null;
  }, [centers, requestedId]);

  const selectCenter = useCallback((id: string) => {
    setPickedId(id);
  }, []);

  const selectedId = selectedCenter ? String(selectedCenter.id) : null;
  const isOnline = isOnlineVisitBookingCenter(selectedCenter);
  const hasActiveOfficeBooking = selectedCenter != null && isActiveOfficeBookingCenter(selectedCenter);

  const settingsQuery = useQuery(bookingKeys.settings(userId, selectedId ?? ''), () => loadBookingSettingsBundle(userId, selectedId as string), {
    enabled: userId > 0 && selectedId != null && !isOnline,
    staleTime: 60_000,
  });

  const settings = useMemo(() => {
    const bundle = settingsQuery.data;
    if (!bundle) return null;
    return {
      range: parseBookingDateRange(bundle.bookingDateRange),
      refundHours: parseRefundHours(bundle.refundDelay),
      onlinePaymentActive: isOnlinePaymentActive(bundle.onlinePayment),
    };
  }, [settingsQuery.data]);

  return {
    userId,
    centers,
    centersLoading: centersQuery.data == null && (centersQuery.isInitialLoading || userId === 0),
    centersError: centersQuery.isError && centersQuery.data == null,
    refetchCenters: centersQuery.refetch,
    selectedCenter,
    selectCenter,
    isOnline,
    hasActiveOfficeBooking,
    settings,
    settingsLoading: settingsQuery.isInitialLoading,
    settingsError: settingsQuery.isError,
    refetchSettings: settingsQuery.refetch,
  };
};

export type BookingSettingsState = ReturnType<typeof useBookingSettings>;
