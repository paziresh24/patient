import classNames from '@/common/utils/classNames';
import Link from 'next/link';
import { MenuItem } from '../menuItem';

// One leaf of a group: a soft pill, easy to hit with a thumb. `highlight` marks the "see all / start here" pill.
const SidebarItemV2 = ({ title, link, newTab, highlight, closeSidebar }: MenuItem & { closeSidebar: () => void }) => {
  return (
    <Link
      prefetch={false}
      href={link ?? '#'}
      className={classNames(
        'inline-flex items-center rounded-full border px-3.5 py-2 text-[13px] leading-5 no-underline transition-colors',
        highlight
          ? 'border-transparent bg-primary/10 font-medium text-primary active:bg-primary/20'
          : 'border-slate-200 bg-white text-slate-700 active:border-primary/40 active:bg-primary/5 active:text-primary',
      )}
      title={title?.trim()}
      target={newTab ? '_blank' : undefined}
      rel={newTab ? 'noopener noreferrer' : undefined}
      onClick={closeSidebar}
    >
      {title?.trim()}
    </Link>
  );
};

export default SidebarItemV2;
