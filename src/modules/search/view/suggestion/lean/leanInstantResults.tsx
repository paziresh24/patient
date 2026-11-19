/* Instant results for the home island (lazy chunk, only while `is_instant_search_enabled` is on): the same Plasmic
 * subtree, in the bridge. §۳.۲۸ */
import SearchResultSimple from '.plasmic/SearchResultSimple';
import { LeanBridgeWithGrowthbook as LeanBridge } from './leanBridgeGrowthbook';

const LeanInstantResults = (props: any) => (
  <LeanBridge>
    <SearchResultSimple {...props} />
  </LeanBridge>
);

export default LeanInstantResults;
