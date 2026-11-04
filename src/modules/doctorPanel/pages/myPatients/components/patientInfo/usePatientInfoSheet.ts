import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  deleteBookFromPatientInfo,
  getBookComment,
  getPatientHistory,
  getPaymentInfo,
  getSelectedOnlineVisitChannels,
  getVisitChannels,
  getCachedInsuranceType,
  updateBookDescription,
  VISIT_COMPLETE_DESCRIPTION,
} from '../../../../apis/myPatients';
import { parsePatientInsuranceType } from '../../../../apis/myPatientsPrescription';
import type { PatientInsuranceType } from '../../../../apis/myPatientsPrescription';
import { t } from '../../messages';
import { useMyPatients } from '../../myPatientsContext';
import { ONLINE_VISIT_CENTER_ID } from '../../types';
import type { AppointmentBook, VisitChannel } from '../../types';
import {
  canShowHamiChat,
  canShowSecureCall,
  parseSelectedOnlineChannel,
  resolveBookApiId,
} from '../../utils/books';
import { getTodayStart } from '../../utils/dates';
import { displayPatientNationalCode } from '../../utils/mobile';
import {
  canDeleteBook,
  canSeePatientHistory,
  filterPriorHistory,
  readBookPlatform,
  readBookRefId,
  resolveBookCenterMeta,
  shouldShowPaymentServiceInfo,
} from '../../utils/patient';
import type { PatientHistoryItem } from '../../utils/patient';
import {
  normalizePaymentInfo,
  parseInsurance,
  parsePaymentBankId,
  PATIENT_NOTE_MAX_LENGTH,
  resolvePatientSheetCenterId,
  sanitizeHistoryItems,
  sanitizeTherapeuticText,
  unwrapHistory,
} from './utils';
import type { BookPaymentInfo } from './utils';

type SectionLoading = {
  insurance: boolean;
  paymentInfo: boolean;
  history: boolean;
  comment: boolean;
  visitChannel: boolean;
};

const IDLE_LOADING: SectionLoading = {
  insurance: false,
  paymentInfo: false,
  history: false,
  comment: false,
  visitChannel: false,
};

