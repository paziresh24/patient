import Modal from '@/common/components/atom/modal';
import { useEffect, useState } from 'react';
import { PanelPrimaryButton } from '../../../components/ui';
import { PanelCheckbox } from '../../vacation/components/ui';
import { DISPLAY_ORDER, getDayName } from '../helpers';

/** «تکرار برای دیگر روزها»: bottom sheet with a checkbox per other weekday, like nelson. */
export const CopySheet = ({ sourceDay, onApply, onClose }: { sourceDay: number | null; onApply: (days: Set<number>) => void; onClose: () => void }) => {
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  useEffect(() => setSelected(new Set()), [sourceDay]);
  const targets = DISPLAY_ORDER.filter(day => day !== sourceDay);
  const all = targets.every(day => selected.has(day));
  const toggle = (day: number) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });

  return (
    <Modal isOpen={sourceDay != null} onClose={onClose} title={sourceDay != null ? `کپی ساعت کاری ${getDayName(sourceDay)}` : ''} name="workhours-copy">
      <p className="mb-2 text-[12.5px] leading-5 text-[#767c86]">روزهایی که می‌خواهید این ساعت کاری برایشان اعمال شود:</p>
      <div className="border-b border-black/[0.06] pb-1">
        <PanelCheckbox checked={all} onChange={() => setSelected(all ? new Set() : new Set(targets))} label="انتخاب همه" />
      </div>
      {targets.map(day => (
        <PanelCheckbox key={day} checked={selected.has(day)} onChange={() => toggle(day)} label={getDayName(day)} />
      ))}
      <div className="mt-4">
        <PanelPrimaryButton disabled={selected.size === 0} onClick={() => onApply(selected)}>
          اعمال
        </PanelPrimaryButton>
      </div>
    </Modal>
  );
};
