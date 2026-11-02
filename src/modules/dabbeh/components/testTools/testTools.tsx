import Modal from '@/common/components/atom/modal/modal';
import useModal from '@/common/hooks/useModal';
import classNames from '@/common/utils/classNames';
import { useRouter } from 'next/router';
import { DABBEH_HOLD_MINUTES, DABBEH_QUEUE_AHEAD, DABBEH_ROUTES, faNumber } from '../../constants';
import { useMounted } from '../../prototype';
import { isQueueApi } from '../../api';
import { isDabbehRolloutSlug } from '../../rollout';
import { isSubscriptionActive, useDabbehStore } from '../../store/dabbehStore';

/**
 * Testing aid for the rollout user while there is no Dabbeh backend: puts the seat in the states the
 * service will produce (released appointment, missed hold, ended subscription), empties the queue, or
 * shows the failed-payment page. Appears only after someone has joined and paid once on the rollout
 * profile (a seat on this device) — so a tester gets it after one real run-through, and nobody sees it before.
 */
export const DabbehTestTools = ({
  placement = 'bottom',
}: {
  placement?: 'bottom' | 'top';
  /** Kept for callers; the gate is the seat. */
  doctorUserId?: string;
}) => {
  const router = useRouter();
  const mounted = useMounted();
  const { handleOpen, handleClose, modalProps } = useModal();
  const memberships = useDabbehStore(state => state.memberships);
  const subscription = useDabbehStore(state => state.subscription);
  const draft = useDabbehStore(state => state.draft);
  const queueAhead = useDabbehStore(state => state.queueAhead);
  const setState = useDabbehStore(state => state.setState);
  const setQueueAhead = useDabbehStore(state => state.setQueueAhead);
  const setDraft = useDabbehStore(state => state.setDraft);
  const reset = useDabbehStore(state => state.reset);

  const seat = Object.values(memberships).find(item => isDabbehRolloutSlug(item.doctor.slug));
  const doctor = seat?.doctor ?? (draft && isDabbehRolloutSlug(draft.slug) ? draft : null);
  // only after one full run-through on the rollout profile (joined and paid ⇒ a seat on this device)
  // with the queue service the states are real: nothing to fake
  if (!mounted || !seat || isQueueApi()) return null;

  const current = !seat ? null : !isSubscriptionActive(subscription) ? 'expired' : seat.status;
  const states = [
    { key: 'waiting', label: 'در صف' },
    { key: 'offered', label: `نوبت آزاد شد (${faNumber(DABBEH_HOLD_MINUTES)} دقیقه)` },
    { key: 'missed', label: 'پایان مهلت تأیید' },
    { key: 'expired', label: 'پایان اشتراک' },
  ] as const;

  const Row = ({ active, label, onClick }: { active?: boolean; label: string; onClick: () => void }) => (
    <button
      type="button"
      onClick={onClick}
      className={classNames('flex items-center justify-between w-full h-11 px-3 text-sm text-right bg-white border border-solid rounded-lg', {
        'border-primary text-primary font-bold': active,
        'border-slate-200 text-slate-700': !active,
      })}
    >
      {label}
      {active && <span className="w-2 h-2 rounded-full bg-primary" />}
    </button>
  );

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        data-testid="dabbeh-test-tools"
        className={classNames('fixed z-20 px-3 text-xs font-bold text-white rounded-full shadow-card left-3 h-9 bg-slate-800/90', {
          'bottom-[84px]': placement === 'bottom',
          'top-[64px]': placement === 'top',
        })}
      >
        ابزار تست صف
      </button>
      <Modal name="dabbeh-test-tools" title="ابزار تست صف" isOpen={modalProps.isOpen} onClose={handleClose}>
        <div className="flex flex-col gap-4">
          {seat ? (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-slate-500">وضعیت صف دکتر {seat.doctor.name}</span>
              {states.map(item => (
                <Row
                  key={item.key}
                  active={current === item.key}
                  label={item.label}
                  onClick={() => {
                    setState(seat.doctor.slug, item.key);
                    handleClose();
                    if (router.pathname !== DABBEH_ROUTES.myTurns.replace(/\/$/, '')) router.push(DABBEH_ROUTES.myTurns);
                  }}
                />
              ))}
            </div>
          ) : (
            <span className="text-[13px] leading-[1.8] text-slate-500">هنوز در صفی نیستید. از صفحهٔ پزشک وارد صف شوید تا وضعیت‌ها اینجا فعال شوند.</span>
          )}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold text-slate-500">صف پزشک</span>
            <Row
              active={queueAhead === 0}
              label={queueAhead === 0 ? 'صف خالی است (برگرداندن به ۱۲ نفر)' : 'خالی کردن صف (نمایش «اولین نفر صف باشید»)'}
              onClick={() => setQueueAhead(queueAhead === 0 ? DABBEH_QUEUE_AHEAD : 0)}
            />
            {doctor && (
              <Row
                label="نمایش صفحهٔ پرداخت ناموفق"
                onClick={() => {
                  setDraft(doctor);
                  handleClose();
                  router.push(`${DABBEH_ROUTES.receipt}?slug=${encodeURIComponent(doctor.slug)}&payment=failed`);
                }}
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              reset();
              handleClose();
            }}
            className="h-11 text-sm font-bold text-red-500 bg-white border border-red-500 border-solid rounded-lg"
          >
            پاک کردن همه (اشتراک و صف‌ها)
          </button>
        </div>
      </Modal>
    </>
  );
};

export default DabbehTestTools;
