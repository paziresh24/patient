import Modal from '@/common/components/atom/modal/modal';
import { faNumber } from '../../constants';
import { formatDate } from '../../functions/formatDateTime';
import { isSubscriptionActive, useJabazStore } from '../../store/jabazStore';
import type { JabazMembership } from '../../types';
import * as scenes from '../scene/scenes';
import { Scene } from '../shared';

interface JabazLeaveSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  membership: JabazMembership;
}

/** TP5d — confirm leaving a doctor's queue: the picture shows «شما» out of the line beside the empty spot. */
export const JabazLeaveSheet = ({ isOpen, onClose, onConfirm, membership }: JabazLeaveSheetProps) => {
  const subscription = useJabazStore(state => state.subscription);
  const active = isSubscriptionActive(subscription);
  return (
    <Modal name="jabaz-leave" title="خروج از صف انتظار" isOpen={isOpen} onClose={onClose} bodyClassName="!p-0">
      <div className="flex flex-col" data-testid="jabaz-leave-sheet">
        <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
          <div className="px-2 pt-3 pb-1.5 border border-solid rounded-xl bg-[#F8FAFB] border-slate-200">
            <Scene svg={membership.position <= 1 ? scenes.leavingFirst : scenes.leaving} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[15px] font-bold">از صف دکتر {membership.doctor.name} خارج می‌شوید؟</span>
            <span className="text-[13px] leading-[1.9] text-slate-500">
              جایگاه شما <b className="font-bold text-primary">(نفر {faNumber(membership.position)})</b> حذف می‌شود و نوبت‌های این پزشک دیگر برای
              شما رزرو نمی‌شود.
            </span>
            {active && subscription && (
              <span className="text-[13px] leading-[1.9] text-slate-500" data-testid="jabaz-leave-subscription">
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
            data-testid="jabaz-leave-confirm"
            className="flex-1 h-12 text-sm font-bold text-red-500 bg-white border border-red-500 border-solid rounded-lg"
          >
            خروج از صف
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default JabazLeaveSheet;
