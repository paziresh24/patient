import TimeWheelSheet from '@/common/components/settings/timeWheelSheet';
import classNames from '@/common/utils/classNames';
import { CalendarClock, Clock, Fingerprint, Pencil, Phone } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { doctorBookTurn, getFreeTurns, lookupPatientData } from '../../../apis/myPatients';
import { t } from '../messages';
import { useMyPatients } from '../myPatientsContext';
import type { BookListCenter, FreeTurn } from '../types';
import { compareTimeStrings, getDayEndTimestamp, getFreeturnDefaultRange, timeStringToTimestamp } from '../utils/booking';
import { fromPersianNumber, formatClock, getTodayStart, toPersianNumber } from '../utils/dates';
import {
  getIranMobileValidation,
  isValidIranMobile,
  isValidIranMobileInput,
  normalizeIranMobileInput,
  normalizeIranMobileValue,
} from '../utils/mobile';
import { listActiveOfficeCenters } from '../utils/status';
import { JalaliPicker } from './jalaliPicker';
import { formatJalaliSlashDate, formatJalaliSlashDateTime, getPatientInitials } from './patientInfo/utils';
import { ActionBar, ActionButton, Avatar, Field, OutlineButton, Row, Section, Spinner, SubScreen } from './ui';

type Step = 'center' | 'national' | 'booktime';

const normalizeNationalCode = (value: string) => fromPersianNumber(value).replace(/\D/g, '').slice(0, 10);

const pickString = (data: Record<string, unknown>, keys: string[]): string => {
  for (const key of keys) {
    const val = data[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (typeof val === 'number' && !Number.isNaN(val)) return String(val);
  }
  return '';
};

/** nelson's wheel time picker (hour + minute wheels, 1-minute steps) behind a field */
const TimeField = ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1.5 text-[12.5px] text-[#767c86]">
      <span>{label}</span>
      <button
        type="button"
        aria-label={label}
        onClick={() => setOpen(true)}
        className="flex h-11 w-full items-center justify-start gap-2 rounded-xl bg-gray-100 px-3 text-[15px] font-medium tabular-nums text-[#222] active:bg-gray-200"
      >
        <Clock size={16} strokeWidth={1.8} className="text-[#8a8a8a]" aria-hidden />
        <bdi dir="ltr">{toPersianNumber(value)}</bdi>
      </button>
      <TimeWheelSheet open={open} title={label} value={value} onChange={onChange} onClose={() => setOpen(false)} />
    </div>
  );
};

/**
 * ثبت نوبت جدید توسط پزشک (full screens): کدملی → (استعلام) → اولین نوبت خالی / نوبت‌های خالی / زمان دلخواه.
 * Mounted while any `add*` screen is open, so its state survives the nested screens.
 */
