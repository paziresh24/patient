import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { getCachedInsuranceType, updateBookingNationalCode } from '../../../../apis/myPatients';
import {
  appendInsuranceToPrescribeHref,
  evaluatePrescriptionEligibility,
  fetchPrescriptionV2Button,
  fetchPrescriptionV2PatientButton,
  openPrescriptionV2Pdf,
  parsePatientInsuranceType,
  PrescriptionV2ButtonAuthError,
} from '../../../../apis/myPatientsPrescription';
import type { PatientInsuranceType, PrescriptionV2ButtonResponse } from '../../../../apis/myPatientsPrescription';
import { t } from '../../messages';
import { useMyPatients } from '../../myPatientsContext';
import type { AppointmentBook, BookListCenter } from '../../types';
import { normalizePatientNationalCodeForApi } from '../../utils/mobile';
import {
  clearPrescriptionV2ButtonCache,
  getUserFacingErrorMessage,
  isBookFromNonPaziresh24Platform,
  parseInsurance,
  prescriptionV2ButtonCacheKey,
  prescriptionV2ButtonLabel,
  readPrescriptionV2ButtonCache,
  resolvePrescriptionV2PrescribeHref,
  writePrescriptionV2ButtonCache,
} from './utils';

type Args = {
  book: AppointmentBook;
  centerId: string | null;
  centerMeta: BookListCenter | null;
  patientInsuranceType: PatientInsuranceType | null;
  patientInsuranceDetectedBookId: string | null;
  selectPatientInsurance: (type: PatientInsuranceType | null) => void;
};

