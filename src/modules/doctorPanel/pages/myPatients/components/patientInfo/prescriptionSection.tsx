import { SettingsRadio } from '@/common/components/settings/settingsList';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { t } from '../../messages';
import { fromPersianNumber } from '../../utils/dates';
import { PrescriptionTrackingMark } from '../insurerMarks';
import { ActionBar, ActionButton, Field, OutlineButton, Row, Section, Spinner, SubScreen } from '../ui';
import type { useLegacyPrescription } from './useLegacyPrescription';
import type { usePrescriptionButton } from './usePrescriptionButton';

type PrescriptionState = ReturnType<typeof usePrescriptionButton>;
type LegacyState = ReturnType<typeof useLegacyPrescription>;

/** دکمه‌های نسخه (outlined، نوار پایین شیت): مسیر v2 (دکمهٔ prescription-button) یا مسیر قدیم طبق فلگ GrowthBook. */
export const PrescriptionRows = ({ rx, legacy, v2 }: { rx: PrescriptionState; legacy: LegacyState; v2: boolean }) => {
  if (v2) {
    if (!rx.enabled) return null;
    if (rx.loadingButton) {
      return <OutlineButton loading disabled aria-label={t('patient', 'prescriptionButtonLoading')}>{null}</OutlineButton>;
    }
    if (rx.button) {
      return (
        <OutlineButton loading={rx.submitting} onClick={rx.submitting ? undefined : () => void rx.handleClick()}>
          {rx.submitting ? t('patient', 'prescriptionButtonOpening') : rx.label ?? ''}
        </OutlineButton>
      );
    }
    if (rx.missingNationalCode) {
      return <OutlineButton onClick={rx.openNationalCodeModal}>{t('patient', 'prescriptionMissingNationalCode')}</OutlineButton>;
    }
    if (rx.loadFailed) {
      return <OutlineButton onClick={rx.reload}>{t('patient', 'prescriptionButtonRetry')}</OutlineButton>;
    }
    return null;
  }

  return (
    <>
      {legacy.canCreate ? (
        <OutlineButton loading={legacy.submitting} onClick={legacy.submitting ? undefined : () => void legacy.handleCreate()}>
          {legacy.submitting ? t('common', 'saving') : t('patient', 'prescribePaziresh24')}
        </OutlineButton>
      ) : null}
      {legacy.finalized && !legacy.loadingPrescriptions ? <OutlineButton onClick={legacy.handleView}>{t('patient', 'viewPrescription')}</OutlineButton> : null}
    </>
  );
};

/** انتخاب دستی بیمهٔ بیمار — action=select_insurance (full screen) */
export const InsuranceScreen = ({ rx, onBack }: { rx: PrescriptionState; onBack: () => void }) => {
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    if (rx.insurancePickerOpen) setPicked(null);
  }, [rx.insurancePickerOpen]);

  return (
    <SubScreen title={t('patient', 'prescriptionSelectInsurance')} onBack={onBack}>
      {/* nelson: the subtitle sits above the options, a disabled option shows its hint / «به‌زودی» badge at the end */}
      <p className="px-1 text-[12.5px] leading-5 text-[#767c86]">{t('patient', 'prescriptionInsurancePickerSubtitle')}</p>
      <Section>
        {rx.insuranceOptions.length === 0 ? (
          <div className="flex justify-center py-6 text-primary">
            <Spinner />
          </div>
        ) : (
          rx.insuranceOptions.map(option => (
            <Row
              key={option.id}
              lead={<PrescriptionTrackingMark insurer={option.id === 'tamin' ? 'tamin' : option.id === 'salamat' ? 'salamat' : null} size={22} />}
              title={option.label}
              value={option.enabled ? undefined : option.hint || t('patient', 'prescriptionComingSoon')}
              onClick={option.enabled ? () => setPicked(option.id) : undefined}
              end={option.enabled ? <SettingsRadio checked={picked === option.id} /> : undefined}
            />
          ))
        )}
      </Section>
      <ActionBar>
        <ActionButton
          disabled={!picked || rx.submitting}
          loading={rx.submitting}
          loadingLabel={t('patient', 'prescriptionButtonOpening')}
          onClick={() => {
            if (!picked) return;
            const id = picked;
            setPicked(null);
            rx.pickInsurance(id);
          }}
        >
          {t('patient', 'prescriptionInsurancePickerConfirm')}
        </ActionButton>
      </ActionBar>
    </SubScreen>
  );
};

/** ثبت کدملی بیمار — action=enter_national_code یا نبودن کدملی روی نوبت (PATCH /v1/doctors/book) */
export const NationalCodeScreen = ({ rx, onBack }: { rx: PrescriptionState; onBack: () => void }) => {
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    if (rx.nationalCodeModalOpen) {
      setValue('');
      setSubmitting(false);
    }
  }, [rx.nationalCodeModalOpen]);

  const valid = /^\d{10}$/.test(value.trim());
  const invalid = value.length > 0 && !valid;

  const submit = async () => {
    if (!valid || submitting) return;
    setSubmitting(true);
    try {
      await rx.submitNationalCode(value.trim());
    } catch {
      toast.error(t('patient', 'prescriptionError'));
      setSubmitting(false);
    }
  };

  return (
    <SubScreen title={t('patient', 'prescriptionEnterNationalCode')} onBack={onBack}>
      <Section footer={invalid ? t('patient', 'prescriptionNationalCodeInvalid') : undefined}>
        <Field
          value={value}
          onValueChange={next => setValue(fromPersianNumber(next).replace(/[^\d]/g, ''))}
          placeholder={t('patient', 'labelNationalCode')}
          aria-label={t('patient', 'labelNationalCode')}
          inputMode="numeric"
          maxLength={10}
          error={invalid}
        />
      </Section>
      <ActionBar>
        <ActionButton disabled={!valid} loading={submitting} loadingLabel={t('patient', 'prescriptionButtonOpening')} onClick={() => void submit()}>
          {t('patient', 'prescriptionNationalCodeSubmit')}
        </ActionButton>
      </ActionBar>
    </SubScreen>
  );
};

/** کد تأیید دو مرحله‌ای سلامت (مسیر قدیم): ورودی + «تایید» + «انصراف» مثل مودال نلسون */
export const OtpScreen = ({ legacy, onBack }: { legacy: LegacyState; onBack: () => void }) => (
  <SubScreen title={t('patient', 'salamatOtpTitle')} onBack={onBack}>
    <Section>
      <Field
        value={legacy.salamatOtp}
        onValueChange={legacy.setSalamatOtp}
        placeholder={t('patient', 'salamatOtpPlaceholder')}
        aria-label={t('patient', 'salamatOtpTitle')}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={8}
        spellCheck={false}
      />
    </Section>
    <ActionBar>
      <ActionButton disabled={legacy.submittingOtp} onClick={() => void legacy.handleSalamatOtpSubmit()}>
        {legacy.submittingOtp ? t('common', 'saving') : t('patient', 'salamatOtpSubmit')}
      </ActionButton>
      <ActionButton variant="plain" onClick={onBack}>
        {t('common', 'cancel')}
      </ActionButton>
    </ActionBar>
  </SubScreen>
);
