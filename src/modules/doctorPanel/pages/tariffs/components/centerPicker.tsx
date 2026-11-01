import { PanelCenterChooser, PanelCenterSelect } from '../../../components/centerSelect';
import type { TariffCenter } from '../utils';

const cleanName = (name: string) => name.replace(/\u200c|\u200d|\ufeff/g, '').trim() || 'مرکز';
const toItem = (center: TariffCenter) => ({ id: center.id, name: cleanName(center.name), address: center.address });

export const TariffCenterChooser = ({ centers, onSelect }: { centers: TariffCenter[]; onSelect: (id: string) => void }) => (
  <PanelCenterChooser instruction="مرکزی که می‌خواهید خدمات آن را ویرایش کنید، انتخاب کنید" centers={centers.map(toItem)} onSelect={onSelect} />
);

export const TariffCenterSelect = ({ centers, selectedId, onSelect }: { centers: TariffCenter[]; selectedId: string | number; onSelect: (id: string) => void }) => (
  <PanelCenterSelect centers={centers.map(toItem)} selectedId={selectedId} onSelect={onSelect} />
);