export const AddFlow = () => {
  const {
    screen,
    screenParam,
    openScreen,
    closeScreen,
    addPatientCenter,
    addPatientOfficeChoices,
    addPatientCalendarSlot,
    centers,
    selectedCenter,
    selectedCenterObj,
    holidayTitleByDay,
    handleCloseAddPatient,
    handleAddPatientSuccess,
  } = useMyPatients();

  // after a reload the context has no choice made yet: derive it from the selected center
  const offices = useMemo(() => listActiveOfficeCenters(centers), [centers]);
  const startCenter = addPatientCenter ?? (addPatientOfficeChoices ? null : selectedCenter !== 'all' && selectedCenterObj && offices.includes(selectedCenterObj) ? selectedCenterObj : offices.length === 1 ? offices[0] : null);
  const officeChoices = addPatientOfficeChoices ?? (startCenter ? null : offices);

  const [bookingCenter, setBookingCenter] = useState<BookListCenter | null>(startCenter);
  const [step, setStep] = useState<Step>(startCenter ? 'national' : 'center');
  const [nationalCode, setNationalCode] = useState('');
  const [fullname, setFullname] = useState('');
  const [cell, setCell] = useState('');
  const [inputFullname, setInputFullname] = useState('');
  const [inputCell, setInputCell] = useState('');
  const [apiFullnameReturned, setApiFullnameReturned] = useState(false);
  const [firstFreeTurn, setFirstFreeTurn] = useState<FreeTurn | null>(null);
  const [loadingNational, setLoadingNational] = useState(false);
  const [loadingFirstFree, setLoadingFirstFree] = useState(false);
  const [loadingBook, setLoadingBook] = useState(false);
  const [bookingSlotFrom, setBookingSlotFrom] = useState<number | null>(null);
  const [preferDate, setPreferDate] = useState<number | null>(null);
  const [preferSlots, setPreferSlots] = useState<FreeTurn[]>([]);
  const [loadingPreferSlots, setLoadingPreferSlots] = useState(false);
  const [customFromTime, setCustomFromTime] = useState(addPatientCalendarSlot?.fromTime ?? '09:00');
  const [customToTime, setCustomToTime] = useState(addPatientCalendarSlot?.toTime ?? '09:30');
  const [customDate, setCustomDate] = useState<number | null>(addPatientCalendarSlot?.dayTimestamp ?? null);
  const [nationalError, setNationalError] = useState<string | null>(null);
  const [patientError, setPatientError] = useState<string | null>(null);
  const [cellError, setCellError] = useState<string | null>(null);
  const [customTimeError, setCustomTimeError] = useState<string | null>(null);
  const loadFirstFreeSeq = useRef(0);

  const centerId = bookingCenter?.id ?? '';
  const userCenterId = bookingCenter?.user_center_id ?? bookingCenter?.id ?? '';
  const needsManualName = !apiFullnameReturned;
  const needsManualCell = !apiFullnameReturned || !isValidIranMobile(cell);

  // office choice resolved late (reload / centers arrived after mount)
  useEffect(() => {
    if (bookingCenter || !startCenter) return;
    setBookingCenter(startCenter);
    setStep('national');
  }, [bookingCenter, startCenter]);

  const loadFirstFreeTurn = useCallback(async () => {
    const seq = ++loadFirstFreeSeq.current;
    setLoadingFirstFree(true);
    try {
      const { from, to } = getFreeturnDefaultRange(getTodayStart());
      const list = await getFreeTurns({ center_id: centerId, user_center_id: userCenterId, from, to });
      if (seq === loadFirstFreeSeq.current) setFirstFreeTurn(list[0] ?? null);
    } catch {
      if (seq === loadFirstFreeSeq.current) setFirstFreeTurn(null);
      toast.error(t('addBook', 'freeturnsError'));
    } finally {
      if (seq === loadFirstFreeSeq.current) setLoadingFirstFree(false);
    }
  }, [centerId, userCenterId]);

  const resolvePatientInfo = useCallback(() => {
    const manualName = inputFullname.trim();
    const manualCell = normalizeIranMobileInput(inputCell);
    const apiName = fullname.trim();
    const apiCell = normalizeIranMobileValue(cell);
    if (apiName && isValidIranMobile(apiCell)) return { fullname: apiName, cell: apiCell };
    if (manualName && isValidIranMobileInput(manualCell)) return { fullname: manualName, cell: manualCell };
    if (apiName && isValidIranMobileInput(manualCell)) return { fullname: apiName, cell: manualCell };
    return { fullname: apiName || manualName, cell: manualCell || apiCell };
  }, [fullname, cell, inputFullname, inputCell]);

  const validatePatientMobile = useCallback((): boolean => {
    const info = resolvePatientInfo();
    if (!info.fullname.trim()) {
      setPatientError(t('addBook', 'patientInfoRequired'));
      toast.error(t('addBook', 'patientInfoRequired'));
      return false;
    }
    const mobileState = getIranMobileValidation(info.cell);
    if (mobileState === 'empty') {
      setCellError(t('addBook', 'cellRequired'));
      toast.error(t('addBook', 'cellRequired'));
      return false;
    }
    if (mobileState === 'invalid') {
      setCellError(t('addBook', 'cellInvalid'));
      toast.error(t('addBook', 'cellInvalid'));
      return false;
    }
    setCellError(null);
    setPatientError(null);
    return true;
  }, [resolvePatientInfo]);

  const executeBook = useCallback(
    async (from: number, to: number): Promise<boolean> => {
      if (!bookingCenter) return false;
      if (!validatePatientMobile()) return false;
      const info = resolvePatientInfo();
      const code = normalizeNationalCode(nationalCode);
      setLoadingBook(true);
      try {
        const result = await doctorBookTurn(
          { center_id: centerId, user_center_id: userCenterId, from, to },
          { center_id: centerId, user_center_id: userCenterId, fullname: info.fullname, cell: info.cell, national_code: code },
        );
        if (!result.success) {
          toast.error(
            result.message === 'request_code_missing' ? t('addBook', 'requestCodeMissing') : result.message || t('addBook', 'bookFailed'),
          );
          return false;
        }
        toast.success(result.message || t('addBook', 'bookSuccess'));
        handleAddPatientSuccess(bookingCenter);
        handleCloseAddPatient();
        return true;
      } catch {
        toast.error(t('addBook', 'bookError'));
        return false;
      } finally {
        setLoadingBook(false);
      }
    },
    [bookingCenter, validatePatientMobile, resolvePatientInfo, nationalCode, centerId, userCenterId, handleAddPatientSuccess, handleCloseAddPatient],
  );

  const handleLookupNational = async () => {
    if (!bookingCenter) return;
    const code = normalizeNationalCode(nationalCode);
    if (!code) {
      setNationalError(t('addBook', 'nationalCodeRequired'));
      toast.error(t('addBook', 'nationalCodeRequired'));
      return;
    }
    if (code.length !== 10) {
      setNationalError(t('addBook', 'nationalCodeInvalid'));
      toast.error(t('addBook', 'nationalCodeInvalid'));
      return;
    }
    setNationalError(null);
    setNationalCode(code);
    setFullname('');
    setCell('');
    setInputFullname('');
    setInputCell('');
    if (!addPatientCalendarSlot) setCustomDate(null);
    setPreferDate(null);

    setLoadingNational(true);
    try {
      const meta = await lookupPatientData(code);
      const apiFullname = pickString(meta, ['fullname', 'display_name', 'name', 'patient_name']);
      const apiCell = normalizeIranMobileValue(pickString(meta, ['cell', 'mobile', 'phone', 'user_cell']));
      const found = Boolean(apiFullname);
      setApiFullnameReturned(found);
      setFullname(apiFullname);
      setCell(apiCell);
      setStep('booktime');
      if (found) toast.success(t('addBook', 'patientFound'));
      else toast(t('addBook', 'patientNotFound'));
      // a tapped calendar slot goes straight to the time form
      if (addPatientCalendarSlot) openScreen('addCustom');
      else await loadFirstFreeTurn();
    } catch {
      toast.error(t('addBook', 'patientLookupError'));
    } finally {
      setLoadingNational(false);
    }
  };

  const handleEditNationalCode = () => {
    setStep('national');
    setApiFullnameReturned(false);
    setFullname('');
    setCell('');
    setInputFullname('');
    setInputCell('');
    setFirstFreeTurn(null);
    setPreferDate(null);
    setPreferSlots([]);
    if (!addPatientCalendarSlot) setCustomDate(null);
    setNationalError(null);
    setPatientError(null);
    setCellError(null);
    setCustomTimeError(null);
  };

  const loadPreferDaySlots = async (dayTs: number) => {
    setPreferDate(dayTs);
    setCustomDate(dayTs);
    setLoadingPreferSlots(true);
    try {
      setPreferSlots(await getFreeTurns({ center_id: centerId, user_center_id: userCenterId, from: dayTs, to: getDayEndTimestamp(dayTs) }));
    } catch {
      setPreferSlots([]);
      toast.error(t('addBook', 'freeturnsError'));
    } finally {
      setLoadingPreferSlots(false);
    }
  };

  const handlePreferSlotBook = async (turn: FreeTurn) => {
    if (loadingBook) return;
    setBookingSlotFrom(turn.from);
    try {
      await executeBook(turn.from, turn.to);
    } finally {
      setBookingSlotFrom(null);
    }
  };

  const handleCustomTimeBook = async () => {
    if (!validatePatientMobile()) return;
    if (!compareTimeStrings(customFromTime, customToTime)) {
      setCustomTimeError(t('addBook', 'endTimeBeforeStart'));
      toast.error(t('addBook', 'endTimeBeforeStart'));
      return;
    }
    setCustomTimeError(null);
    const dayStart = customDate ?? getTodayStart();
    const from = timeStringToTimestamp(dayStart, customFromTime);
    const to = timeStringToTimestamp(dayStart, customToTime);
    if (from >= to) {
      setCustomTimeError(t('addBook', 'endTimeBeforeStart'));
      toast.error(t('addBook', 'endTimeBeforeStart'));
      return;
    }
    await executeBook(from, to);
  };

  const firstFreeLabel = firstFreeTurn
    ? `${t('addBook', 'firstFreeTurn')}: ${formatJalaliSlashDateTime(firstFreeTurn.from)}`
    : t('addBook', 'noFirstFreeTurn');

  // ---- screens ---------------------------------------------------------------------------------------

  const preferSheet =
    screen === 'addPrefer' ? (
      <SubScreen title={t('addBook', 'preferBooktimeTitle')} onBack={() => !loadingBook && closeScreen()}>
        <p className="px-1 text-[12.5px] text-[#767c86]">{t('addBook', 'selectDayHint')}</p>
        <JalaliPicker
          selectedDate={preferDate}
          onSelect={dayTs => !loadingBook && void loadPreferDaySlots(dayTs)}
          holidayTitleByDay={holidayTitleByDay}
          minDate={getTodayStart()}
        />
        {preferDate ? (
          <section className="flex flex-col gap-2">
            <p className="px-1 text-[12.5px] text-[#767c86]">{t('addBook', 'selectSlotHint')}</p>
            {loadingPreferSlots ? (
              <div className="flex justify-center py-5 text-primary">
                <Spinner />
              </div>
            ) : preferSlots.length === 0 ? (
              <Section>
                <p className="px-4 py-5 text-center text-[13px] text-[#767c86]">{t('addBook', 'noFreeTurnsDay')}</p>
              </Section>
            ) : (
              <Section>
                <div className="grid grid-cols-4 gap-2 p-3">
                  {preferSlots.map((turn, idx) => {
                    const isThis = loadingBook && bookingSlotFrom === turn.from;
                    return (
                      <button
                        key={`${turn.from}-${idx}`}
                        type="button"
                        onClick={() => void handlePreferSlotBook(turn)}
                        disabled={loadingBook}
                        aria-busy={isThis || undefined}
                        aria-label={isThis ? t('addBook', 'booking') : undefined}
                        className={classNames(
                          'flex h-11 items-center justify-center rounded-xl text-[14px] font-medium tabular-nums transition-colors disabled:opacity-50',
                          isThis ? 'bg-primary text-white' : 'bg-gray-100 text-[#222] active:bg-primary/10',
                        )}
                      >
                        {isThis ? <Spinner className="h-4 w-4" /> : formatClock(turn.from)}
                      </button>
                    );
                  })}
                </div>
              </Section>
            )}
          </section>
        ) : null}
      </SubScreen>
    ) : null;

  const customSheet =
    screen === 'addCustom' ? (
      <SubScreen title={t('addBook', 'customTimeTitle')} onBack={() => !loadingBook && closeScreen()}>
        {customDate ? (
          <Section>
            <Row
              icon={CalendarClock}
              title={t('addBook', 'selectedDateLabel')}
              subtitle={<bdi dir="ltr">{formatJalaliSlashDate(customDate)}</bdi>}
              onClick={() => setCustomDate(null)}
              end={<Pencil size={18} strokeWidth={1.8} className="text-primary" aria-label={t('addBook', 'changeSelectedDate')} />}
            />
          </Section>
        ) : (
          <>
            <p className="px-1 text-[12.5px] text-[#767c86]">{t('addBook', 'selectDayHint')}</p>
            <JalaliPicker selectedDate={customDate} onSelect={setCustomDate} holidayTitleByDay={holidayTitleByDay} minDate={getTodayStart()} />
          </>
        )}
        <Section>
          <div className="grid grid-cols-2 gap-3 p-3">
            <TimeField
              label={t('addBook', 'fromTimeLabel')}
              value={customFromTime}
              onChange={next => {
                setCustomFromTime(next);
                setCustomTimeError(null);
              }}
            />
            <TimeField
              label={t('addBook', 'toTimeLabel')}
              value={customToTime}
              onChange={next => {
                setCustomToTime(next);
                setCustomTimeError(null);
              }}
            />
          </div>
        </Section>
        {customTimeError ? <p className="px-1 text-[12.5px] text-red-500">{customTimeError}</p> : null}
        {/* the name / mobile fields live on the previous screen here, so their errors surface on this one */}
        {patientError ? <p className="px-1 text-[12.5px] text-red-500">{patientError}</p> : null}
        {cellError ? <p className="px-1 text-[12.5px] text-red-500">{cellError}</p> : null}
        <ActionBar>
          <ActionButton disabled={loadingBook} onClick={() => void handleCustomTimeBook()}>
            {loadingBook ? t('addBook', 'booking') : t('addBook', 'submit')}
          </ActionButton>
        </ActionBar>
      </SubScreen>
    ) : null;

  return (
    <>
    <SubScreen title={t('addBook', 'title')} onBack={handleCloseAddPatient}>
      {step === 'center' && officeChoices && officeChoices.length > 1 ? (
        <>
          <p className="px-1 text-[12.5px] text-[#767c86]">{t('addBook', 'centerPickHint')}</p>
          <Section>
            {officeChoices.map(office => (
              <Row
                key={String(office.id)}
                title={office.name}
                subtitle={office.address || undefined}
                onClick={() => {
                  setBookingCenter(office);
                  setStep('national');
                }}
              />
            ))}
          </Section>
        </>
      ) : null}

      {step === 'national' ? (
        <>
          <Section title={t('addBook', 'nationalCodeLabel')} footer={nationalError ?? undefined}>
            <Field
              value={toPersianNumber(nationalCode)}
              onValueChange={value => {
                setNationalCode(normalizeNationalCode(value));
                setNationalError(null);
              }}
              onKeyDown={event => event.key === 'Enter' && void handleLookupNational()}
              placeholder={t('addBook', 'nationalCodePlaceholder')}
              aria-label={t('addBook', 'nationalCodeLabel')}
              inputMode="numeric"
              error={Boolean(nationalError)}
              autoFocus
            />
          </Section>
          <ActionBar>
            <ActionButton disabled={loadingNational} aria-busy={loadingNational} onClick={() => void handleLookupNational()}>
              {loadingNational ? t('addBook', 'checking') : t('addBook', 'submit')}
            </ActionButton>
          </ActionBar>
        </>
      ) : null}

      {step === 'booktime' ? (
        <>
          {apiFullnameReturned && fullname.trim() ? (
            <Section>
              <div className="flex items-center gap-3 px-4 py-3">
                <Avatar initials={getPatientInitials(fullname)} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[15px] font-medium leading-6 text-[#222]">{fullname}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-[#767c86]">
                    <span className="inline-flex items-center gap-1">
                      <Fingerprint size={14} strokeWidth={1.8} aria-hidden />
                      <bdi dir="ltr">{toPersianNumber(nationalCode)}</bdi>
                    </span>
                    {isValidIranMobile(cell) ? (
                      <span className="inline-flex items-center gap-1">
                        <Phone size={14} strokeWidth={1.8} aria-hidden />
                        <bdi dir="ltr">{toPersianNumber(normalizeIranMobileValue(cell))}</bdi>
                      </span>
                    ) : null}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleEditNationalCode}
                  aria-label={t('addBook', 'changeNationalCode')}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-primary active:bg-black/[0.06]"
                >
                  <Pencil size={18} strokeWidth={1.8} aria-hidden />
                </button>
              </div>
            </Section>
          ) : null}

          {needsManualName ? (
            <Section title={t('addBook', 'fullnameLabel')}>
              <Field
                value={inputFullname}
                onValueChange={value => {
                  setInputFullname(value);
                  setPatientError(null);
                }}
                placeholder={t('addBook', 'fullnamePlaceholder')}
                aria-label={t('addBook', 'fullnameLabel')}
                autoFocus
              />
            </Section>
          ) : null}
          {needsManualCell ? (
            <Section title={t('addBook', 'cellLabel')}>
              <Field
                value={toPersianNumber(inputCell)}
                onValueChange={value => {
                  setInputCell(normalizeIranMobileInput(value));
                  setCellError(null);
                  setPatientError(null);
                }}
                onBlur={() => {
                  if (inputCell && getIranMobileValidation(inputCell) === 'invalid') setCellError(t('addBook', 'cellInvalid'));
                }}
                placeholder={t('addBook', 'cellPlaceholder')}
                aria-label={t('addBook', 'cellLabel')}
                inputMode="tel"
                autoComplete="tel"
                maxLength={11}
                error={Boolean(cellError)}
                autoFocus={!needsManualName}
              />
            </Section>
          ) : null}
          {/* nelson: both inline errors under the fields (cell first, then the patient one) */}
          {cellError ? <p className="px-1 text-[12.5px] text-red-500">{cellError}</p> : null}
          {patientError ? <p className="px-1 text-[12.5px] text-red-500">{patientError}</p> : null}

          {addPatientCalendarSlot ? (
            <>
              {/* a tapped calendar slot: the chosen day + time replaces the three booking options */}
              {customDate ? (
                <Section>
                  <Row
                    icon={CalendarClock}
                    title={t('addBook', 'selectedDateLabel')}
                    subtitle={
                      <bdi dir="ltr">
                        {`${formatJalaliSlashDate(customDate)} · ${toPersianNumber(customFromTime)} – ${toPersianNumber(customToTime)}`}
                      </bdi>
                    }
                    onClick={loadingBook ? undefined : () => openScreen('addCustom')}
                    end={<Pencil size={18} strokeWidth={1.8} className="text-primary" aria-label={t('addBook', 'changeSelectedDate')} />}
                  />
                </Section>
              ) : null}
              {customTimeError ? <p className="px-1 text-[12.5px] text-red-500">{customTimeError}</p> : null}
              <ActionBar>
                <ActionButton disabled={loadingBook} onClick={() => void handleCustomTimeBook()}>
                  {loadingBook ? t('addBook', 'booking') : t('addBook', 'submit')}
                </ActionButton>
              </ActionBar>
            </>
          ) : (
            <>
              {/* nelson: three stacked actions — first free (filled, spinner while looking it up), free slots, custom time (outline + clock) */}
              <div className="flex flex-col gap-2">
                <ActionButton disabled={!firstFreeTurn || loadingBook || loadingFirstFree} onClick={() => firstFreeTurn && void executeBook(firstFreeTurn.from, firstFreeTurn.to)}>
                  {loadingFirstFree ? <Spinner /> : firstFreeLabel}
                </ActionButton>
                <ActionButton variant="plain" className="!h-12 bg-primary/10" disabled={loadingBook} onClick={() => openScreen('addPrefer')}>
                  {t('addBook', 'preferBooktime')}
                </ActionButton>
                <OutlineButton icon={Clock} disabled={loadingBook} onClick={() => openScreen('addCustom')}>
                  {t('addBook', 'customTimeGhost')}
                </OutlineButton>
              </div>
              {loadingBook ? (
                <ActionBar>
                  <ActionButton disabled>{t('addBook', 'booking')}</ActionButton>
                </ActionBar>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </SubScreen>
    {preferSheet}
    {customSheet}
    </>
  );
};
