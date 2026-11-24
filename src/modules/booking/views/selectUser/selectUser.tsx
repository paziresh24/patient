import { useAddSubuser } from '@/common/apis/services/auth/subuser/addSubuser';
import { useGetSubuser } from '@/common/apis/services/auth/subuser/getSubuser';
import Button from '@/common/components/atom/button';
import Modal from '@/common/components/atom/modal';
import Skeleton from '@/common/components/atom/skeleton';
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import useModal from '@/common/hooks/useModal';
import classNames from '@/common/utils/classNames';
import { hasDoctorIdentity } from '@/common/utils/doctorIdentity';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { UserInfo, useUserInfoStore } from '@/modules/login/store/userInfo';
import { FormFields, PatinetProfileForm } from '@/modules/patient/views/form';
import orderBy from 'lodash/orderBy';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import UserCard from '../../components/userCard';
import { useRouter } from 'next/router';
import { isSelfCardGuardEnabled } from '../../utils/selfCardGuard';
import { isDabbehRolloutSlug } from '@/modules/dabbeh/rollout';
import { searchForPersonId, setSelectedPatient, useVisitPriceOn } from '@/modules/visitPricePreview/visitPricePreview';

interface SelectUserProps {
  onSelect: (user: any) => void;
  className?: string;
  shouldShowMessengers: boolean;
  loading?: boolean;
  onTrack?: (type: string, event?: Record<string, unknown>) => void;
}

