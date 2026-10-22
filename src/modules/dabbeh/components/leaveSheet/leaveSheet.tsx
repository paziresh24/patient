import Modal from '@/common/components/atom/modal/modal';
import { faSeat } from '../../constants';
import { formatDate } from '../../functions/formatDateTime';
import { isSubscriptionActive, useDabbehStore } from '../../store/dabbehStore';
import type { DabbehMembership } from '../../types';

interface DabbehLeaveSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  membership: DabbehMembership;
  /** Leaving is on its way (up to the queue call's 12 s): the button says so and takes no second tap. */
  busy?: boolean;
}

/** TP5d — confirm leaving a doctor's queue. */
export const DabbehLeaveSheet = ({ isOpen, onClose, onConfirm, membership, busy = false }: DabbehLeaveSheetProps) => {
  const subscription = useDabbehStore(state => state.subscription);
  const active = isSubscriptionActive(subscription);
  return (
    <Modal name="dabbeh-leave" title="خروج از صف انتظار" isOpen={isOpen} onClose={onClose} bodyClassName="!p-0">
      <div className="flex flex-col" data-testid="dabbeh-leave-sheet">
        <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
          <div className="flex flex-col gap-1.5">
            <span className="text-[15px] font-bold">از صف دکتر {membership.doctor.name} خارج می‌شوید؟</span>
            <span className="text-[13px] leading-[1.9] text-slate-500">
              جایگاه شما <b className="font-bold text-primary">({faSeat(membership.position)})</b> حذف می‌شود و نوبت‌های این پزشک دیگر برای
              شما رزرو نمی‌شود.
            </span>
            {active && subscription?.endsAt && (
              <span className="text-[13px] leading-[1.9] text-slate-500" data-testid="dabbeh-leave-subscription">
                اشتراک شما تا {formatDate(subscription.endsAt, true)} فعال می‌ماند و در این مدت می‌توانید در صف پزشک دیگری قرار بگیرید.
              </span>
            )}
          </div>
        </div>
        <div className="flex gap-3 px-5 pt-3 pb-4 border-0 border-t border-solid border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-12 text-sm font-bold text-white border border-solid rounded-lg bg-primary border-primary"
          >
            ماندن در صف
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            data-testid="dabbeh-leave-confirm"
            className="flex-1 h-12 text-sm font-bold text-red-500 bg-white border border-red-500 border-solid rounded-lg disabled:opacity-70"
          >
            {busy ? 'لطفاً صبر کنید…' : 'خروج از صف'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default DabbehLeaveSheet;
