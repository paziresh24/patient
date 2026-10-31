import { apiGatewayClient } from '@/common/apis/client';
import { splunkInstance } from '@/common/services/splunk';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

/** GrowthBook flag: ask the patient where the refund of a canceled booking goes. */
export const REFUND_DESTINATION_CHOICE_FLAG = 'refund-destination-choice';

export type RefundDestination = 'wallet' | 'original_rail';

export interface RefundDestinationOption {
  id: RefundDestination;
  available: boolean;
}

/** Katibe: GET /katibe/v1/receipts/bookings/{book_id}/refund-destination */
export interface RefundDestinationInfo {
  status: boolean;
  book_id: string;
  rail: 'paymentgateway' | 'mellatgateway' | 'snapppay' | 'direct-debit' | 'wallet' | null;
  options: RefundDestinationOption[];
  suggested: RefundDestination | null;
  auto_refund_split_payment: boolean;
}

const path = (bookId: string) => `/katibe/v1/receipts/bookings/${encodeURIComponent(bookId)}/refund-destination`;

export const getRefundDestination = async (bookId: string): Promise<RefundDestinationInfo> => {
  const { data } = await apiGatewayClient.get(path(bookId), { timeout: 5000 });
  return data;
};

export const putRefundDestination = async ({ bookId, destination }: { bookId: string; destination: RefundDestination }) => {
  const { data } = await apiGatewayClient.put(path(bookId), { destination }, { timeout: 5000 });
  return data;
};

/** Label of the payment method the money came from ("original rail"). */
export const originalRailLabel = (rail: RefundDestinationInfo['rail']) => {
  switch (rail) {
    case 'paymentgateway':
    case 'mellatgateway':
      return 'کارت بانکی';
    default:
      return 'روش پرداخت اولیه';
  }
};

/** Why the choice was not shown when the patient cancelled (sent to Splunk, see `commit`). */
export type RefundChoiceHiddenReason =
  | 'flag_off'
  | 'no_book'
  | 'not_eligible'
  | 'loading'
  | 'service_error'
  | 'status_false'
  | 'single_option';

const track = (type: string, event: Record<string, unknown>) =>
  splunkInstance('booking-v2').sendEvent({ group: 'refund-destination', type, event, keepalive: true });

/**
 * Refund destination choice inside the cancel modal (behind REFUND_DESTINATION_CHOICE_FLAG).
 * Shown only when the flag is on, the booking is known to be paid and refundable (`eligible`)
 * and Katibe offers more than one destination. Otherwise — and whenever the service fails —
 * nothing is requested or shown and the cancel flow is exactly today's.
 * The choice is saved for this booking only (Katibe stores no global preference).
 */
export const useRefundDestinationChoice = ({
  bookId,
  isOpen,
  eligible,
  context,
}: {
  bookId?: string;
  isOpen: boolean;
  eligible: boolean;
  /** Inputs of `eligible` (policy fields, visit type), logged when the choice stays hidden. */
  context?: Record<string, unknown>;
}) => {
  const isFlagOn = useFeatureIsOn(REFUND_DESTINATION_CHOICE_FLAG);
  const active = isFlagOn && isOpen && eligible && !!bookId;
  const [selected, setSelected] = useState<RefundDestination | null>(null);
  const inFlight = useRef(false);

  const query = useQuery(['refundDestination', bookId], () => getRefundDestination(bookId as string), {
    enabled: active,
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 0,
    cacheTime: 0,
  });
  const save = useMutation(putRefundDestination);

  const available = (query.data?.options ?? []).filter(option => option.available).map(option => option.id);
  const showChoice = active && query.isSuccess && query.data?.status === true && available.length > 1;

  useEffect(() => {
    if (!isOpen) setSelected(null);
  }, [isOpen]);

  useEffect(() => {
    if (showChoice && !selected) setSelected(query.data?.suggested === 'wallet' ? 'wallet' : 'original_rail');
  }, [showChoice, selected, query.data?.suggested]);

  const hiddenReason = (): RefundChoiceHiddenReason => {
    if (!isFlagOn) return 'flag_off';
    if (!bookId) return 'no_book';
    if (!eligible) return 'not_eligible';
    if (query.isError) return 'service_error';
    if (!query.isSuccess) return 'loading';
    if (query.data?.status !== true) return 'status_false';
    return 'single_option';
  };

  /** Saves the choice before cancel. `false` = do not cancel (not saved, or already saving). */
  const commit = async (): Promise<boolean> => {
    if (!showChoice) {
      // The patient cancels without seeing the choice: record why, so a hidden dialog is never a guess.
      const error = query.error as { response?: { status?: number }; code?: string; message?: string } | null;
      track('hidden', {
        book_id: bookId ?? null,
        reason: hiddenReason(),
        options: available,
        rail: query.data?.rail ?? null,
        http_status: error?.response?.status ?? null,
        error_code: error?.code ?? null,
        error_message: error?.message ?? null,
        ...context,
      });
      return true;
    }
    if (!selected || !bookId) return true;
    if (inFlight.current) return false;
    inFlight.current = true;
    let ok = false;
    try {
      const res = await save.mutateAsync({ bookId, destination: selected });
      ok = res?.status === true;
    } catch {
      ok = false;
    } finally {
      inFlight.current = false;
    }
    track('choice', {
      book_id: bookId,
      rail: query.data?.rail ?? null,
      options: available,
      suggested: query.data?.suggested ?? null,
      selected,
      saved: ok,
    });
    return ok;
  };

  return {
    showChoice,
    /** GET while the modal opens, or PUT in flight: keep the cancel buttons busy. */
    isLoading: (active && query.isFetching) || save.isLoading,
    options: available,
    railLabel: originalRailLabel(query.data?.rail ?? null),
    selected,
    setSelected,
    commit,
  };
};

export type RefundDestinationChoiceState = ReturnType<typeof useRefundDestinationChoice>;
