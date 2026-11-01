import { growthbook, isEnabledGrowthbook } from '@/common/growthbook/client';
import { useFeatureValue } from '@growthbook/growthbook-react';
import { useEffect } from 'react';

/** GrowthBook JSON feature: v2 prescribing deep link (default off = legacy dr.paziresh24.com path), like nelson. */
export const PRESCRIPTION_V2_FEATURE = 'my-patients-prescription-v2';

type PrescriptionV2Payload = { enabled?: unknown };

const isRecord = (value: unknown): value is PrescriptionV2Payload => value != null && typeof value === 'object' && !Array.isArray(value);

const parsePayload = (raw: unknown): PrescriptionV2Payload | null => {
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      return isRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return isRecord(raw) ? raw : null;
};

/** The rule of the `my-patients-prescription-v2` flag targets the doctor's `user_id`. */
export function useDoctorGrowthBookAttributes(userId: number | string | null | undefined) {
  useEffect(() => {
    if (!isEnabledGrowthbook || userId == null || userId === '') return;
    growthbook.setAttributes({ ...growthbook.getAttributes(), user_id: userId });
  }, [userId]);
}

export function usePrescriptionV2Enabled(): boolean {
  const raw = useFeatureValue<any>(PRESCRIPTION_V2_FEATURE, null) as unknown;
  return parsePayload(raw)?.enabled === true;
}
