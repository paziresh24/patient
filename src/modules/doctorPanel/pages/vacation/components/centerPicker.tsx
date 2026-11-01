import { PanelCenterChooser, PanelCenterSelect } from '../../../components/centerSelect';
import type { PanelCenter } from '../../../apis/vacation';

const cleanName = (name: string) => name.replace(/\u200c|\u200d|\ufeff/g, '').trim() || 'مرکز';

export const getCenterName = (center: PanelCenter) => cleanName(String(center.name ?? ''));
const toItem = (center: PanelCenter) => ({ id: center.id, name: getCenterName(center), address: center.address });

export const CenterChooser = ({ centers, onSelect }: { centers: PanelCenter[]; onSelect: (center: PanelCenter) => void }) => (
  <PanelCenterChooser
    instruction="مرکزی که می‌خواهید برای آن مرخصی اعمال کنید را انتخاب کنید"
    centers={centers.map(toItem)}
    onSelect={id => {
      const center = centers.find(c => String(c.id) === id);
      if (center) onSelect(center);
    }}
  />
);

export const CenterSelectBox = ({ centers, selectedCenterId, onSelect }: { centers: PanelCenter[]; selectedCenterId: string | number; onSelect: (center: PanelCenter) => void }) => (
  <PanelCenterSelect
    centers={centers.map(toItem)}
    selectedId={selectedCenterId}
    onSelect={id => {
      const center = centers.find(c => String(c.id) === id);
      if (center) onSelect(center);
    }}
  />
);
