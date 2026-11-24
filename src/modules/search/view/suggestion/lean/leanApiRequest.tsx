/* Fragment `ApiRequest` for the home island's suggestion list (lazy chunk): the same component, in the bridge. §۳.۲۸ */
import { ApiRequest } from '@/common/fragment/components/api-request';
import { LeanBridge } from './leanBridge';

const LeanApiRequest = (props: any) => (
  <LeanBridge>
    <ApiRequest {...props} />
  </LeanBridge>
);

export default LeanApiRequest;
