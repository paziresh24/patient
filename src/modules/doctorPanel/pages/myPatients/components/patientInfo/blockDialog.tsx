import { Fingerprint, Phone, ShieldBan } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { addPatientToBlacklist } from '../../../../apis/myPatients';
import { t, tf } from '../../messages';
import { useMyPatients } from '../../myPatientsContext';
import type { AppointmentBook } from '../../types';
import { getJalaliDateAfterYears, toPersianNumber } from '../../utils/dates';
import {
  formatBookDisplayName,
  resolveBookBlockCenterIds,
  resolveBookCenterMeta,
  resolvePatientBlockTargets,
} from '../../utils/patient';
import { ActionBar, ActionButton, TextAreaField, Section, SubScreen } from '../ui';
import { InfoRow } from './parts';
import { formatNumberFa, PATIENT_BLOCK_REASON_MAX_LENGTH, PATIENT_BLOCK_YEARS, sanitizePersianText, sanitizePlainUserInput } from './utils';

type Step = 'confirm' | 'reason';

/** Port of nelson's usePatientBlockDialog: confirm step → mandatory reason step → 1 year blacklist (cell, then national code). */
const useBlockDialog = (book: AppointmentBook, open: boolean, onClose: () => void) => {
  const { centers } = useMyPatients();
  const [step, setStep] = useState<Step>('confirm');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) return;
    setStep('confirm');
    setReason('');
    setReasonError(null);
  }, [open]);

  const targets = useMemo(() => resolvePatientBlockTargets(book), [book]);
  const centerMeta = useMemo(() => resolveBookCenterMeta(book, centers), [book, centers]);
  const centerIds = useMemo(() => resolveBookBlockCenterIds(book, centerMeta), [book, centerMeta]);

  const patientName = formatBookDisplayName(book);
  const centerName = centerMeta?.name ? centerMeta.name : t('block', 'centerFallback');

  /** پایان مسدودی — یک سال شمسی بعد از امروز */
  const blockedTo = useMemo(() => getJalaliDateAfterYears(PATIENT_BLOCK_YEARS), []);
  // nelson formatLocaleFullDate (fa) = jYYYY/jMM/jDD with Persian digits
  const blockedToLabel = useMemo(() => toPersianNumber(blockedTo), [blockedTo]);

  const confirmMessage = (() => {
    const vars = { name: patientName, center: centerName };
    if (targets.cell && targets.nationalCode) return tf('block', 'confirmBoth', vars);
    if (targets.cell) return tf('block', 'confirmCell', vars);
    return tf('block', 'confirmNationalCode', vars);
  })();

  const handleReasonChange = useCallback((value: string) => {
    setReason(sanitizePlainUserInput(sanitizePersianText(value), PATIENT_BLOCK_REASON_MAX_LENGTH));
    setReasonError(null);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (submitting) return;
    const desc = reason.trim();
    if (!desc) {
      setReasonError(t('block', 'reasonRequired'));
      return;
    }
    const { centerId, userCenterId } = centerIds;
    if (!centerId || !userCenterId) {
      toast.error(t('block', 'centerMissing'));
      return;
    }

    setSubmitting(true);
    try {
      const shared = { center_id: centerId, user_center_id: userCenterId, to: blockedTo, desc };
      if (targets.cell) {
        await addPatientToBlacklist({ ...shared, type: 'cell', cell: targets.cell });
      }

      let nationalCodeFailed = false;
      if (targets.nationalCode) {
        try {
          await addPatientToBlacklist({ ...shared, type: 'national_code', national_code: targets.nationalCode });
        } catch {
          // مسدودسازی با موبایل موفق بوده — فقط کد ملی ناموفق است
          if (!targets.cell) throw new Error(t('block', 'error'));
          nationalCodeFailed = true;
        }
      }

      if (nationalCodeFailed) toast(t('block', 'partialSuccess'));
      else toast.success(tf('block', 'success', { name: patientName, date: blockedToLabel }));
      onClose();
    } catch {
      // پیام خطای axios/انگلیسی به کاربر نشان داده نمی‌شود
      toast.error(t('block', 'error'));
    } finally {
      setSubmitting(false);
    }
  }, [blockedTo, blockedToLabel, centerIds, onClose, patientName, reason, submitting, targets.cell, targets.nationalCode]);

  return {
    step,
    setStep,
    reason,
    reasonError,
    submitting,
    confirmMessage,
    cellLabel: targets.cell ? formatNumberFa(targets.cell) : null,
    nationalCodeLabel: targets.nationalCode ? formatNumberFa(targets.nationalCode) : null,
    blockedToLabel,
    handleReasonChange,
    handleSubmit,
  };
};

