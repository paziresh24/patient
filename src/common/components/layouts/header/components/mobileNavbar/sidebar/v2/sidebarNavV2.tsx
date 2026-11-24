import ChevronIcon from '@/common/components/icons/chevron';
import classNames from '@/common/utils/classNames';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useClickAway } from 'react-use';
import { MenuItem } from '../menuItem';
import SidebarItemV2 from './sidebarItemV2';

const hideScrollbar = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

const SidebarNavV2 = ({ menu, closeSidebar, depth = 0 }: { menu: MenuItem; closeSidebar: () => void; depth?: number }) => {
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

  const isTop = depth === 0;
  const rowClass = classNames(
    'flex w-full items-center justify-between rounded-2xl text-slate-800 transition-colors active:bg-slate-50',
    isTop ? 'px-3 py-3.5 text-[15px] font-medium' : 'bg-white px-3.5 py-3 text-[14px]',
  );

  if (isTop && menu.sub_menu?.length === 1) {
    const fristItem = menu.sub_menu[0];
    return (
      <li className="list-none">
        <Link
          prefetch={false}
          href={fristItem.link ?? '#'}
          className={classNames(rowClass, 'cursor-pointer no-underline')}
          title={fristItem.title?.trim()}
          target={fristItem.newTab ? '_blank' : undefined}
          rel={fristItem.newTab ? 'noopener noreferrer' : undefined}
          onClick={closeSidebar}
        >
          {fristItem.title?.trim()}
        </Link>
      </li>
    );
  }

  const items = menu.sub_menu ?? [];
  const leaves = items.filter(item => !item.sub_menu?.length);
  const groups = items.filter(item => item.sub_menu?.length);

  return (
    <li className="list-none" ref={ref}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={() => setOpen(prev => !prev)}
        onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setOpen(prev => !prev)}
        className={classNames(rowClass, 'cursor-pointer', open && isTop && 'bg-slate-50')}
      >
        {menu.title?.trim()}
        <ChevronIcon dir={open ? 'bottom' : 'left'} width="7" height="10" className="text-slate-400" />
      </div>

      {open && (
        <div className={classNames('mt-1 rounded-2xl bg-slate-50 p-2.5', isTop ? 'mb-2' : 'mb-1.5 border border-slate-100')}>
          <div className={classNames('flex flex-col gap-2', isTop && 'max-h-[52vh] overflow-y-auto', hideScrollbar)}>
            {items.length === 0 && (
              <div className="flex flex-wrap gap-2" aria-busy="true">
                {[84, 64, 104, 72, 92, 56].map((w, i) => (
                  <span key={i} className="h-9 animate-pulse rounded-full bg-slate-200/70" style={{ width: w }} />
                ))}
              </div>
            )}
            {(leaves.length > 0 || (depth > 0 && menu.link)) && (
              <div className="flex flex-wrap gap-2">
                {depth > 0 && menu.link && (
                  <SidebarItemV2 title="مشاهدهٔ همه" link={menu.link} newTab={menu.newTab} highlight closeSidebar={closeSidebar} />
                )}
                {leaves.map((item, index) => (
                  <SidebarItemV2 key={index} {...item} closeSidebar={closeSidebar} />
                ))}
              </div>
            )}
            {groups.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {groups.map((item, index) => (
                  <SidebarNavV2 key={index} menu={item} closeSidebar={closeSidebar} depth={depth + 1} />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </li>
  );
};

export default SidebarNavV2;
