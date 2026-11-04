import {
  CalendarDays,
  MapPin,
  Clock,
  Fingerprint,
  Globe,
  Hash,
  Phone,
  Receipt,
  ReceiptText,
  ShieldBan,
  Stethoscope,
  Wallet,
} from 'lucide-react';
import { t, tf, paymentStatusLabel } from '../../messages';
import { useMyPatients } from '../../myPatientsContext';
import type { AppointmentBook } from '../../types';
import { formatClock } from '../../utils/dates';
import { displayPatientNationalCode } from '../../utils/mobile';
import { canBlockPatient, formatBookDisplayName, historyVisitTypeLabel, readBookRefId, readHistoryRefId } from '../../utils/patient';
import { appointmentCostToman, getVisitButtonVariant, isOnlineAppointmentBook } from '../../utils/status';
import { OutlineButton, TextAreaField, ConfirmDialog, Section, SubScreen } from '../ui';
import { BlockScreen } from './blockDialog';
import { Collapsible, InfoRow, InsurerMark, PaymentBadge, PaymentInfoButton, SkeletonLines } from './parts';
import { InsuranceScreen, NationalCodeScreen, OtpScreen, PrescriptionRows } from './prescriptionSection';
import { useLegacyPrescription } from './useLegacyPrescription';
import { usePatientInfoSheet } from './usePatientInfoSheet';
import { usePrescriptionButton } from './usePrescriptionButton';
import { useScreenBridge } from './useScreenBridge';
import {
  BILL_URL,
  EXTERNAL_PRESCRIBE_BASE_URL,
  formatDayWithWeekday,
  formatHistoryRowDate,
  formatNumberFa,
  formatTomanFa,
  getPatientInitials,
  PATIENT_NOTE_MAX_LENGTH,
} from './utils';
import { isChatViaVisitStatus, useVisitStatusForBook, VisitActionRow } from './visitAction';

export { usePrescriptionTrackingByBook } from './usePrescriptionTrackingByBook';
export type { PrescriptionTrackingByBook } from './usePrescriptionTrackingByBook';

