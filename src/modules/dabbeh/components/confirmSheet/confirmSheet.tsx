import Modal from '@/common/components/atom/modal/modal';
import classNames from '@/common/utils/classNames';
import type { UserInfo } from '@/modules/login/store/userInfo';
import { formatOfferVisit } from '../../functions/formatDateTime';
import type { DabbehMembership } from '../../types';
import { faNationalCode, personName } from '../../functions/patient';
import { usePatients } from '../../usePatients';
import { DoctorAvatar, PrimaryButton } from '../shared';

interface DabbehConfirmSheetProps {
  isOpen: boolean;
  onClose: () => void;
  seat: DabbehMembership;
  /** «۱۷ دقیقه و ۵۲ ثانیه» left of the hold (the card's own countdown); null once it ran out. */
  countdown: string | null;
  /** The last two minutes: the time turns orange, as on the card. */
  urgent?: boolean;
  busy: boolean;
  /** Books the held slot for the person locked on the seat. */
  onConfirm: (person: UserInfo) => void;
  /** That person is no longer among the account's people: the regular booking form books the held slot. */
  onOtherPerson: () => void;
}

const PersonIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="8" r="3.6" />
    <path d="M5 20c1.2-3.6 3.8-5.4 7-5.4s5.8 1.8 7 5.4" />
  </svg>
);

/**
 * TP5 — «تأیید و ثبت نوبت»: the held slot (doctor, clinic, time) and whose name it is booked in — chosen
 * when joining the queue and only shown here — then the final button with the time left above it.
 */
export const DabbehConfirmSheet = ({ isOpen, onClose, seat, countdown, urgent, busy, onConfirm, onOtherPerson }: DabbehConfirmSheetProps) => {
  // a seat from before «نوبت به نام» was asked books for the account owner, as it always did
  const patients = usePatients(isOpen && !!seat.patient);
  const lockedId = seat.patient?.id ?? (patients.owner.id ? String(patients.owner.id) : null);
  const person = patients.find(lockedId);
  // the saved person was removed from the account since joining: nobody to book directly for
  const missing = !!seat.patient && patients.loaded && !person;
  // the owner's name only for a seat that is the owner's (a saved person's never falls back to it)
  const name = personName(person) || (seat.patient ? seat.patient.name || 'بیمار انتخاب‌شده' : personName(patients.owner));
  // the clinic the slot is in, never the specialty
  const clinic = seat.doctor.centerName;

  return (
    <Modal name="dabbeh-confirm" title="تأیید و ثبت نوبت" isOpen={isOpen} onClose={onClose} bodyClassName="!p-0">
      <div className="flex flex-col" data-testid="dabbeh-confirm-sheet">
        <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
          <div className="border border-solid rounded-xl border-slate-200">
            <div className="flex items-center gap-3 px-3.5 py-3">
              <DoctorAvatar src={seat.doctor.avatar} name={seat.doctor.name} size={42} />
              <span className="flex flex-col min-w-0">
                <b className="text-sm font-bold truncate text-slate-800">دکتر {seat.doctor.name}</b>
                {clinic && <small className="text-xs truncate text-slate-500">{clinic}</small>}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-3.5 py-3 text-sm border-0 border-t border-solid border-slate-100">
              <span className="text-slate-500">زمان نوبت:</span>
              <b className="font-bold text-slate-800" data-testid="dabbeh-confirm-visit">
                {formatOfferVisit(seat.offer)}
              </b>
            </div>
            <div className="flex items-center gap-3 px-3.5 py-3 border-0 border-t border-dashed border-slate-200" data-testid="dabbeh-confirm-patient">
              <span className="flex items-center justify-center rounded-[10px] w-[42px] h-[42px] shrink-0 bg-slate-50 text-slate-600">
                <PersonIcon />
              </span>
              <span className="flex flex-col min-w-0">
                <small className="text-xs text-slate-500">نوبت به نام</small>
                <b className="text-sm font-bold truncate text-slate-800">
                  {name}
                  {person?.national_code && <span className="text-xs font-normal text-slate-500"> · کد ملی {faNationalCode(person.national_code)}</span>}
                </b>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 px-5 pt-3 pb-5 border-0 border-t border-solid border-slate-100">
          {/* the time left: one quiet line right above the button */}
          <span className="text-xs text-center text-slate-500" data-testid="dabbeh-confirm-countdown" aria-live="off">
            {countdown ? (
              <>
                <b className={classNames('font-bold', urgent ? 'text-orange-700' : 'text-primary')}>{countdown}</b> تا پایان مهلت تأیید
              </>
            ) : (
              'مهلت تأیید این نوبت تمام شد'
            )}
          </span>
          {/* the person's details not loaded (or gone): the regular form books the same held slot */}
          <PrimaryButton
            chevron={false}
            onClick={() => (person?.id && !missing ? onConfirm(person) : missing ? onOtherPerson() : undefined)}
            loading={busy || (patients.loading && !person)}
            disabled={!countdown}
            testId="dabbeh-confirm-book"
          >
            ثبت نهایی نوبت
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
};

export default DabbehConfirmSheet;
