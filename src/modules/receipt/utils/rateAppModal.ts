import { isRateableStore } from '@/common/hooks/usePwa';

export interface RateAppModalConditions {
  isPwa: boolean;
  isActiveTurn: boolean;
  isFeatureOn: boolean;
  showPromoteApp: boolean;
  isBookRequest: boolean;
  /** localStorage `app:download_source` as it is when the decision is made. */
  downloadSource: string | null;
}

export const shouldOpenRateAppModal = ({
  isPwa,
  isActiveTurn,
  isFeatureOn,
  showPromoteApp,
  isBookRequest,
  downloadSource,
}: RateAppModalConditions) => isPwa && isActiveTurn && isFeatureOn && showPromoteApp && !isBookRequest && isRateableStore(downloadSource);
