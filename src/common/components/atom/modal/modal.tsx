import useSheetHistory from '@/common/hooks/useSheetHistory';
import { DsDrawer } from '@/modules/doctorHome/components/DsDrawer';
import useResponsive from '@/common/hooks/useResponsive';
import classNames from '@/common/utils/classNames';
import CloseIcon from '../../icons/close';

/** بالاتر از شیت‌های معمولی داشبورد (level 0) تا لاگین/پرداخت روی آن‌ها دیده شود */
const MODAL_LEVEL = 5;

export interface ModalProps {
  isOpen: boolean;
  onClose: (_?: any) => void;
  children: React.ReactNode;
  title?: React.ReactNode;
  fullScreen?: boolean;
  bodyClassName?: string;
  className?: string;
  noHeader?: boolean;
  noScroll?: boolean;
  noLine?: boolean;
  /** نام شیت در آدرس (`?sheets=<name>`) — دکمهٔ بازگشت مرورگر آن را می‌بندد */
  name?: string;
}

/**
 * مودال سراسری سایت — همان باتم‌شیت داشبورد پزشک (`DsDrawer`): موبایل شیت کشیدنی از پایین،
 * دسکتاپ پنل وسط صفحه. باز بودنش در آدرس ثبت می‌شود و Back مرورگر آن را می‌بندد.
 */
export const Modal = (props: ModalProps) => {
  const { title, isOpen, onClose, children, fullScreen, bodyClassName, className, noHeader = false, noScroll = false, name } = props;
  const { isDesktop } = useResponsive();

  useSheetHistory(isOpen, onClose, name ?? 'modal');

  return (
    <DsDrawer
      open={isOpen}
      onOpenChange={next => !next && onClose()}
      title={typeof title === 'string' ? title : undefined}
      level={MODAL_LEVEL}
      fullHeight={fullScreen}
      className={classNames('!p-0', { 'overflow-visible': noScroll }, className)}
    >
      {!noHeader && (
        <div className="flex items-center justify-between gap-3 px-5 pb-3 border-b border-slate-100 md:pt-4">
          <div className="font-bold leading-8 line-clamp-1">{title}</div>
          {!isDesktop && (
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="-ml-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-600 active:bg-slate-100"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
      <div
        className={classNames(
          'p-5 flex-grow no-scroll pb-[max(1.25rem,env(safe-area-inset-bottom))]',
          noScroll ? 'overflow-visible' : 'overflow-auto',
          bodyClassName,
        )}
      >
        {children}
      </div>
    </DsDrawer>
  );
};

export default Modal;
