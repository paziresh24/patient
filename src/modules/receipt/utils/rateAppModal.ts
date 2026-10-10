export interface RateAppModalConditions {
  isPwa: boolean;
  isActiveTurn: boolean;
  isFeatureOn: boolean;
  showPromoteApp: boolean;
  isBookRequest: boolean;
  hasRateableStore: boolean;
}

export const shouldOpenRateAppModal = ({ isPwa, isActiveTurn, isFeatureOn, showPromoteApp, isBookRequest }: RateAppModalConditions) =>
  isPwa && isActiveTurn && isFeatureOn && showPromoteApp && !isBookRequest;
