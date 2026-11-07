import { useEditSubuser } from '@/common/apis/services/auth/subuser/editSubuser';
import { usePatchUser } from '@/common/apis/services/auth/user/patchUser';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text/text';
import EditIcon from '@/common/components/icons/edit';
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import useModal from '@/common/hooks/useModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { FormFields, PatinetProfileForm } from '@/modules/patient/views/form';
import { useProfileDataStore } from '@/modules/profile/store/profileData';
import { useFeatureValue } from '@growthbook/growthbook-react';
import axios from 'axios';
import { ReactNode, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { defaultMessengers } from '../../constants/defaultMessengers';
import { uniqMessengers } from '../../functions/uniqMessengers';
import Select from '../select';

interface UserCardProps {
  name: string;
  family: string;
  cell?: string;
  email?: string;
  nationalCode: string;
  userId: string;
  gender: string;
  isForeigner: boolean;
  refetchData?: () => void;
  select: boolean;
  onSelect: (id: string, payload?: Record<string, unknown>) => void;
  type: 'user' | 'subUser';
  shouldShowMessengers: boolean;
  loading?: boolean;
  editable?: boolean;
  /** Optional analytics hook (finalize page); no personal data is passed. */
  onTrack?: (type: string, event?: Record<string, unknown>) => void;
  /** The account owner's card only: save the typed person as a family member instead of rewriting the account. */
  onSaveAsOtherPerson?: (data: any) => Promise<boolean>;
  /** The account owner's card only: open the "someone else" form. */
  onOtherPerson?: () => void;
  /** The account owner's card only: explain that the form writes to the login account. */
  identityNotice?: boolean;
  /** Rows shown inside the same card under the name (the visit-price preview's national code and insurance). */
  footer?: ReactNode;
  /** «ویرایش» as a pencil icon only. */
  compactEdit?: boolean;
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const normalizeDigits = (value?: string) =>
  String(value ?? '')
    .replace(/[۰-۹]/g, d => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/\D/g, '');

const LoadingWrapper = ({ children }: { children: ReactNode }) => {
  return (
    <div className="relative">
      <div className="absolute w-full h-[calc(100%+1px)] backdrop-blur-sm rounded-md overflow-hidden grid place-content-center"></div>
      {children}
    </div>
  );
};

export const UserCard = (props: UserCardProps) => {
  const {
    userId,
    name,
    family,
    email,
    nationalCode,
    isForeigner,
    gender,
    refetchData,
    select,
    onSelect,
    type,
    shouldShowMessengers,
    loading,
    editable,
    cell,
    onTrack,
    onSaveAsOtherPerson,
    onOtherPerson,
    identityNotice,
    footer,
    compactEdit,
  } = props;

  const editSubuser = useEditSubuser();
  const patchUser = usePatchUser();
  const { handleOpen, handleClose, modalProps } = useModal();
  const allMessenger = useProfileDataStore.getState().messenger;
  const messengers = useFeatureValue<any>('channeldescription', defaultMessengers);
  const doctorMessenger = Object.values(messengers).filter((item: any) =>
    uniqMessengers(allMessenger, Object.keys(messengers)).includes(item.type),
  );

  const userInfo = useUserInfoStore(state => state.info);
  const setUserInfo = useUserInfoStore(state => state.setUserInfo);

  const fields = useMemo(() => {
    if (type === 'subUser') {
      return ['NAME', 'FAMILY', 'GENDER', 'NATIONAL_CODE', 'CELL', 'IS_FOREIGNER'];
    }

    return ['NAME', 'FAMILY', 'GENDER', 'NATIONAL_CODE', 'IS_FOREIGNER'];
  }, [type]);

  const isForeignerBasedOnTimezone = useMemo(() => {
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return timezone !== 'Asia/Tehran';
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!name) {
      onTrack?.('user_edit_open', { user_type: type, auto: true });
      handleOpen();
    }
  }, []);

  const handleEditUser = async (data: any) => {
    if (type === 'user') {
      // The account already belongs to someone with a national code: a different code is another
      // person, not a correction. Save them as a family member; the account stays as it is.
      const typed = normalizeDigits(data.national_code);
      const own = normalizeDigits(nationalCode);
      if (onSaveAsOtherPerson && own && typed && typed !== own) {
        onTrack?.('user_edit_redirect_other_person', { user_type: type });
        if (await onSaveAsOtherPerson(data)) handleClose();
        return;
      }
      try {
        const { is_foreigner, cell, ...userData } = data;
        await patchUser.mutateAsync({
          ...userData,
          user_id: userId,
          gender: userData.gender.value,
        });

        handleClose();
        onTrack?.('user_edit_submit', { user_type: type, result: 'success' });
        return setUserInfo({
          ...userInfo,
          ...data,
          gender: data.gender.value,
          cell: userInfo?.cell,
        });
      } catch (error) {
        onTrack?.('user_edit_submit', { user_type: type, result: 'error' });
        if (axios.isAxiosError(error)) {
          toast.error(error.response?.data?.message);
        }
      }
      return;
    }
    const res = await editSubuser.mutateAsync({
      ...data,
      gender: data.gender.value,
      is_foreigner: data.is_foreigner ? '1' : '0',
      is_foreigner_web: data.is_foreigner,
      id: userId,
    });
    onTrack?.('user_edit_submit', {
      user_type: type,
      result: res.data.status === ClinicStatus.SUCCESS ? 'success' : res.data.status === ClinicStatus.FORM_VALIDATION ? 'validation' : 'error',
    });
    if (res.data.status === ClinicStatus.SUCCESS) {
      refetchData && refetchData();
      return;
    }
    if (res.data.status !== ClinicStatus.FORM_VALIDATION) toast.error(res.data.message);
  };

  const handleSelect = (messengerType?: string) => {
    onTrack?.('user_select', { user_type: type });
    onSelect(userId, {
      ...(messengerType && { messengerType: messengerType }),
    });
  };

  const selectUser = (
    <Select
      title={`${name} ${family}`}
      subTitle={cell ? cell : email}
      selected={select}
      onSelect={() => !loading && handleSelect()}
      actionText={editable ? 'ویرایش' : undefined}
      actionIcon={<EditIcon width={18} height={18} />}
      actionIconOnly={compactEdit}
      footer={footer}
      action={() => {
        onTrack?.('user_edit_open', { user_type: type, auto: false });
        handleOpen();
        editSubuser.reset();
        patchUser.reset();
      }}
    >
      {select && shouldShowMessengers && (
        <>
          <Text fontWeight="medium" fontSize="sm">
            از کدام پیام رسان برای گفت‌وگو استفاده می کنید؟
          </Text>
          <div className="flex items-center mt-3 select-none space-s-3">
            {doctorMessenger.map((messenger: any) => (
              <div className="w-full" key={messenger.id}>
                <input
                  onChange={e => e.target.checked && handleSelect(messenger.type)}
                  className="absolute hidden peer"
                  type="radio"
                  name="messagenrs"
                  id={messenger.type}
                />
                <label
                  htmlFor={messenger.type}
                  className="flex items-center justify-center w-full py-2 transition-colors border rounded-lg cursor-pointer peer-checked:bg-primary/5 peer-checked:border-primary peer-checked:text-primary space-s-2 border-slate-200 text-slate-400"
                >
                  <img src={messenger.image} width={21} height={21} alt="" />
                  <Text fontWeight="medium">{messenger.name}</Text>
                </label>
              </div>
            ))}
          </div>
        </>
      )}
    </Select>
  );

  return (
    <>
      {loading ? <LoadingWrapper>{selectUser}</LoadingWrapper> : selectUser}
      <Modal name="user-card" title={type === 'user' && identityNotice ? 'اطلاعات حساب شما' : 'ویرایش کاربر'} {...modalProps}>
        {type === 'user' && identityNotice && (
          <div className="p-3 mb-4 space-y-2 text-sm leading-6 border rounded-lg bg-slate-50 border-slate-200 text-slate-700">
            <Text fontSize="sm">
              این اطلاعات روی <b>حساب ورود شما</b> ذخیره می‌شود و هر جا با این شماره وارد شوید دیده می‌شود.
            </Text>
            {onOtherPerson && (
              <button
                type="button"
                className="font-medium text-primary"
                onClick={() => {
                  onTrack?.('user_edit_other_person_link', { user_type: type });
                  handleClose();
                  onOtherPerson();
                }}
              >
                نوبت برای فرزند، همسر یا شخص دیگری است؟
              </button>
            )}
          </div>
        )}
        <PatinetProfileForm
          fields={fields as FormFields}
          defaultValues={{
            NAME: name,
            FAMILY: family,
            NATIONAL_CODE: nationalCode,
            GENDER: gender,
            CELL: cell,
            IS_FOREIGNER: isForeigner || isForeignerBasedOnTimezone,
          }}
          onSubmit={handleEditUser}
          loading={editSubuser.isLoading || patchUser.isLoading}
          errorsField={{
            ...(type === 'subUser'
              ? { ...editSubuser.data?.data?.details }
              : {
                  ...patchUser.data?.data?.details,
                }),
          }}
        />
      </Modal>
    </>
  );
};

export default UserCard;
