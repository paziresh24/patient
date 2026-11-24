import Logo from '@/common/components/atom/logo';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import BackDropV2 from './backdropV2';
import { MenuItem } from '../menuItem';
import SidebarNavV2 from './sidebarNavV2';
const Transition = dynamic(() => import('@/common/components/atom/transition'));

interface SidebarProps {
  closeSidebar: () => void;
  isOpen: boolean;
  menus: Array<
    MenuItem & {
      id: number;
    }
  >;
}
const SidebarV2 = ({ menus, closeSidebar, isOpen }: SidebarProps) => {
  useEffect(() => {
    if (isOpen) {
      return document.body.classList.add('overflow-hidden');
    } else {
      document.body.classList.remove('overflow-hidden');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnLinkClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest?.('[data-mobile-sidebar]')) return;
      if (!target.closest('a')) return;
      closeSidebar();
    };
    document.addEventListener('click', closeOnLinkClick, true);
    return () => document.removeEventListener('click', closeOnLinkClick, true);
  }, [isOpen, closeSidebar]);

  return (
    <>
      <Transition match={isOpen} animation="fade" className="absolute">
        <BackDropV2 action={closeSidebar} />
      </Transition>

      <Transition
        match={isOpen}
        duration={240}
        animation="left"
        data-mobile-sidebar=""
        role="dialog"
        aria-modal="true"
        aria-label="منو"
        className="fixed bottom-0 right-0 top-0 z-infinity flex w-[84%] max-w-[340px] flex-col rounded-l-3xl bg-white text-slate-800 shadow-2xl"
      >
        <div className="flex items-center justify-between px-6 pb-2 pt-6">
          <span className="text-base font-bold text-slate-900">منو</span>
          <button
            type="button"
            onClick={closeSidebar}
            aria-label="بستن منو"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-none bg-slate-100 text-slate-600 transition-colors active:bg-slate-200"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <ul className="m-0 flex-1 list-none space-y-0.5 overflow-y-auto px-3 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {menus.map(menu => (
            <SidebarNavV2 key={menu.id} menu={menu} closeSidebar={closeSidebar} />
          ))}
        </ul>
        <div className="flex items-center justify-center border-t border-slate-100 py-5 opacity-80">
          <Logo fontSize="sm" width={36} height={36} />
        </div>
      </Transition>
    </>
  );
};

export default SidebarV2;
