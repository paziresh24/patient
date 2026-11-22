import Button from '@/common/components/atom/button';
import classNames from '@/common/utils/classNames';
import { UserInfo, useUserInfoStore } from '@/modules/login/store/userInfo';
import { ReactNode, useState } from 'react';
import { toast } from 'react-hot-toast';
import SelectUser from './selectUser';
import { PatientInsuranceLine, SelectStepPayable, useVisitPriceOn } from '@/modules/visitPricePreview/visitPricePreview';
import { useRouter } from 'next/router';

interface SelectTimeWrapperProps {
  onSubmit: (userInfo: UserInfo) => void;
  loading?: boolean;
  submitButtonText: string;
  /** opening queue: the patient can be picked before the button may be used */
  submitDisabled?: boolean;
  /** opening queue: the button draws the eye while entry is open */
  submitButtonClassName?: string;
  className?: string;
  showTermsAndConditions?: boolean;
  shouldShowMessengers: boolean;
  buttonSticky?: boolean;
  onTrack?: (type: string, event?: Record<string, unknown>) => void;
  /** opening queue: a line above the button, told who is chosen (who the turn is for, why the button waits) */
  footerNote?: (selected: UserInfo) => ReactNode;
}

export const SelectUserWrapper = (props: SelectTimeWrapperProps) => {
  const {
    onSubmit,
    loading,
    submitButtonText,
    submitDisabled,
    submitButtonClassName,
    className,
    showTermsAndConditions = true,
    shouldShowMessengers,
    buttonSticky,
    onTrack,
    footerNote,
  } = props;
  const [userSelected, setUserSelected] = useState<UserInfo>({});
  const router = useRouter();
  // the visit-price preview, or this booking's office is rolled out (Luthuli) — then for every patient
  const pricePreviewOn = useVisitPriceOn(router?.query?.slug);
  const holderId = useUserInfoStore(state => state.info?.id);

  const handleSubmit = (info: UserInfo) => {
    if (!info?.id) {
      onTrack?.('submit_blocked', { reason: 'no_user' });
      return toast.error('لطفاً مراجعه‌کننده مورد نظر خود را انتخاب کنید');
    }
    if (!info?.name) {
      onTrack?.('submit_blocked', { reason: 'incomplete_info' });
      return toast.error('لطفا اطلاعات خود را تکمیل کنید.');
    }

    onSubmit(info);
  };

  const handleSelect = (info: UserInfo & { messengerType: string }) => {
    setUserSelected(info);
    if (info?.messengerType) return handleSubmit(info);
  };

  return (
    <div className="flex flex-col space-y-3">
      <SelectUser
        loading={loading}
        shouldShowMessengers={shouldShowMessengers}
        className={className}
        onSelect={handleSelect}
        onTrack={onTrack}
      />
      {/* the footer below is fixed to the screen on a phone: leave its height empty at the end of the page so the last
          card and «دریافت نوبت برای فرد دیگر» can be scrolled up above it (never hidden under it) */}
      <div aria-hidden="true" data-testid="select-step-footer-spacer" className={classNames('md:hidden', pricePreviewOn ? 'h-56' : 'h-32')} />
      <div
        className={classNames(
          'fixed bottom-0 right-0 flex flex-col w-full p-4 space-y-3 bg-white border-t border-slate-100 md:space-y-0 md:items-center md:justify-between md:flex-row md:p-0 md:static md:w-auto md:bg-transparent shadow-card',
          {
            'md:!justify-end': !showTermsAndConditions,
            'md:sticky md:!bottom-0 md:right-0 md:w-full md:h-full md:!bg-white md:!p-5 md:!border-t md:!border-slate-100 md:!shadow-card':
              buttonSticky,
            'md:border-none  md:shadow-none': !buttonSticky,
          },
        )}
      >
        {footerNote?.(userSelected)}
        {showTermsAndConditions && !pricePreviewOn && (
          <a className="text-sm font-medium" href="/home/rules/" target="_blank">
            شرایط کلی استفاده از خدمات پذیرش 24 را می پذیرم
          </a>
        )}
        {pricePreviewOn ? (
          // visit-price preview or rolled-out office: one ordered block (owner 2026-11-18, «texts poured at the bottom»):
          // the amount, its insurance right under it (it explains the number), the button, then the terms, small and quiet
          <div data-testid="select-step-footer" className="flex flex-col w-full gap-3 md:w-80">
            <div className="flex flex-col gap-1">
              <SelectStepPayable slug={router?.query?.slug} nationalCode={userSelected?.national_code ?? ''} />
              <PatientInsuranceLine
                slug={router?.query?.slug}
                userId={userSelected?.id}
                nationalCode={userSelected?.national_code ?? ''}
                isHolder={!!userSelected?.id && userSelected.id === holderId}
              />
            </div>
            <Button
              loading={loading}
              disabled={submitDisabled}
              className={classNames('w-full', submitButtonClassName)}
              onClick={() => handleSubmit(userSelected)}
            >
              {submitButtonText}
            </Button>
            {showTermsAndConditions && (
              <a className="text-xs text-center text-slate-500" href="/home/rules/" target="_blank">
                شرایط کلی استفاده از خدمات پذیرش 24 را می پذیرم
              </a>
            )}
          </div>
        ) : (
          <Button
            loading={loading}
            disabled={submitDisabled}
            className={classNames('self-end w-full md:w-1/5', { '!w-full': !showTermsAndConditions }, submitButtonClassName)}
            onClick={() => handleSubmit(userSelected)}
          >
            {submitButtonText}
          </Button>
        )}
      </div>
    </div>
  );
};

export default SelectUserWrapper;
