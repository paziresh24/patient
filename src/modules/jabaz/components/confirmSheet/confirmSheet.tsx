import { useGetSubuser } from '@/common/apis/services/auth/subuser/getSubuser';
import Modal from '@/common/components/atom/modal/modal';
import classNames from '@/common/utils/classNames';
import { UserInfo, useUserInfoStore } from '@/modules/login/store/userInfo';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useEffect, useState } from 'react';
import { formatVisit } from '../../functions/formatDateTime';
import type { JabazMembership } from '../../types';
import { DoctorAvatar, PrimaryButton } from '../shared';

interface JabazConfirmSheetProps {
  isOpen: boolean;
  onClose: () => void;
  seat: JabazMembership;
  /** «۱۷:۵۲» left of the hold (the card's own countdown). */
  countdown: string;
  busy: boolean;
  /** Books the held slot for this person (the account owner or one of their saved people). */
  onConfirm: (person: UserInfo) => void;
  /** Someone not saved yet: the regular booking form for the held slot adds them there. */
  onOtherPerson: () => void;
}

/** «۰۰۱۲***۴۵۶» — enough to tell the people apart, not the whole number. */
const maskNationalCode = (code?: string) =>
  code && code.length >= 7 ? digitsEnToFa(`${code.slice(0, 4)}***${code.slice(-3)}`) : code ? digitsEnToFa(code) : '';

/**
 * TP5 — «تأیید و ثبت نوبت»: the held slot (doctor and time), whose name it is booked in, and the final
 * button with the time left beside it. The same choice of person as the regular booking flow; anyone not
 * saved yet goes on to that flow's form.
 */
export const JabazConfirmSheet = ({ isOpen, onClose, seat, countdown, busy, onConfirm, onOtherPerson }: JabazConfirmSheetProps) => {
  const owner = useUserInfoStore(state => state.info);
  const { data, mutate } = useGetSubuser();
  const [selected, setSelected] = useState<string | undefined>(owner.id);

  useEffect(() => {
    if (isOpen) mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  useEffect(() => {
    if (!selected && owner.id) setSelected(owner.id);
  }, [owner.id, selected]);

  const saved: UserInfo[] = ((data?.data?.result as UserInfo[] | undefined) ?? []).filter(person => person.id && person.id !== owner.id);
  // the account owner first (always signed in by the time this opens), then their saved people
  const people = owner.id ? [owner, ...saved] : saved;
  const chosen = people.find(person => person.id === selected) ?? people[0] ?? owner;
  const clinic = seat.doctor.centerName || seat.doctor.expertise;

  return (
    <Modal name="jabaz-confirm" title="تأیید و ثبت نوبت" isOpen={isOpen} onClose={onClose} bodyClassName="!p-0">
      <div className="flex flex-col" data-testid="jabaz-confirm-sheet">
        <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
          <div className="border border-solid rounded-xl border-slate-200">
            <div className="flex items-center gap-3 px-3.5 py-3">
              <DoctorAvatar src={seat.doctor.avatar} name={seat.doctor.name} size={42} />
              <span className="flex flex-col min-w-0">
                <b className="text-sm font-bold truncate text-slate-800">دکتر {seat.doctor.name}</b>
                {clinic && <small className="text-xs truncate text-slate-500">{clinic}</small>}
              </span>
            </div>
            <div className="flex items-center gap-3 px-3.5 py-3 border-0 border-t border-dashed border-slate-200">
              <span className="flex items-center justify-center w-[42px] h-[42px] rounded-[10px] bg-[#F8FAFB] text-slate-600 shrink-0" aria-hidden>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="5" width="16" height="15" rx="2.5" />
                  <path d="M4 10h16M9 3v4M15 3v4" />
                </svg>
              </span>
              <b className="text-sm font-bold text-slate-800" data-testid="jabaz-confirm-visit">
                {formatVisit(seat.offer?.visitAt)}
              </b>
            </div>
            {/* the deadline belongs to the held slot: right under its time */}
            <div className="flex items-center gap-3 px-3.5 py-3 border-0 border-t border-dashed border-slate-200">
              <span className="flex items-center justify-center w-[42px] h-[42px] rounded-[10px] bg-[#EFF3FF] text-primary shrink-0" aria-hidden>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="13" r="8" />
                  <path d="M12 9v4l2.5 1.5M9.5 2.5h5" />
                </svg>
              </span>
              <span className="flex flex-col" data-testid="jabaz-confirm-countdown">
                <b className="text-sm font-extrabold tracking-wide text-primary">{countdown}</b>
                <small className="text-xs text-slate-500">تا پایان مهلت تأیید</small>
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-bold text-slate-600">نوبت به نام</span>
            <div className="overflow-hidden border border-solid rounded-xl border-slate-200" role="radiogroup" aria-label="نوبت به نام">
              {people.map((person, index) => {
                const on = person.id === chosen.id;
                return (
                  <button
                    key={person.id ?? index}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setSelected(person.id)}
                    data-testid="jabaz-confirm-person"
                    className={classNames(
                      'flex items-center w-full gap-3 px-3.5 py-2.5 text-right bg-white border-0 border-solid',
                      index > 0 && 'border-t border-slate-100',
                    )}
                  >
                    <span
                      className={classNames(
                        'flex items-center justify-center w-5 h-5 border-2 border-solid rounded-full shrink-0',
                        on ? 'border-primary' : 'border-slate-300',
                      )}
                    >
                      {on && <span className="w-2.5 h-2.5 rounded-full bg-primary" />}
                    </span>
                    <span className="flex flex-col flex-1 min-w-0">
                      <b className="text-sm font-bold truncate text-slate-800">
                        {person.name} {person.family}
                      </b>
                      {person.national_code && <small className="text-xs text-slate-500">کد ملی {maskNationalCode(person.national_code)}</small>}
                    </span>
                    {person.id === owner.id && <span className="px-2 text-[11.5px] font-semibold rounded-full text-slate-500 bg-slate-100">خودم</span>}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={onOtherPerson}
                data-testid="jabaz-confirm-other"
                className="flex items-center w-full gap-2.5 px-3.5 py-3 text-[13px] font-bold text-right bg-white border-0 border-t border-solid border-slate-100 text-primary"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M12 5v14M5 12h14" />
                </svg>
                فرد دیگر
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 px-5 pt-3 pb-5 border-0 border-t border-solid border-slate-100">
          {/* nobody to book for yet (no saved person): the regular form asks for the name */}
          <PrimaryButton chevron={false} onClick={() => (chosen.id ? onConfirm(chosen) : onOtherPerson())} loading={busy} testId="jabaz-confirm-book">
            ثبت نهایی نوبت
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
};

export default JabazConfirmSheet;
