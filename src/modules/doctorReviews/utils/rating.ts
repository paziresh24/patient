export const RATE_SUBMETRICS = [
  { key: 'quality_of_treatment', label: 'رسیدگی پزشک و مشخص بودن مسیر درمان' },
  { key: 'doctor_encounter', label: 'برخورد پزشک' },
  { key: 'explanation_of_issue', label: 'توضیح پزشک درباره‌ی درمان و بیماری' },
] as const;

export const METRIC_ORDER = ['quality_of_treatment', 'doctor_encounter', 'explanation_of_issue', 'waiting_time'] as const;

/** Below this overall score a review is private to the doctor. */
export const LOW_RATING_THRESHOLD = 3.5;

const average = (values: number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);

export const computeOverallRate = (rate?: Record<string, unknown> | null) => {
  if (!rate) return null;
  return average(
    RATE_SUBMETRICS.map(({ key }) => Number(rate[key])).filter(value => Number.isFinite(value)),
  );
};

export const computeCardRate = (review?: Record<string, unknown> | null) => {
  if (!review) return null;
  return average(
    RATE_SUBMETRICS.map(({ key }) => Number(review[key])).filter(value => Number.isFinite(value) && value > 0),
  );
};

export const isLowRating = (review: Record<string, unknown>) => {
  const rate = computeCardRate(review);
  return rate != null && rate < LOW_RATING_THRESHOLD;
};

export const normalizeRateResponse = (data: any): Record<string, number> | null => {
  if (!data || typeof data !== 'object') return null;
  if (Array.isArray(data.list)) return data.list[0] ?? null;
  if (data.data && typeof data.data === 'object' && !Array.isArray(data.data)) return data.data;
  if ('quality_of_treatment' in data || 'doctor_encounter' in data) return data;
  return null;
};
