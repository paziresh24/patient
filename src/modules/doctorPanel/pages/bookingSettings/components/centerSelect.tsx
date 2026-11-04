import { PanelCenterChooser, PanelCenterSelect } from '../../../components/centerSelect';
import { bsT } from '../messages';
import type { BookingCenter } from '../utils';

export const centerName = (center: BookingCenter) => (String(center.id) === '5532' ? bsT('home', 'onlineTitle') : center.name);
const toItem = (center: BookingCenter) => ({ id: center.id, name: centerName(center), address: center.address });

export const CenterSelect = ({ centers, selected, onSelect }: { centers: BookingCenter[]; selected: BookingCenter; onSelect: (id: string) => void }) => (
  <PanelCenterSelect centers={centers.map(toItem)} selectedId={selected.id} onSelect={onSelect} />
);

export const CenterChooser = ({ centers, onSelect }: { centers: BookingCenter[]; onSelect: (id: string) => void }) => (
  <PanelCenterChooser instruction={bsT('page', 'centerSelectInstruction')} centers={centers.map(toItem)} onSelect={onSelect} />
);