/** Prescription-v2 button state machine — port of the v2 part of nelson's usePatientInfoSheet. */
export function usePrescriptionButton({
  book,
  centerId,
  centerMeta,
  patientInsuranceType,
  patientInsuranceDetectedBookId,
  selectPatientInsurance,
}: Args) {
  const { centers, prescriptionInsuranceEligible, prescriptionV2Enabled, patchBook } = useMyPatients();

  const [button, setButton] = useState<PrescriptionV2ButtonResponse | null>(null);
  const [loadingButton, setLoadingButton] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [missingNationalCode, setMissingNationalCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [insurancePickerOpen, setInsurancePickerOpen] = useState(false);
  const [nationalCodeModalOpen, setNationalCodeModalOpen] = useState(false);

  // انتخاب مودال → تا استحقاق سنجیده نشود دکمهٔ تجویز معتبر نیست
  const pendingEligibilityRef = useRef(false);
  // بعد از بازگشت از صفحهٔ احراز، دکمه دوباره صدا زده شود
  const authRefetchArmedRef = useRef(false);

  const bookRef = useRef(book);
  bookRef.current = book;
  const bookId = String(book.id);
  const nationalCodeKey = String(book.national_code ?? '');

  const reload = useCallback(() => setReloadKey(k => k + 1), []);

  useEffect(() => {
    const onFocus = () => {
      if (!authRefetchArmedRef.current) return;
      authRefetchArmedRef.current = false;
      setReloadKey(k => k + 1);
    };
    // برگشت با Back (bfcache) — دکمه نباید در حالت «در حال رفتن…» بماند
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setSubmitting(false);
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  useEffect(() => {
    const current = bookRef.current;
    const reset = () => {
      setButton(null);
      setLoadingButton(false);
      setLoadFailed(false);
    };

    // GrowthBook my-patients-prescription-v2 خاموش = مسیر قدیم (useLegacyPrescription)
    // تا وضعیت کد نظام مشخص شود دکمه را نشان نده؛ روانشناس («ر») اصلاً نه.
    if (!prescriptionV2Enabled || prescriptionInsuranceEligible == null || prescriptionInsuranceEligible === false) {
      reset();
      return undefined;
    }

    // قرارداد: query باید insuranceType بیمهٔ بیمار را داشته باشد؛ تا تشخیص بیمه جواب ندهد fetch نمی‌زنیم.
    if (patientInsuranceDetectedBookId !== bookId) {
      setButton(null);
      setLoadingButton(true);
      setLoadFailed(false);
      return undefined;
    }

    if (!centerId) {
      setButton(null);
      setLoadingButton(false);
      setLoadFailed(true);
      return undefined;
    }

    const nationalCode = normalizePatientNationalCodeForApi(current.national_code);
    if (!nationalCode) {
      // کدملی نیست → مخفی نه؛ دکمه/پیام گویا
      reset();
      setMissingNationalCode(true);
      return undefined;
    }
    setMissingNationalCode(false);

    let cancelled = false;
    setLoadFailed(false);

    const centerName = String(centerMeta?.name ?? centers.find(c => String(c.id) === String(centerId))?.name ?? '').trim();
    const patientName = String(current.display_name ?? '').trim();
    const patientCell = current.cell ? String(current.cell) : '';
    const nonPaziresh24 = isBookFromNonPaziresh24Platform(current);

    const cacheKey = prescriptionV2ButtonCacheKey({
      mode: nonPaziresh24 ? 'patient' : 'booking',
      id: `${nonPaziresh24 ? `${nationalCode}:${current.id}` : current.id}:${patientInsuranceType ?? 'any'}`,
      centerId: String(centerId),
    });
    const cached = readPrescriptionV2ButtonCache(cacheKey);
    if (cached) {
      setButton(cached);
      setLoadingButton(false);
    } else {
      setButton(null);
      setLoadingButton(true);
    }

    const load = nonPaziresh24
      ? fetchPrescriptionV2PatientButton({
          nationalCode,
          centerId,
          externalVisitId: current.id,
          insuranceType: patientInsuranceType,
          patientName: patientName || null,
          patientCell: patientCell || null,
          centerName: centerName || null,
        })
      : fetchPrescriptionV2Button({
          bookingId: current.id,
          patientNationalCode: nationalCode,
          centerId,
          insuranceType: patientInsuranceType,
          patientName: patientName || null,
          patientCell: patientCell || null,
          centerName: centerName || null,
        });

    void load
      .then(next => {
        if (cancelled) return;
        writePrescriptionV2ButtonCache(cacheKey, next);
        setButton(next);
        setLoadFailed(false);

        // فقط بعد از انتخاب دستی بیمه در مودال:
        if (!pendingEligibilityRef.current) return;
        if (next.action === 'select_insurance') {
          setInsurancePickerOpen(true);
          return;
        }
        // نیروهای مسلح: لوتولی این بیمه را نمی‌شناسد؛ استحقاق را مسیر نسخه‌نویسی سخاد با نشست پزشک می‌سنجد.
        if (patientInsuranceType === 'sakhad') {
          pendingEligibilityRef.current = false;
          return;
        }
        if ((next.action === 'prescribe' || next.action === 'view') && patientInsuranceType) {
          getCachedInsuranceType(nationalCode)
            .then(ins => {
              if (cancelled) return;
              const detected = parsePatientInsuranceType(parseInsurance(ins).primary);
              if (evaluatePrescriptionEligibility(patientInsuranceType, detected)) {
                pendingEligibilityRef.current = false;
              } else {
                throw new Error('eligibility_mismatch');
              }
            })
            .catch(() => {
              if (cancelled) return;
              pendingEligibilityRef.current = false;
              selectPatientInsurance(null);
              setButton(null);
              clearPrescriptionV2ButtonCache(cacheKey);
              toast.error(t('patient', 'prescriptionEligibilityFailed'));
              setReloadKey(k => k + 1);
            });
        } else {
          pendingEligibilityRef.current = false;
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        clearPrescriptionV2ButtonCache(cacheKey);
        setButton(null);
        setLoadFailed(true);
        if (err instanceof PrescriptionV2ButtonAuthError) {
          toast.error(t('patient', 'prescriptionLoginRequired'));
          return;
        }
        toast.error(getUserFacingErrorMessage(err, t('patient', 'prescriptionButtonLoadError')));
      })
      .finally(() => {
        if (!cancelled) setLoadingButton(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bookId,
    nationalCodeKey,
    centerId,
    centerMeta,
    centers,
    patientInsuranceDetectedBookId,
    patientInsuranceType,
    prescriptionInsuranceEligible,
    prescriptionV2Enabled,
    reloadKey,
  ]);

  const handleClick = useCallback(async () => {
    if (!button || submitting || loadingButton) return;
    setSubmitting(true);
    let navigatesAway = false;
    try {
      const { action } = button;
      if (action === 'auth') {
        const href = button.authUrl?.trim();
        if (!href) {
          toast.error(t('patient', 'prescriptionError'));
          return;
        }
        // احراز بیرون از پنل انجام می‌شود؛ بعد از بازگشت (focus) دکمه دوباره صدا زده می‌شود
        authRefetchArmedRef.current = true;
        navigatesAway = true;
        window.location.assign(href);
        return;
      }
      if (action === 'prescribe') {
        const nationalCode = normalizePatientNationalCodeForApi(book.national_code);
        const centerName = String(centerMeta?.name ?? centers.find(c => String(c.id) === String(centerId))?.name ?? '').trim();
        const patientName = String(book.display_name ?? '').trim();
        const nonPaziresh24 = isBookFromNonPaziresh24Platform(book);
        let href = resolvePrescriptionV2PrescribeHref({
          nonPaziresh24,
          apiPrescribeUrl: button.prescribeUrl,
          bookingId: book.id,
          externalVisitId: nonPaziresh24 ? book.id : null,
          nationalCode,
          centerId,
          centerName,
          patientCell: book.cell ? String(book.cell) : null,
          patientName: patientName || null,
        });
        if (!href) {
          toast.error(t('patient', 'prescriptionError'));
          return;
        }
        // پیوست بیمهٔ قطعی بیمار — صفحهٔ نسخه از همان ابتدا با بیمهٔ درست لود می‌شود
        href = appendInsuranceToPrescribeHref(href, patientInsuranceType);
        navigatesAway = true;
        window.location.assign(href);
        return;
      }
      if (action === 'enter_national_code') {
        setNationalCodeModalOpen(true);
        return;
      }
      if (action === 'select_insurance') {
        setInsurancePickerOpen(true);
        return;
      }
      if (action === 'coming_soon') return;
      if (action === 'view') {
        await openPrescriptionV2Pdf(button);
      }
    } catch (err: unknown) {
      if (err instanceof PrescriptionV2ButtonAuthError) {
        toast.error(t('patient', 'prescriptionLoginRequired'));
        return;
      }
      toast.error(getUserFacingErrorMessage(err, t('patient', 'prescriptionError')));
    } finally {
      // با location.assign نباید لودینگ را خاموش کرد — وگرنه قبل از رفتن صفحه، دوباره قابل کلیک می‌شود
      if (!navigatesAway) setSubmitting(false);
    }
  }, [book, button, centerId, centerMeta, centers, loadingButton, patientInsuranceType, submitting]);

  const submitNationalCode = useCallback(
    async (nationalCode: string) => {
      await updateBookingNationalCode({ bookId: book.id, nationalCode });
      // نوبت در پنل هم به‌روز شود تا refetch با کدملی جدید انجام شود
      patchBook(book.id, { national_code: nationalCode });
      setNationalCodeModalOpen(false);
      setReloadKey(k => k + 1);
    },
    [book.id, patchBook],
  );

  const pickInsurance = useCallback(
    (insuranceTypeId: string) => {
      setInsurancePickerOpen(false);
      pendingEligibilityRef.current = true; // انتخاب ≠ تأیید؛ بعد از refetch استحقاق سنجیده می‌شود
      selectPatientInsurance(parsePatientInsuranceType(insuranceTypeId));
      setReloadKey(k => k + 1);
    },
    [selectPatientInsurance],
  );

  return {
    enabled: prescriptionV2Enabled && prescriptionInsuranceEligible === true,
    button,
    label: button ? prescriptionV2ButtonLabel(button) : null,
    loadingButton,
    loadFailed,
    missingNationalCode,
    submitting,
    handleClick,
    reload,
    insurancePickerOpen,
    openInsurancePicker: () => setInsurancePickerOpen(true),
    closeInsurancePicker: () => setInsurancePickerOpen(false),
    insuranceOptions: button?.insuranceOptions ?? [],
    pickInsurance,
    nationalCodeModalOpen,
    openNationalCodeModal: () => setNationalCodeModalOpen(true),
    closeNationalCodeModal: () => setNationalCodeModalOpen(false),
    submitNationalCode,
  };
}
