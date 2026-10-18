import ChevronIcon from '@/common/components/icons/chevron';
import { sendDoctorProfileEvent } from '@/modules/profile/events/nightBatEvents';
import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { faNumber } from '../../constants';
import { useMounted } from '../../prototype';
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

/**
 * TP1 — the small box under «زمان اعلام نوبت‌های جدید» in the full-capacity card (same size as the red
 * notice above it). For a patient already in this doctor's queue it shows the seat instead (TP1b).
 * Rendered only where the rollout allows it (see ../../rollout.ts).
 */
export const JabazEntry = ({ doctor, doctorId }: JabazEntryProps) => {
  const mounted = useMounted();
  const [isOpen, setOpen] = useSheetOpen(state => [state.isOpen, state.setOpen]);
  const membership = useJabazStore(state => state.memberships[doctor.slug]);
  const shownSheetRef = useRef(false);
  if (isOpen) shownSheetRef.current = true;

  const shownRef = useRef(false);
  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    sendDoctorProfileEvent('jabaz_entry', 'shown', { slug: doctor.slug, doctor_id: doctorId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpen = () => {
    setOpen(true);
    sendDoctorProfileEvent('jabaz_entry', 'click', { slug: doctor.slug, doctor_id: doctorId, in_queue: !!membership });
  };

  const inQueue = mounted && !!membership;

  return (
    <section
      data-testid="jabaz-entry"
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
              جایگاه شما در صف: <b className="font-bold text-primary">نفر {faNumber(membership.position)}</b>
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
      <JabazTestTools doctorUserId={doctor.userId} />
      {/* mounted from the first open on, so closing still animates */}
      {(isOpen || shownSheetRef.current) && <JabazQueueSheet isOpen={isOpen} onClose={() => setOpen(false)} doctor={doctor} />}
    </section>
  );
};

export default JabazEntry;