/** مسدود کردن بیمار (full screen): مرحلهٔ ۱ تأیید، مرحلهٔ ۲ دلیل اجباری (desc وب‌سرویس). */
export const BlockScreen = ({ book, onClose }: { book: AppointmentBook; onClose: () => void }) => {
  const dialog = useBlockDialog(book, true, onClose);
  const onReasonStep = dialog.step === 'reason';

  return (
    <SubScreen title={onReasonStep ? t('block', 'reasonStepTitle') : t('block', 'title')} onBack={() => !dialog.submitting && onClose()}>
      {onReasonStep ? (
        <>
          {/* nelson: visible label with a required star, then the textarea (placeholder = example), then error OR hint */}
          <div className="flex flex-col gap-2">
            <label htmlFor="mp-block-reason" className="px-1 text-[14px] font-medium leading-6 text-[#222]">
              {t('block', 'reasonLabel')}
              <span className="ms-0.5 text-red-500" aria-hidden>
                *
              </span>
            </label>
            <Section footer={dialog.reasonError ?? t('block', 'reasonHint')} className={dialog.reasonError ? '[&_p]:text-red-500' : undefined}>
              <TextAreaField
                id="mp-block-reason"
                rows={4}
                value={dialog.reason}
                onChange={event => dialog.handleReasonChange(event.target.value)}
                placeholder={t('block', 'reasonPlaceholder')}
                maxLength={PATIENT_BLOCK_REASON_MAX_LENGTH}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={Boolean(dialog.reasonError)}
              />
            </Section>
          </div>
          <ActionBar>
            <ActionButton
              variant="danger"
              disabled={dialog.submitting}
              loading={dialog.submitting}
              loadingLabel={t('block', 'submitting')}
              onClick={() => void dialog.handleSubmit()}
            >
              {t('block', 'submitCta')}
            </ActionButton>
          </ActionBar>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center gap-3 px-4 pb-1 pt-4 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-500" aria-hidden>
              <ShieldBan size={32} strokeWidth={1.8} />
            </span>
            <p className="text-[14px] leading-8 text-[#767c86]">{dialog.confirmMessage}</p>
          </div>
          {/* nelson order: message → identity rows (label … icon value) → «until» note → confirm question */}
          {dialog.cellLabel || dialog.nationalCodeLabel ? (
            <Section>
              {dialog.cellLabel ? <InfoRow icon={Phone} label={t('block', 'cellLabel')} value={dialog.cellLabel} mono /> : null}
              {dialog.nationalCodeLabel ? <InfoRow icon={Fingerprint} label={t('block', 'nationalCodeLabel')} value={dialog.nationalCodeLabel} mono /> : null}
            </Section>
          ) : null}
          <p className="px-1 text-center text-[12.5px] leading-6 text-[#767c86]">{tf('block', 'untilNote', { date: dialog.blockedToLabel })}</p>
          <p className="px-1 text-center text-[14px] font-medium leading-7 text-[#222]">{t('block', 'confirmQuestion')}</p>
          <ActionBar>
            <ActionButton variant="danger" onClick={() => dialog.setStep('reason')}>
              {t('block', 'confirmCta')}
            </ActionButton>
          </ActionBar>
        </>
      )}
    </SubScreen>
  );
};
