import { useAddSubuser } from '@/common/apis/services/auth/subuser/addSubuser';
import Modal from '@/common/components/atom/modal/modal';
import Skeleton from '@/common/components/atom/skeleton';
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import useModal from '@/common/hooks/useModal';
import classNames from '@/common/utils/classNames';
import type { UserInfo } from '@/modules/login/store/userInfo';
import { FormFields, PatinetProfileForm } from '@/modules/patient/views/form';
import { toast } from 'react-hot-toast';
import { faNationalCode, personName } from '../../functions/patient';

interface DabbehPatientPickerProps {
  people: UserInfo[];
  ownerId?: string;
  selectedId: string | null;
  onSelect: (person: UserInfo) => void;
  loading: boolean;
  /** Reads the account's people again (after one was added). */
  refresh: () => void;
}

/**
 * TP2 — «نوبت به نام» in the queue sheet: the account owner and their saved people, as the regular booking
 * flow lists them, and «فرد دیگر» to save someone new (the same form as there). Chosen once, here: the
 * queue books every slot it holds in this name and the confirm step only shows it.
 */
export const DabbehPatientPicker = ({ people, ownerId, selectedId, onSelect, loading, refresh }: DabbehPatientPickerProps) => {
  const addSubuser = useAddSubuser();
  const { handleOpen: openAdd, handleClose: closeAdd, modalProps: addProps } = useModal();

  const add = async (data: any) => {
    const res = await addSubuser.mutateAsync({
      cell: data.cell,
      family: data.family,
      name: data.name,
      national_code: data.national_code,
      is_foreigner: data.is_foreigner ? '1' : '0',
      is_foreigner_web: data.is_foreigner,
      ...(data.gender && { gender: data.gender?.value }),
    } as Parameters<typeof addSubuser.mutateAsync>[0]);
    if (res.data.status === ClinicStatus.SUCCESS) {
      refresh();
      closeAdd();
      if (res.data.result?.id) onSelect(res.data.result as UserInfo);
      return;
    }
    if (res.data.status !== ClinicStatus.FORM_VALIDATION) toast.error(res.data.message);
  };

  return (
    <div className="flex flex-col gap-2 mt-4" data-testid="dabbeh-patient-picker">
      <span className="text-[13px] font-bold text-slate-600">نوبت به نام</span>
      {loading && !people.length ? (
        <Skeleton w="100%" h="3.5rem" rounded="lg" />
      ) : (
        <div className="overflow-hidden border border-solid rounded-xl border-slate-200" role="radiogroup" aria-label="نوبت به نام">
          {people.map((person, index) => {
            const on = String(person.id) === String(selectedId);
            return (
              <button
                key={person.id ?? index}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onSelect(person)}
                data-testid="dabbeh-patient-option"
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
                  <b className="text-sm font-bold truncate text-slate-800">{personName(person) || 'بدون نام'}</b>
                  {person.national_code && <small className="text-xs text-slate-500">کد ملی {faNationalCode(person.national_code)}</small>}
                </span>
                {String(person.id) === String(ownerId) && (
                  <span className="px-2 text-[11.5px] font-semibold rounded-full text-slate-500 bg-slate-100">خودم</span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              addSubuser.reset();
              openAdd();
            }}
            data-testid="dabbeh-patient-other"
            className={classNames(
              'flex items-center w-full gap-2.5 px-3.5 py-3 text-[13px] font-bold text-right bg-white border-0 border-solid text-primary',
              people.length > 0 && 'border-t border-slate-100',
            )}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
            فرد دیگر
          </button>
        </div>
      )}
      <p className="m-0 text-xs leading-[1.8] text-slate-500">نوبتی که از این صف می‌رسد، به نام همین بیمار ثبت می‌شود.</p>
      {/* on top of the queue sheet: a nested sheet, so dragging this form never moves or closes the one below */}
      <Modal name="dabbeh-new-patient" title="کاربر جدید" nested {...addProps}>
        <PatinetProfileForm
          loading={addSubuser.isLoading}
          onSubmit={add}
          fields={['NAME', 'FAMILY', 'GENDER', 'NATIONAL_CODE', 'CELL', 'IS_FOREIGNER'] as FormFields}
          errorsField={{ ...addSubuser.data?.data?.details }}
        />
      </Modal>
    </div>
  );
};

export default DabbehPatientPicker;
