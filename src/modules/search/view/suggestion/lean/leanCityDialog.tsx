/* The city picker for the home island (lazy chunk): the box's own dialog, in the bridge. §۳.۲۸ */
import SearchBoxCityDialog from '../searchBox/searchBoxCityDialog';
import { LeanBridgeWithGrowthbook as LeanBridge } from './leanBridgeGrowthbook';

const LeanCityDialog = (props: any) => (
  <LeanBridge>
    <SearchBoxCityDialog {...props} />
  </LeanBridge>
);

export default LeanCityDialog;
