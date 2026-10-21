import ChevronIcon from '@/common/components/icons/chevron';
import { sendDoctorProfileEvent } from '@/modules/profile/events/nightBatEvents';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { faNumber } from '../../constants';
import { useJabazDemand } from '../../demand';
import { isQueueApi } from '../../api';
import { useMounted } from '../../prototype';
import { fetchQueueSummary, useQueueSync } from '../../queue';
import { useJabazStore } from '../../store/jabazStore';
import type { JabazDoctor } from '../../types';

const JabazQueueSheet = dynamic(() => import('../queueSheet/queueSheet'));
const JabazTestTools = dynamic(() => import('../testTools/testTools'), { ssr: false });

/** Open state outside the card: the profile remounts the booking card while it loads, which must not close the sheet. */
const useSheetOpen = create<{ isOpen: boolean; setOpen: (isOpen: boolean) => void }>(set => ({
  isOpen: false,
  setOpen: isOpen => set({ isOpen }),
}));

export interface JabazEntryProps {
  doctor: JabazDoctor;
  doctorId?: string;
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
export const JabazEntry = ({ doctor, doctorId }: JabazEntryProps) => {
  const mounted = useMounted();
  const [isOpen, setOpen] = useSheetOpen(state => [state.isOpen, state.setOpen]);
  const membership = useJabazStore(state => state.memberships[doctor.slug]);
  const demand = useJabazDemand(doctor.slug, doctor.releaseAt);
  const shownSheetRef = useRef(false);
  if (isOpen) shownSheetRef.current = true;
  // with the queue service: shown only while the service has this doctor's queue on (and answers at all)
  const [enabled, setEnabled] = useState(!isQueueApi());
  useEffect(() => {
    if (!isQueueApi()) return;
    let cancelled = false;
    fetchQueueSummary(doctor.slug).then(summary => !cancelled && setEnabled(!!summary?.enabled));
    return () => {
      cancelled = true;
    };
  }, [doctor.slug]);
  useQueueSync(enabled);

  const shownRef = useRef(false);
  useEffect(() => {
    if (!enabled || shownRef.current) return;
    shownRef.current = true;
    sendDoctorProfileEvent('jabaz_entry', 'shown', { slug: doctor.slug, doctor_id: doctorId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  const handleOpen = () => {
    setOpen(true);
    sendDoctorProfileEvent('jabaz_entry', 'click', { slug: doctor.slug, doctor_id: doctorId, in_queue: !!membership, demand: !!demand });
  };

  const inQueue = mounted && !!membership;
  // only the service's own line, measured for this doctor: no answer yet, or nothing to say → no line
  // (a fixed sentence here would be a claim about this doctor without data)
  const demandText = demand?.text ?? null;
  const showDemand = !inQueue && !!demandText;
  if (!enabled) return null;

  return (
    <div className="flex flex-col gap-2" data-testid="jabaz-entry" data-demand={showDemand ? '1' : undefined}>
      {/* above the box, not inside it: a fact about the doctor, the box is the offer */}
      {showDemand && (
        <span className="flex items-center gap-1 text-xs font-medium leading-5 text-amber-700" data-testid="jabaz-demand">
          <span className="flex text-amber-600">
            <StopwatchIcon />
          </span>
          {demandText}
        </span>
      )}
      <section
        aria-labelledby="jabaz-entry-title"
        className="flex items-center justify-between gap-3 px-3 py-2.5 border border-solid rounded-lg bg-[#F5F8FF] border-[#DCE5FF]"
      >
        <div className="flex flex-col min-w-0 gap-0.5">
          <span id="jabaz-entry-title" className="text-sm font-bold text-[#2B2F33]">
            {inQueue ? 'شما در صف انتظار این پزشک هستید' : 'صف انتظار دریافت نوبت'}
          </span>
          <span className="text-xs text-slate-500">
            {inQueue ? (
              <>
                جایگاه شما در صف: <b className="font-bold text-primary">نفر {faNumber(membership.position)} ام</b>
              </>
            ) : (
              'عضو صف نوبت دهی این پزشک شوید'
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={handleOpen}
          data-testid="jabaz-entry-cta"
          className="flex items-center h-10 gap-2 pl-3 pr-3.5 text-xs font-bold text-white border border-solid rounded-lg shrink-0 whitespace-nowrap bg-primary border-primary"
        >
          {inQueue ? 'مشاهده صف' : 'ورود به صف'}
          <ChevronIcon dir="left" />
        </button>
      </section>
      <JabazTestTools doctorUserId={doctor.userId} />
      {/* mounted from the first open on, so closing still animates */}
      {(isOpen || shownSheetRef.current) && <JabazQueueSheet isOpen={isOpen} onClose={() => setOpen(false)} doctor={doctor} />}
    </div>
  );
};

export default JabazEntry;