export const SelectUser = (props: SelectUserProps) => {
  const { onSelect, className, shouldShowMessengers, loading, onTrack } = props;
  const userInfo = useUserInfoStore(state => state.info);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const isUserPending = useUserInfoStore(state => state.pending);
  const { handleOpenLoginModal } = useLoginModalContext();
  const { data, mutate, isSuccess, isLoading, isIdle } = useGetSubuser();
  const addSubUser = useAddSubuser();
  const { handleOpen: handleOpenAddUserModal, handleClose: handleCloseAddUserModal, modalProps: addUserModalProps } = useModal();
  const [userSelected, setUserSelected] = useState(userInfo.id);
  const router = useRouter();
  // visit-price preview (?visit_price_preview=1), or a rolled-out office for every patient: short cards with one pencil each;
  // the chosen person's insurance sits by the amount and «ادامه» (wrapper), not on the cards (owner 2026-11-18)
  const pricePreviewOn = useVisitPriceOn(router.query?.slug);
  const [selfCardGuard, setSelfCardGuard] = useState(false);
  useEffect(() => setSelfCardGuard(isSelfCardGuardEnabled()), []);

  useEffect(() => {
    if (!isLogin && !isUserPending) {
      setTimeout(
        () =>
          handleOpenLoginModal({
            state: true,
            onClose() {
              router.back();
              router.back();
            },
          }),
        0,
      );
    }
    if (isLogin && userInfo && !isUserPending) {
      mutate();
      setUserSelected(userInfo.id);
      handleSelectUser(userInfo);
    }

    return () => {
      handleOpenLoginModal({
        state: false,
      });
    };
  }, [isLogin, userInfo, isUserPending]);

  const handleOpenAddSubuserModal = () => {
    onTrack?.('subuser_add_open');
    addSubUser.reset();
    handleOpenAddUserModal();
  };

  const handleAddSubuser = async (data: any): Promise<boolean> => {
    const res = await addSubUser.mutateAsync({
      cell: data.cell,
      family: data.family,
      name: data.name,
      national_code: data.national_code,
      is_foreigner: data.is_foreigner ? '1' : '0',
      is_foreigner_web: data.is_foreigner,
      ...(data.gender && { gender: data.gender?.value }),
    });
    onTrack?.('subuser_add_submit', {
      result: res.data.status === ClinicStatus.SUCCESS ? 'success' : res.data.status === ClinicStatus.FORM_VALIDATION ? 'validation' : 'error',
    });
    if (res.data.status === ClinicStatus.SUCCESS) {
      mutate();
      handleCloseAddUserModal();
      handleSelectUser(res.data.result);
      return true;
    }
    if (res.data.status !== ClinicStatus.FORM_VALIDATION) toast.error(res.data.message);
    return false;
  };

  // Someone else's details typed on the account owner's own card: keep them as a family member.
  const handleSaveAsOtherPerson = async (data: any) => {
    const cell = userInfo.cell ? (userInfo.cell.startsWith('0') ? userInfo.cell : `0${userInfo.cell}`) : '';
    const saved = await handleAddSubuser({ ...data, cell });
    if (saved) toast.success(`«${data.name} ${data.family}» به افراد شما اضافه شد. اطلاعات حساب شما تغییر نکرد.`);
    else toast.error('ثبت نشد. این فرد را از «دریافت نوبت برای فرد دیگر» اضافه کنید.');
    return saved;
  };

  const handleSelectUser = (user: UserInfo, messengerType?: string) => {
    setUserSelected(user.id);
    setSelectedPatient(user.id, router.query?.slug, user.id === userInfo.id);
    onSelect({ ...user, ...(messengerType && { messengerType }) });
  };

  // «دبّه» (its rollout doctor only): a held slot opens here on the person chosen when joining the queue
  const dabbehPreset = isDabbehRolloutSlug(router.query?.slug?.toString()) ? router.query?.patientId?.toString() : undefined;
  // else the family member chosen in the search's «نوبت برای چه کسی؟» (redesigned filters only), shown in a note above the cards
  const [searchPreset] = useState(() => (dabbehPreset ? undefined : searchForPersonId()));
  const presetPatientId = dabbehPreset ?? searchPreset;
  const searchPresetPerson = searchPreset ? data?.data?.result?.find((item: any) => String(item.id) === searchPreset) : undefined;
  // once: a later change of person (or a refresh of the list after an edit) is the patient's own
  const presetApplied = useRef(false);
  useEffect(() => {
    if (!presetPatientId || !isSuccess || presetApplied.current) return;
    const person = data?.data?.result?.find((item: any) => String(item.id) === presetPatientId);
    presetApplied.current = true;
    if (person) handleSelectUser(person);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetPatientId, isSuccess]);

  // A family member edited on its card (a national code added) comes back in a refetched list: the chosen person is
  // handed up again with the new details, or the button would still send the old ones (the account's own card already
  // comes back through userInfo above).
  useEffect(() => {
    if (!isSuccess || !userSelected || userSelected === userInfo.id) return;
    const fresh = data?.data?.result?.find((item: any) => item.id === userSelected);
    if (fresh) onSelect(fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const getUserWithId = (id: string) => {
    return data?.data?.result?.find((item: any) => item.id === id) ?? userInfo;
  };

  return (
    <div className={classNames('flex flex-col space-y-6', className)}>
      {searchPresetPerson && String(userSelected) === searchPreset && (
        <div data-testid="search-preset-note" className="rounded-xl bg-[#EEF2FF] px-4 py-3 text-sm leading-6 text-primary">
          این نوبت برای <b>{[searchPresetPerson.name, searchPresetPerson.family].filter(Boolean).join(' ')}</b> است (از انتخاب شما در جست‌وجو). برای
          تغییر، فرد دیگری را انتخاب کنید.
        </div>
      )}
      {/* cards pad 16px inside: on the visit-fee step they stand 20px apart, so each card reads as one group (proximity) */}
      <div data-testid="select-user-list" className={classNames('flex flex-col w-full', pricePreviewOn ? 'space-y-5' : 'space-y-3')}>
        {(isLoading || isIdle) && <SubUserLoading />}
        {isSuccess && (
          <>
            <div className="flex flex-col">
            <UserCard
              loading={loading}
              userId={userInfo.id ?? ''}
              name={userInfo.name ?? ''}
              family={userInfo.family ?? ''}
              cell={userInfo?.cell ? (userInfo.cell?.startsWith('0') ? userInfo.cell : `0${userInfo.cell}`) : undefined}
              email={userInfo.email}
              nationalCode={userInfo.national_code ?? ''}
              isForeigner={userInfo.is_foreigner ?? false}
              gender={userInfo.gender ?? ''}
              refetchData={mutate}
              onSelect={(id, payload) => handleSelectUser(getUserWithId(id), payload?.messengerType as string)}
              select={userInfo.id === userSelected}
              type="user"
              shouldShowMessengers={shouldShowMessengers}
              editable={!hasDoctorIdentity(userInfo)}
              onTrack={onTrack}
              onSaveAsOtherPerson={selfCardGuard ? handleSaveAsOtherPerson : undefined}
              onOtherPerson={selfCardGuard ? handleOpenAddSubuserModal : undefined}
              identityNotice={selfCardGuard}
              compactEdit={pricePreviewOn || undefined}
            />
            </div>
            {orderBy(data?.data?.result, 'created_at', 'desc')?.map((item: any) => (
              <div key={item.id} className="flex flex-col">
              <UserCard
                loading={loading}
                key={item.id}
                userId={item.id}
                name={item.name}
                family={item.family}
                cell={item.cell}
                nationalCode={item.national_code}
                isForeigner={item.is_foreigner == '1'}
                gender={item.gender}
                refetchData={mutate}
                onSelect={(id, payload) => handleSelectUser(getUserWithId(id), payload?.messengerType as string)}
                select={item.id === userSelected}
                type="subUser"
                shouldShowMessengers={shouldShowMessengers}
                editable
                onTrack={onTrack}
                compactEdit={pricePreviewOn || undefined}
              />
              </div>
            ))}
          </>
        )}
      </div>
      <Button className="self-center" variant="secondary" onClick={handleOpenAddSubuserModal}>
        دریافت نوبت برای فرد دیگر
      </Button>
      <Modal name="select-user" title="کاربر جدید" {...addUserModalProps}>
        <PatinetProfileForm
          loading={addSubUser.isLoading}
          onSubmit={handleAddSubuser}
          fields={['NAME', 'FAMILY', 'GENDER', 'NATIONAL_CODE', 'CELL', 'IS_FOREIGNER'] as FormFields}
          errorsField={{ ...addSubUser.data?.data?.details }}
        />
      </Modal>
    </div>
  );
};

const SubUserLoading = () => {
  return (
    <div className="space-y-2">
      <Skeleton w="100%" h="5rem" rounded="lg" />
      <Skeleton w="100%" h="5rem" rounded="lg" />
      <Skeleton w="100%" h="5rem" rounded="lg" />
    </div>
  );
};

export default SelectUser;
