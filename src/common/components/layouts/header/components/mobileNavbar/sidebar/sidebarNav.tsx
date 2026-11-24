import ChevronIcon from '@/common/components/icons/chevron';
import classNames from '@/common/utils/classNames';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useClickAway } from 'react-use';
import { sendMenuEvent } from '../menuEvents';
import { MenuItem } from './menuItem';
import SidebarItem from './sidebarItem';

const SidebarNav = ({ menu, closeSidebar }: { menu: MenuItem; closeSidebar: () => void }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useClickAway(
    ref,
    () => {
      if (open) {
        setOpen(false);
      }
    },
    ['click'],
  );

  if (menu.sub_menu?.length === 1) {
    const fristItem = menu.sub_menu[0];
    return (
      <li className="px-3 border-b border-slate-200">
        <Link
          prefetch={false}
          href={fristItem.link ?? '#'}
          className="flex items-center justify-between py-3 text-sm cursor-pointer"
          title={fristItem.title}
          target={fristItem.newTab ? '_blank' : undefined}
          rel={fristItem.newTab ? 'noopener noreferrer' : undefined}
          onClick={closeSidebar}
        >
          {fristItem.title}
        </Link>
      </li>
    );
  }

  return (
    <li className="border-b border-slate-200" ref={ref}>
      <div
        onClick={() => {
          if (!open) sendMenuEvent('group_open', { title: menu.title?.trim() });
          setOpen(prev => !prev);
        }}
        className="flex items-center justify-between px-3 py-3 text-sm cursor-pointer"
      >
        {menu.title}
        <ChevronIcon dir={`${open ? 'bottom' : 'left'}`} />
      </div>

      {menu?.sub_menu && open && (
        <ul className={classNames('font-normal overflow-auto max-h-64')}>
          {menu.sub_menu.map((item, index) => {
            return (
              <SidebarItem
                key={index}
                title={item.title}
                link={item.link}
                newTab={item.newTab}
                sub_menu={item?.sub_menu}
                closeSidebar={closeSidebar}
              />
            );
          })}
        </ul>
      )}
    </li>
  );
};

export default SidebarNav;
