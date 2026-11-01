import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  checkSalamatOtp,
  createInsurancePrescription,
  getBookPrescriptions,
  getDoctorProfile,
  getTaminPrescriptionChallenge,
} from '../../../../apis/myPatients';
import { t } from '../../messages';
import { useMyPatients } from '../../myPatientsContext';
import type { AppointmentBook } from '../../types';
import { getTodayStart } from '../../utils/dates';
import { canRecordPrescription } from '../../utils/patient';
import { getUserFacingErrorMessage, sanitizeOtpInput } from './utils';

const DR_PRESCRIPTION_BASE_URL = 'https://dr.paziresh24.com';

type BookPrescriptionItem = { id?: string | number; finalized?: boolean; [key: string]: unknown };

/**
 * مسیر قدیم نسخه (GrowthBook my-patients-prescription-v2 خاموش): ساخت نسخه با بیمه از پذیرش۲۴ (dr.paziresh24.com)،
 * کد تأیید دو مرحله‌ای سلامت، چالش توکن تأمین‌اجتماعی و مشاهدهٔ نسخهٔ نهایی‌شده. Port of nelson's legacy branch.
 */
export function useLegacyPrescription(book: AppointmentBook, centerId: string | null) {
  const { prescriptionInsuranceEligible, prescriptionV2Enabled, hasInsurances } = useMyPatients();
  const active = !prescriptionV2Enabled;
  const [prescriptions, setPrescriptions] = useState<BookPrescriptionItem[]>([]);
  const [loadingPrescriptions, setLoadingPrescriptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showSalamatOtp, setShowSalamatOtp] = useState(false);
  const [salamatOtp, setSalamatOtpState] = useState('');
  const [submittingOtp, setSubmittingOtp] = useState(false);
  const bookId = String(book.id);

  useEffect(() => {
    if (!active || !hasInsurances || !centerId) {
      setPrescriptions([]);
      setLoadingPrescriptions(false);
      return undefined;
    }
    let cancelled = false;
    setLoadingPrescriptions(true);
    const dayStart = getTodayStart();
    void getBookPrescriptions({ identifier: bookId, created_at_gte: dayStart, created_at_lte: dayStart + 86400 - 1 })
      .then(list => {
        if (!cancelled) setPrescriptions(Array.isArray(list) ? (list as BookPrescriptionItem[]) : []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPrescriptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active, hasInsurances, bookId, centerId]);

  const finalized = prescriptions.find(p => p.finalized === true) ?? null;
  const canCreate =
    active &&
    prescriptionInsuranceEligible !== false &&
    hasInsurances &&
    !loadingPrescriptions &&
    canRecordPrescription(book) &&
    (prescriptions.length === 0 || prescriptions[0]?.finalized === false);

  const setSalamatOtp = useCallback((value: string) => setSalamatOtpState(sanitizeOtpInput(value, 8)), []);

  const handleCreate = useCallback(async () => {
    if (submitting || !centerId) return;
    if (!book.cell || !book.national_code) {
      toast.error(t('patient', 'patientInfoRequired'));
      return;
    }
    setSubmitting(true);
    try {
      const res = await createInsurancePrescription({
        patientCell: String(book.cell),
        patientNationalCode: String(book.national_code),
        identifier: book.id,
        tags: [{ type: 'center_id', value: centerId }],
        baseURL: null,
      });
      const message = String(res.message ?? '');
      if (message.includes('کد تایید دو مرحله‌ای')) {
        setShowSalamatOtp(true);
        return;
      }
      if (message.includes('توکن تامین اجتماعی')) {
        const profile = await getDoctorProfile().catch(() => ({}));
        const doctorMedicalCode = (profile as { medical_code?: string | null }).medical_code ?? null;
        const challenge = await getTaminPrescriptionChallenge({ centerId, doctorMedicalCode, redirectBack: window.location.href });
        if (challenge.redirect_url) window.open(challenge.redirect_url, '_blank', 'noopener,noreferrer');
        return;
      }
      if (res.status === 201 || res.status === 208) {
        const patientId =
          (res as { patient?: { id?: string | number } }).patient?.id ??
          (res as { result?: { id?: string | number } }).result?.id ??
          (res as { id?: string | number }).id;
        if (patientId) {
          window.location.href = `${DR_PRESCRIPTION_BASE_URL}/prescription/patient/${patientId}`;
          return;
        }
        toast.error(t('patient', 'prescriptionError'));
        return;
      }
      toast.error(message || t('patient', 'prescriptionError'));
    } catch (err: unknown) {
      toast.error(getUserFacingErrorMessage(err, t('patient', 'prescriptionError')));
    } finally {
      setSubmitting(false);
    }
  }, [book, centerId, submitting]);

  const handleView = useCallback(() => {
    if (!finalized?.id) return;
    window.location.href = `${DR_PRESCRIPTION_BASE_URL}/prescription/patient/${finalized.id}`;
  }, [finalized]);

  const handleSalamatOtpSubmit = useCallback(async () => {
    if (!centerId || submittingOtp || !salamatOtp.trim()) return;
    setSubmittingOtp(true);
    try {
      const res = await checkSalamatOtp({ identifier: centerId, code: salamatOtp.trim() });
      if (res.status === 200) {
        setShowSalamatOtp(false);
        setSalamatOtpState('');
        toast.success(t('patient', 'salamatOtpSuccess'));
        return;
      }
      toast.error(res.message || t('patient', 'salamatOtpError'));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('patient', 'salamatOtpError'));
    } finally {
      setSubmittingOtp(false);
    }
  }, [centerId, salamatOtp, submittingOtp]);

  return {
    active,
    loadingPrescriptions,
    canCreate,
    finalized,
    submitting,
    handleCreate,
    handleView,
    showSalamatOtp,
    setShowSalamatOtp,
    salamatOtp,
    setSalamatOtp,
    submittingOtp,
    handleSalamatOtpSubmit,
  };
}
