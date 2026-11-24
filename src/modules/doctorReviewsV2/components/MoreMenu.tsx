import { useEffect, useRef, useState } from 'react';
import { DotsIcon } from './icons';
import { ICON_BTN, MENU, MENU_ITEM } from './styles';

export interface MenuAction {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

/** The ⋮ button with its popover menu (closes on outside tap / Escape). */
export const MoreMenu = ({ label, actions, className = '' }: { label: string; actions: MenuAction[]; className?: string }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => !ref.current?.contains(event.target as Node) && setOpen(false);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative flex-none self-start ${className}`}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen(value => !value)} className={ICON_BTN}>
        <DotsIcon />
      </button>
      {open && (
        <div role="menu" className={`${MENU} left-0 top-full min-w-[10rem]`}>
          {actions.map(action => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className={`${MENU_ITEM} ${action.danger ? 'text-[#ef4444]' : 'text-[#2b2f33]'}`}
              onClick={() => {
                setOpen(false);
                action.onSelect();
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