const PatientBody = ({ book }: { book: AppointmentBook }) => {
  const {
    screen,
    openScreen,
    closeScreen,
    handleClosePatient,
    handleVisitToggle,
    openHamiChat,
    pendingVisitIds,
    externalPrescriptions,
    hamiChatBook,
    prescriptionV2Enabled,
    prescriptionInsuranceEligible,
  } = useMyPatients();

  const sheet = usePatientInfoSheet(book);
  const rx = usePrescriptionButton({
    book,
    centerId: sheet.centerId,
    centerMeta: sheet.centerMeta,
    patientInsuranceType: sheet.patientInsuranceType,
    patientInsuranceDetectedBookId: sheet.patientInsuranceDetectedBookId,
    selectPatientInsurance: sheet.selectPatientInsurance,
  });
  const legacy = useLegacyPrescription(book, sheet.centerId);
  const bookId = String(book.id);

  useScreenBridge(rx.insurancePickerOpen, rx.closeInsurancePicker, 'insurance', bookId);
  useScreenBridge(rx.nationalCodeModalOpen, rx.closeNationalCodeModal, 'nationalCode', bookId);
  useScreenBridge(legacy.showSalamatOtp, () => legacy.setShowSalamatOtp(false), 'otp', bookId);

  const isOnline = isOnlineAppointmentBook(book);
  const visitStatus = useVisitStatusForBook(book.id, isOnline, hamiChatBook != null && String(hamiChatBook.id) === bookId);

  const name = formatBookDisplayName(book);
  const nationalCode = displayPatientNationalCode(book.national_code);
  const platformName = sheet.platform?.p_name || sheet.platform?.name || t('common', 'dash');
  const centerName = book.type !== 'online' ? sheet.centerMeta?.name ?? null : null;
  const toman = appointmentCostToman(book);
  const trackingCode = rx.button?.trackingCode?.trim() || null;
  const refId = readBookRefId(book);
  const cell = book.cell ? String(book.cell) : '';

  const canOpenChat = Boolean(sheet.showHami);
  const chatViaVisitStatus = isChatViaVisitStatus(book, canOpenChat);
  const visiting = getVisitButtonVariant(book) === 'end';
  const visitPending = pendingVisitIds.has(bookId);
  const showBlockCta = canBlockPatient(book);
  const showPaymentInfoIcon = !sheet.loading.paymentInfo && sheet.showPaymentService && sheet.paymentDialogContent != null;
  const v2Active = prescriptionV2Enabled && prescriptionInsuranceEligible === true;

  const openExternalPrescription = (link: string) => {
    const url = `${EXTERNAL_PRESCRIBE_BASE_URL}${link}?appointment_id=${encodeURIComponent(bookId)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const noteSummary = sheet.description.trim() || t('patient', 'therapeuticDescCollapsed');

  return (
    <>
      <SubScreen
        title={t('patient', 'title')}
        onBack={handleClosePatient}
        header={
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/5 text-[15px] font-bold text-primary"
            >
              {getPatientInitials(name) ?? '؟'}
            </span>
            <div className="min-w-0">
              <h2 id="mp-patient-title" className="break-words text-[17px] font-bold leading-6 text-[#222]">
                {name}
              </h2>
              {centerName ? <p className="truncate text-[12.5px] leading-5 text-[#767c86]">{centerName}</p> : null}
            </div>
          </div>
        }
        footer={
          <>
            <VisitActionRow
              book={book}
              visitStatus={visitStatus.entry}
              visitStatusLoading={visitStatus.loading}
              pending={visitPending}
              onToggle={() => void handleVisitToggle(book, !visiting)}
              onOpenChat={chatViaVisitStatus ? () => openHamiChat(book) : undefined}
            />
            <PrescriptionRows rx={rx} legacy={legacy} v2={v2Active} />
            {externalPrescriptions.map(item => (
              <OutlineButton key={`${item.link}-${item.title}`} onClick={() => openExternalPrescription(item.link)}>
                {item.title}
              </OutlineButton>
            ))}
            {canOpenChat && !chatViaVisitStatus ? <OutlineButton onClick={() => openHamiChat(book)}>{t('patient', 'hamiChat')}</OutlineButton> : null}
            {sheet.showDelete || showBlockCta ? (
              <div className="mt-1 flex flex-col gap-2 border-t border-black/[0.06] pt-3">
                {sheet.showDelete ? (
                  <OutlineButton tone="danger" onClick={() => sheet.setShowCancelConfirm(true)}>
                    {t('patient', 'cancelBook')}
                  </OutlineButton>
                ) : null}
                {showBlockCta ? (
                  <OutlineButton tone="muted" icon={ShieldBan} aria-label={t('block', 'ctaAria')} onClick={() => openScreen('block', bookId)}>
                    {t('block', 'cta')}
                  </OutlineButton>
                ) : null}
              </div>
            ) : null}
          </>
        }
      >
        <Section title={t('patient', 'groupIdentity')}>
          <InfoRow
            icon={Phone}
            label={t('patient', 'labelCell')}
            value={cell ? formatNumberFa(cell) : t('common', 'dash')}
            mono
            copyValue={cell || undefined}
            copyHint={t('card', 'copyCellHint')}
            copySuccessMessage={t('table', 'copyCellSuccess')}
          />
          {nationalCode ? (
            <InfoRow
              icon={Fingerprint}
              label={t('patient', 'labelNationalCode')}
              value={formatNumberFa(nationalCode)}
              mono
              copyValue={String(book.national_code)}
              copyHint={t('card', 'copyNationalHint')}
              copySuccessMessage={t('table', 'copyNationalSuccess')}
            />
          ) : null}
          {trackingCode ? (
            <InfoRow
              icon={ReceiptText}
              label={t('patient', 'labelPrescriptionTracking')}
              value={formatNumberFa(trackingCode)}
              mono
              copyValue={trackingCode}
              copyHint={t('card', 'copyPrescriptionTrackingHint')}
              copySuccessMessage={t('table', 'copyPrescriptionTrackingSuccess')}
            />
          ) : null}
          {sheet.loading.insurance && nationalCode ? (
            <SkeletonLines rows={2} />
          ) : (
            <>
              {sheet.insurancePrimary ? (
                <InfoRow label={t('patient', 'labelInsurance')} value={sheet.insurancePrimary} lead={<InsurerMark name={sheet.insurancePrimary} />} />
              ) : null}
              {sheet.insuranceSupplementary ? (
                <InfoRow label={t('patient', 'labelSupplementaryInsurance')} value={sheet.insuranceSupplementary} lead={<InsurerMark name={sheet.insuranceSupplementary} />} />
              ) : null}
            </>
          )}
        </Section>

        <Section title={t('patient', 'groupAppointment')}>
          <InfoRow icon={CalendarDays} label={t('patient', 'labelDate')} value={book.from ? formatDayWithWeekday(book.from) : t('common', 'dash')} />
          <InfoRow icon={Clock} label={t('patient', 'labelTime')} value={book.from ? formatClock(book.from) : t('common', 'dash')} />
          {centerName ? <InfoRow icon={MapPin} label={t('patient', 'labelCenterName')} value={centerName} /> : null}
          <InfoRow icon={Stethoscope} label={t('patient', 'labelVisitType')} value={isOnline ? t('common', 'onlineVisit') : t('common', 'inPerson')} />
          <InfoRow icon={Globe} label={t('patient', 'labelPlatform')} value={platformName} />
        </Section>

        <Section title={t('patient', 'groupFinancial')}>
          <InfoRow
            icon={Hash}
            label={t('patient', 'labelRefId')}
            value={refId ? formatNumberFa(refId) : t('common', 'dash')}
            mono
            copyValue={refId || undefined}
            copyHint={t('card', 'copyRefIdHint')}
            copySuccessMessage={t('table', 'copyRefIdSuccess')}
          />
          <InfoRow
            icon={Wallet}
            label={t('patient', 'labelPaymentStatus')}
            value={<PaymentBadge label={paymentStatusLabel(book.payment_status)} status={book.payment_status} />}
            end={showPaymentInfoIcon ? <PaymentInfoButton onClick={() => sheet.setShowPaymentDialog(true)} /> : undefined}
          />
          <InfoRow icon={Receipt} label={t('patient', 'labelCost')} value={toman > 0 ? formatTomanFa(toman) : t('common', 'dash')} />
        </Section>

        {sheet.showPatientHistory ? (
          <>
            <Section title={t('patient', 'visitHistoryTitle')}>
              {sheet.loading.history ? (
                <SkeletonLines rows={3} />
              ) : sheet.priorHistory.length > 0 && sheet.lastVisit ? (
                <Collapsible
                  summary={tf('patient', 'visitHistoryLast', { date: formatHistoryRowDate(sheet.lastVisit) })}
                  open={sheet.showHistoryList}
                  onToggle={sheet.toggleHistoryList}
                >
                  <div className="px-4 pb-3 pt-1" role="table">
                    <div className="grid grid-cols-[1.2fr_1fr_1fr] gap-2 border-b border-black/[0.06] pb-1.5 text-[12px] text-[#8a8a8a]" role="row">
                      <span role="columnheader">{t('patient', 'visitHistoryColumnsDate')}</span>
                      <span role="columnheader">{t('patient', 'visitHistoryColumnsType')}</span>
                      <span role="columnheader">{t('patient', 'visitHistoryColumnsRef')}</span>
                    </div>
                    {sheet.priorHistory.map((item, index) => (
                      <div
                        key={index}
                        className="grid grid-cols-[1.2fr_1fr_1fr] gap-2 border-b border-black/[0.04] py-2 text-[13px] leading-6 text-[#222]"
                        role="row"
                      >
                        <span role="cell">{formatHistoryRowDate(item)}</span>
                        <span role="cell">{historyVisitTypeLabel(item)}</span>
                        <span role="cell">
                          <bdi dir="ltr">{formatNumberFa(readHistoryRefId(item))}</bdi>
                        </span>
                      </div>
                    ))}
                    {/* nelson lists the comments after the whole table, not under each row */}
                    {sheet.priorHistory.map((item, index) =>
                      item.comment || item.showComment ? (
                        <p key={`c-${index}`} className="mt-2 break-words text-[12.5px] leading-6 text-[#767c86]">
                          {String(item.comment ?? item.showComment)}
                        </p>
                      ) : null,
                    )}
                  </div>
                </Collapsible>
              ) : (
                <p className="px-4 py-4 text-center text-[13px] leading-6 text-[#767c86]">
                  {t('patient', 'historyEmpty')}
                  <span className="block text-[12px]">{t('patient', 'historyEmptyHint')}</span>
                </p>
              )}
            </Section>

            <Section title={t('patient', 'therapeuticDescTitle')}>
              <Collapsible summary={noteSummary} open={sheet.showTherapeuticForm} onToggle={sheet.toggleTherapeuticForm}>
                <p className="px-4 pb-1 text-[12.5px] leading-6 text-[#767c86]">{t('patient', 'therapeuticDescHint')}</p>
                <TextAreaField
                  rows={3}
                  value={sheet.description}
                  onChange={event => sheet.setDescription(event.target.value)}
                  placeholder={t('patient', 'therapeuticDescPlaceholder')}
                  maxLength={PATIENT_NOTE_MAX_LENGTH + 50}
                />
                <div className="flex items-center justify-between gap-3 px-4 pb-3">
                  {sheet.descriptionTooLong ? (
                    <span className="min-w-0 text-[12.5px] leading-5 text-red-500">
                      {tf('patient', 'descriptionTooLong', { max: String(PATIENT_NOTE_MAX_LENGTH) })}
                    </span>
                  ) : (
                    <span className="min-w-0 text-[12.5px] leading-5 text-[#767c86]">{t('patient', 'therapeuticDescFootnote')}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => void sheet.handleSaveDescription()}
                    disabled={sheet.savingDescription || sheet.descriptionTooLong}
                    className="shrink-0 rounded-lg px-2 py-2 text-[14px] font-medium text-primary active:bg-black/[0.04] disabled:opacity-50"
                  >
                    {sheet.savingDescription ? t('common', 'saving') : t('patient', 'therapeuticDescSubmit')}
                  </button>
                </div>
              </Collapsible>
            </Section>
          </>
        ) : null}

      </SubScreen>

      <ConfirmDialog
        open={sheet.showPaymentDialog}
        title={sheet.paymentDialogContent?.title ?? ''}
        showClose
        onDismiss={() => sheet.setShowPaymentDialog(false)}
        actions={
          sheet.paymentDialogContent?.showFinance
            ? [
                {
                  label: t('patient', 'paymentServiceFinanceCta'),
                  tone: 'primary' as const,
                  onClick: () => window.open(BILL_URL, '_blank', 'noopener,noreferrer'),
                },
              ]
            : []
        }
      >
        {sheet.paymentDialogContent?.body}
      </ConfirmDialog>

      {/* nelson's cancel dialog has no title: message + sms note, then the danger action and the dismiss link */}
      <ConfirmDialog
        open={sheet.showCancelConfirm}
        onDismiss={() => !sheet.cancelling && sheet.setShowCancelConfirm(false)}
        actions={[
          {
            label: sheet.cancelling ? t('patient', 'cancelling') : t('patient', 'cancelBook'),
            tone: 'danger',
            loading: sheet.cancelling,
            showLabelWhileLoading: true,
            onClick: () => void sheet.handleCancel(),
          },
          { label: t('common', 'cancel'), tone: 'plain', disabled: sheet.cancelling, onClick: () => sheet.setShowCancelConfirm(false) },
        ]}
      >
        <p className="font-medium text-[#222]">{t('patient', 'cancelConfirm')}</p>
        <p className="mt-1 text-[12.5px] text-[#767c86]">{t('patient', 'cancelSmsHint')}</p>
      </ConfirmDialog>

      {screen === 'block' ? <BlockScreen book={book} onClose={closeScreen} /> : null}
      {screen === 'insurance' ? <InsuranceScreen rx={rx} onBack={rx.closeInsurancePicker} /> : null}
      {screen === 'nationalCode' ? <NationalCodeScreen rx={rx} onBack={rx.closeNationalCodeModal} /> : null}
      {screen === 'otp' ? <OtpScreen legacy={legacy} onBack={() => legacy.setShowSalamatOtp(false)} /> : null}
    </>
  );
};

/** اطلاعات بیمار (bottom sheet، مثل PatientInfoSheet نلسون). */
const PatientFlow = () => {
  const { selectedBook } = useMyPatients();
  if (!selectedBook) return null;
  return <PatientBody key={String(selectedBook.id)} book={selectedBook} />;
};

export default PatientFlow;
