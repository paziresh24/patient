/** Plasmic `LocationSelectionScript` (city from IP / geolocation dialog), as today's home body renders it first. */
import { Fragment2 } from '@/common/fragment/fragment2';
import { PlasmicRootProvider } from '@plasmicapp/react-web';
import PlasmicLocationSelectionScript from '../../../../.plasmic/plasmic/paziresh_24_search/PlasmicLocationSelectionScript';

const LocationScriptIsland = () => (
  <PlasmicRootProvider disableLoadingBoundary>
    <Fragment2 Component={PlasmicLocationSelectionScript} name="LocationSelectionScript" />
  </PlasmicRootProvider>
);
export default LocationScriptIsland;
