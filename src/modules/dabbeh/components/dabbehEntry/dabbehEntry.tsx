import ChevronIcon from '@/common/components/icons/chevron';
import { sendDoctorProfileEvent } from '@/modules/profile/events/nightBatEvents';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { DABBEH_ROUTES, faSeat } from '../../constants';
import { useDabbehDemand } from '../../demand';
import { isQueueApi } from '../../api';
import { useMounted } from '../../prototype';
import { useQueueSync } from '../../queue';
import { queueEnabled } from '../../useQueueEnabled';
import { useDabbehStore } from '../../store/dabbehStore';
import type { DabbehDoctor } from '../../types';

const DabbehQueueSheet = dynamic(() => import('../queueSheet/queueSheet'));
const DabbehTestTools = dynamic(() => import('../testTools/testTools'), { ssr: false });

/** Open state outside the card: the profile remounts the booking card while it loads, which must not close the sheet. */
const useSheetOpen = create<{ isOpen: boolean; setOpen: (isOpen: boolean) => void }>(set => ({
  isOpen: false,
  setOpen: isOpen => set({ isOpen }),
}));

export interface DabbehEntryProps {
  doctor: DabbehDoctor;
  doctorId?: string;
  /** Sokan preview only: shown without asking the service (its sample doctors have no queue) and without syncing. */
  preview?: boolean;
}

const StopwatchIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M12 9.5v4l2.5 1.5M9.5 2.5h5M12 2.5V6" />
  </svg>
);

/**
 * TP1 — the box under «زمان اعلام نوبت‌های جدید» in the full-capacity card. For a patient already in this
 * doctor's queue it shows the seat instead (TP1b). Rendered only where the rollout allows it (../../rollout.ts).
 *
 * For a doctor the appointment-odds service measures as high-competition, the box first shows the service's
 * own line about earlier users (see ../../demand.ts), then the queue — help for an overloaded doctor, not a
 * sale of appointments.
 */
export const DabbehEntry = ({ doctor, doctorId, preview = false }: DabbehEntryProps) => {
  const router = useRouter();
  const mounted = useMounted();
  const [isOpen, setOpen] = useSheetOpen(state => [state.isOpen, state.setOpen]);
  const membership = useDabbehStore(state => state.memberships[doctor.slug]);
  const demand = useDabbehDemand(doctor.slug, doctor.releaseAt);
  const shownSheetRef = useRef(false);
  if (isOpen) shownSheetRef.current = true;
  // with the queue service: shown while the service has not answered yet (the profile shows the «full» card
  // meanwhile, so the box is never missing from it) and while it has this doctor's queue on; gone on «off»
  const [enabled, setEnabled] = useState<boolean | null>(preview || !isQueueApi() ? true : null);
  useEffect(() => {
    if (preview || !isQueueApi()) return;
    let cancelled = false;
    // the same answer the profile card asked for (one request)
    queueEnabled(doctor.slug).then(answer => !cancelled && setEnabled(answer));
    return () => {
      cancelled = true;
    };
  }, [doctor.slug, preview]);
  useQueueSync(enabled === true && !preview);

  // events carry no slug (no slug/path/query in metrics); the doctor's id says which doctor
  const shownRef = useRef(false);
  useEffect(() => {
    if (enabled !== true || preview || shownRef.current) return;
    shownRef.current = true;
    sendDoctorProfileEvent('dabbeh_entry', 'shown', { doctor_id: doctorId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  const inQueue = mounted && !!membership;
  /** A slot is held for the patient right now: the box says so and leads to it in «نوبت‌های من». */
  const offered = inQueue && membership.status === 'offered' && !!membership.offer;

  const handleOpen = () => {
    sendDoctorProfileEvent('dabbeh_entry', 'click', { doctor_id: doctorId, in_queue: !!membership, demand: !!demand });
    if (offered) return void router.push(DABBEH_ROUTES.myTurns);
    setOpen(true);
  };

  // the service's own line for this doctor (no answer yet, or nothing to say → no line); pinned on the
  // rollout profile (see ../../demand.ts)
  const demandText = demand?.text ?? null;
  // always above the box, for everyone — in the queue too
  const showDemand = !!demandText;
  if (enabled === false) return null;

  return (
    <div className="flex flex-col gap-2" data-testid="dabbeh-entry" data-demand={showDemand ? '1' : undefined}>
      {/* above the box, not inside it: a fact about the doctor, the box is the offer */}
      {showDemand && (
        <span className="flex items-center gap-1 text-xs font-medium leading-5 text-amber-700" data-testid="dabbeh-demand">
          <span className="flex text-amber-600">
            <StopwatchIcon />
          </span>
          {demandText}
        </span>
      )}
      <section
        aria-labelledby="dabbeh-entry-title"
        className="flex items-center justify-between gap-3 px-3 py-2.5 border border-solid rounded-lg bg-[#F5F8FF] border-[#DCE5FF]"
      >
        <div className="flex flex-col min-w-0 gap-0.5">
          <span id="dabbeh-entry-title" className="text-sm font-bold text-[#2B2F33]">
            {offered ? 'نوبت آزاد شد' : inQueue ? 'شما در صف انتظار این پزشک هستید' : 'صف انتظار دریافت نوبت'}
          </span>
          <span className="text-xs text-slate-500">
            {inQueue ? (
              <>
                جایگاه شما در صف: <b className="font-bold text-primary">{faSeat(membership.position)}</b>
              </>
            ) : (
              'وارد صف نوبت‌دهی این پزشک شوید'
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={handleOpen}
          data-testid="dabbeh-entry-cta"
          className="flex items-center h-10 gap-2 pl-3 pr-3.5 text-xs font-bold text-white border border-solid rounded-lg shrink-0 whitespace-nowrap bg-primary border-primary"
        >
          {offered ? 'مشاهده نوبت' : inQueue ? 'مشاهده صف' : 'ورود به صف'}
          <ChevronIcon dir="left" />
        </button>
      </section>
      <DabbehTestTools doctorUserId={doctor.userId} />
      {/* mounted from the first open on, so closing still animates */}
      {(isOpen || shownSheetRef.current) && <DabbehQueueSheet isOpen={isOpen} onClose={() => setOpen(false)} doctor={doctor} />}
    </div>
  );
};

export default DabbehEntry;