/** Data + actions of the patient sheet — port of nelson's usePatientInfoSheet (without analytics, v2 prescription path lives in usePrescriptionButton). */
export function usePatientInfoSheet(book: AppointmentBook) {
  const { centers, selectedCenter, visitChannels, patchBook, refreshBookData, handleClosePatient } = useMyPatients();

  const [loading, setLoading] = useState<SectionLoading>(IDLE_LOADING);
  const [paymentInfo, setPaymentInfo] = useState<BookPaymentInfo | null>(null);
  const [history, setHistory] = useState<PatientHistoryItem[]>([]);
  const [description, setDescriptionState] = useState('');
  const [initialDescription, setInitialDescription] = useState('');
  const [insurancePrimary, setInsurancePrimary] = useState<string | null>(null);
  const [insuranceSupplementary, setInsuranceSupplementary] = useState<string | null>(null);
  const [visitChannelName, setVisitChannelName] = useState<string | null>(null);
  const [onlineVisitChannels, setOnlineVisitChannels] = useState<VisitChannel[]>([]);
  const [savingDescription, setSavingDescription] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showHistoryList, setShowHistoryList] = useState(false);
  const [showTherapeuticForm, setShowTherapeuticForm] = useState(false);
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);

  // بیمهٔ بیمار برای query دکمهٔ نسخه؛ تشخیص باید برای «همین نوبت» انجام شده باشد
  const [patientInsuranceType, setPatientInsuranceType] = useState<PatientInsuranceType | null>(null);
  const [patientInsuranceDetectedBookId, setPatientInsuranceDetectedBookId] = useState<string | null>(null);
  const detectedBookRef = useRef<string | null>(null);

  const centerMeta = useMemo(() => resolveBookCenterMeta(book, centers), [book, centers]);
  const centerId = useMemo(
    () => resolvePatientSheetCenterId({ book, centers, selectedCenterId: selectedCenter }),
    [book, centers, selectedCenter],
  );
  const platform = readBookPlatform(book);
  const platformName = platform?.name;
  const refId = readBookRefId(book);
  const showPatientHistory = canSeePatientHistory(book);
  const showDelete = canDeleteBook(book);
  const showPaymentService = shouldShowPaymentServiceInfo(book, centerMeta);
  const bankId = parsePaymentBankId(paymentInfo);
  const priorHistory = useMemo(() => filterPriorHistory(history, book.from), [history, book.from]);
  const lastVisit = priorHistory[0] ?? null;
  const resolvedVisitChannels = onlineVisitChannels.length > 0 ? onlineVisitChannels : visitChannels;
  const showHami = canShowHamiChat(centerId, visitChannelName);
  const showSecureCall = canShowSecureCall(resolvedVisitChannels, book);
  const descriptionTooLong = description.length > PATIENT_NOTE_MAX_LENGTH;
  const descriptionDirty = description !== initialDescription;

  // the sheet re-fetches when the booking identity changes — not on every optimistic patch
  const bookRef = useRef(book);
  bookRef.current = book;
  const bookId = String(book.id);
  const nationalCodeKey = String(book.national_code ?? '');
  const userCenterIdKey = String(book.user_center_id ?? centerMeta?.user_center_id ?? centerMeta?.external_id ?? '');

  const runInsuranceDetection = useCallback((current: AppointmentBook, isCancelled: () => boolean, onDone?: () => void) => {
    const key = String(current.id);
    if (detectedBookRef.current === key) return;
    if (!displayPatientNationalCode(current.national_code)) {
      setPatientInsuranceType(null);
      setPatientInsuranceDetectedBookId(key);
      detectedBookRef.current = key;
      return;
    }
    void getCachedInsuranceType(String(current.national_code))
      .then(ins => {
        if (isCancelled()) return;
        const insurance = parseInsurance(ins);
        setInsurancePrimary(prev => insurance.primary ?? prev);
        // nelson never fills the supplementary insurer (its state is declared but never set) — the row stays hidden
        setPatientInsuranceType(parsePatientInsuranceType(insurance.primary));
      })
      .catch(() => {
        // وب‌سرویس تشخیص بیمه کار نکرد → بدون insuranceType؛ سرور select_insurance می‌دهد
        if (!isCancelled()) setPatientInsuranceType(null);
      })
      .finally(() => {
        if (!isCancelled()) {
          setPatientInsuranceDetectedBookId(key);
          detectedBookRef.current = key;
        }
        onDone?.();
      });
  }, []);

  // visit channels of online books
  useEffect(() => {
    if (String(book.type ?? '').toLowerCase() !== 'online') {
      setOnlineVisitChannels([]);
      return undefined;
    }
    if (visitChannels.length > 0) setOnlineVisitChannels(visitChannels);
    let cancelled = false;
    void getVisitChannels()
      .then(channels => {
        if (!cancelled && channels.length > 0) setOnlineVisitChannels(channels);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, book.type, visitChannels]);

  // per-section loads
  useEffect(() => {
    let cancelled = false;
    const current = bookRef.current;

    if (!centerId) {
      setPaymentInfo(null);
      setHistory([]);
      setDescriptionState('');
      setInitialDescription('');
      setInsurancePrimary(null);
      setInsuranceSupplementary(null);
      setVisitChannelName(null);
      setLoading(IDLE_LOADING);
      // تشخیص بیمه حتی بدون مرکز معتبر ادامه یابد — دکمهٔ نسخه به آن وابسته است
      setPatientInsuranceType(null);
      setPatientInsuranceDetectedBookId(null);
      detectedBookRef.current = null;
      runInsuranceDetection(current, () => cancelled);
      return () => {
        cancelled = true;
      };
    }

    const userCenterId = current.user_center_id ?? centerMeta?.user_center_id ?? centerMeta?.external_id;
    const nextDescription = sanitizeTherapeuticText(String(current.description ?? ''));
    setDescriptionState(nextDescription);
    setInitialDescription(nextDescription);

    const shouldLoadHistory = Boolean(showPatientHistory && refId && userCenterId);
    const shouldLoadVisitChannel = String(centerId) === ONLINE_VISIT_CENTER_ID;

    setLoading({
      insurance: Boolean(displayPatientNationalCode(current.national_code)),
      paymentInfo: true,
      history: shouldLoadHistory,
      comment: true,
      visitChannel: shouldLoadVisitChannel,
    });

    const finish = (key: keyof SectionLoading) => {
      if (cancelled) return;
      setLoading(prev => (prev[key] ? { ...prev, [key]: false } : prev));
    };

    void getPaymentInfo(current.id)
      .then(pay => {
        if (!cancelled) setPaymentInfo(normalizePaymentInfo(pay));
      })
      .catch(() => {})
      .finally(() => finish('paymentInfo'));

    // بیمهٔ بیمار برای هر بیمار تازه detected می‌شود — نشت از بیمار قبلی ممنوع
    setPatientInsuranceType(null);
    setPatientInsuranceDetectedBookId(null);
    detectedBookRef.current = null;
    runInsuranceDetection(current, () => cancelled, () => finish('insurance'));

    if (shouldLoadVisitChannel) {
      void getSelectedOnlineVisitChannels(current.id)
        .then(ch => {
          if (cancelled) return;
          setVisitChannelName(parseSelectedOnlineChannel(ch));
        })
        .catch(() => {})
        .finally(() => finish('visitChannel'));
    }

    void getBookComment({
      bookId: current.id,
      centerId,
      userCenterId: userCenterId ?? centerId,
      refId,
    })
      .then(comm => {
        if (cancelled) return;
        const data = comm as { comment?: unknown; data?: { comment?: unknown } } | null;
        const text = sanitizeTherapeuticText(String(data?.comment ?? data?.data?.comment ?? nextDescription));
        setDescriptionState(text);
        setInitialDescription(text);
      })
      .catch(() => {})
      .finally(() => finish('comment'));

    if (shouldLoadHistory) {
      void getPatientHistory({ refId, userCenterId: userCenterId!, showOtherPlatform: platformName })
        .then(hist => {
          if (!cancelled) setHistory(sanitizeHistoryItems(unwrapHistory(hist)));
        })
        .catch(() => {})
        .finally(() => finish('history'));
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, centerId, refId, platformName, showPatientHistory, nationalCodeKey, userCenterIdKey, runInsuranceDetection]);

  /** انتخاب دستی بیمه برای همین نوبت معتبر است — گیت تشخیص رد می‌شود */
  const selectPatientInsurance = useCallback(
    (type: PatientInsuranceType | null) => {
      setPatientInsuranceType(type);
      setPatientInsuranceDetectedBookId(bookId);
      detectedBookRef.current = bookId;
    },
    [bookId],
  );

  const setDescription = useCallback((value: string) => setDescriptionState(sanitizeTherapeuticText(value)), []);
  const toggleHistoryList = useCallback(() => setShowHistoryList(open => !open), []);
  const toggleTherapeuticForm = useCallback(() => setShowTherapeuticForm(open => !open), []);

  const handleSaveDescription = useCallback(async () => {
    if (savingDescription || descriptionTooLong) return;
    const apiBookId = resolveBookApiId(book);
    if (!centerId || !apiBookId) {
      toast.error(t('page', apiBookId ? 'centerIdMissing' : 'bookIdMissing'));
      return;
    }
    const payload = sanitizeTherapeuticText(description.trim() || VISIT_COMPLETE_DESCRIPTION);
    const previous = initialDescription;
    setSavingDescription(true);
    setInitialDescription(payload);
    setDescriptionState(payload);
    try {
      await updateBookDescription(centerId, apiBookId, payload);
      toast.success(t('patient', 'descriptionSaved'));
      patchBook(book.id, { book_status: 'visited', description: payload });
      refreshBookData();
      setShowTherapeuticForm(false);
    } catch {
      setDescriptionState(previous);
      setInitialDescription(previous);
      toast.error(t('patient', 'descriptionSaveError'));
    } finally {
      setSavingDescription(false);
    }
  }, [book, centerId, description, descriptionTooLong, initialDescription, patchBook, refreshBookData, savingDescription]);

  const handleCancel = useCallback(async () => {
    if (!centerId) return;
    setCancelling(true);
    try {
      const res = await deleteBookFromPatientInfo({
        book_id: book.id,
        ref_id: refId,
        national_code: book.national_code ? String(book.national_code) : undefined,
        center_id: centerId,
      });
      toast.success(res.message || t('patient', 'cancelSuccess'));
      setShowCancelConfirm(false);
      handleClosePatient();
      refreshBookData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('patient', 'cancelError'));
    } finally {
      setCancelling(false);
    }
  }, [book, centerId, handleClosePatient, refId, refreshBookData]);

  const paymentDialogContent = (() => {
    if (bankId === 36) {
      return {
        title: t('patient', 'paymentServiceNewTitle'),
        body: t('patient', 'paymentServiceNewBody'),
        showFinance: true,
      };
    }
    if (bankId === 8) {
      return {
        title: t('patient', 'paymentServiceOldTitle'),
        body: t('patient', 'paymentServiceOldBody'),
        showFinance: false,
      };
    }
    return null;
  })();

  return {
    centerId,
    centerMeta,
    refId,
    platform,
    loading,
    insurancePrimary,
    insuranceSupplementary,
    patientInsuranceType,
    setPatientInsuranceType,
    selectPatientInsurance,
    patientInsuranceDetectedBookId,
    setPatientInsuranceDetectedBookId,
    markInsuranceDetected: (key: string) => {
      detectedBookRef.current = key;
    },
    showPatientHistory,
    showDelete,
    showPaymentService,
    paymentDialogContent,
    showPaymentDialog,
    setShowPaymentDialog,
    priorHistory,
    lastVisit,
    showHistoryList,
    toggleHistoryList,
    showTherapeuticForm,
    toggleTherapeuticForm,
    description,
    setDescription,
    savingDescription,
    descriptionTooLong,
    descriptionDirty,
    showCancelConfirm,
    setShowCancelConfirm,
    cancelling,
    handleSaveDescription,
    handleCancel,
    showHami,
    showSecureCall,
  };
}
