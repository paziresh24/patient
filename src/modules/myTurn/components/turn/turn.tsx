import Card from '@/components/atom/card';
import omit from 'lodash/omit';
import useTranslation from 'next-translate/useTranslation';
import { useMemo } from 'react';
import { useRefundReceipt } from '../../hooks/useRefundReceipt';
import { VisitPaidNote } from '@/modules/visitPricePreview/visitPricePreview';
import { BookStatus } from '../../types/bookStatus';
import { CenterType } from '../../types/centerType';
import { PaymentStatus } from '../../types/paymentStatus';
import { RefundReceiptStrip } from '../refundReceiptCard/refundReceiptCard';
import TurnBody from './body';
import TurnFooter from './footer';
import TurnHeader from './header';
import { turnDetailsData } from './turnDetails';
import type { TurnProps } from './turnType';

/** Payment statuses of a booking that was paid (only these can have a refund to show). */
const PAID_STATUSES: (PaymentStatus | undefined)[] = [
  PaymentStatus.paid,
  PaymentStatus.refunded,
  PaymentStatus.refundQueue,
  PaymentStatus.refundRequest,
  PaymentStatus.notRefunded,
  PaymentStatus.rejectedRefund,
];

export const Turn: React.FC<TurnProps> = props => {
  const {
    status,
    isDelete,
    doctorInfo,
    paymentStatus,
    turnDetails,
    location,
    feedbackUrl,
    prescription,
    centerType,
    patientInfo,
    centerInfo,
    id,
    serverId,
    isFromDashboard,
    hasReviewed,
    hasReviewedDoctor,
    currentTime,
  } = props;
  const { t } = useTranslation();

  const detailsData = useMemo(
    () =>
      turnDetailsData({
        data: omit(turnDetails, ['respiteDeleteTurn', 'bookTimestamp', 'possibilityBeingVisited']),
        centerType,
        status,
        isDelete,
        paymentStatus,
        activePaymentStatus: centerInfo.activePaymentStatus,
        translate: t,
      }),
    [turnDetails, status, centerType],
  );
  // Canceled paid booking (pazireshe24 server): where the money went, from Katibe — same as the cancel SMS.
  const refundReceipt = useRefundReceipt({
    bookId: id,
    // the booking id first (what the booking service stores as the settlement's book_id); the reference code only as a
    // fallback for bookings stored under it
    bookIds: [id, turnDetails.trackingCode],
    enabled: (isDelete || status === BookStatus.deleted) && serverId == 1 && PAID_STATUSES.includes(paymentStatus),
    page: 'appointments',
  });

  return (
    <Card
      className="space-y-2 md:shadow-none !rounded-none md:!rounded-lg md:border border-solid border-slate-200 relative"
      data-testid="turn-card"
    >
      <TurnHeader
        id={id}
        doctorInfo={doctorInfo}
        centerType={centerType}
        centerId={centerInfo.centerId}
        trackingCode={turnDetails.trackingCode}
        nationalCode={patientInfo.nationalCode}
        status={status}
        isDelete={isDelete}
        paymentStatus={paymentStatus}
        isFromDashboard={isFromDashboard}
      />

      <TurnBody
        id={id}
        doctorInfo={doctorInfo}
        centerId={centerInfo.centerId}
        paymentStatus={paymentStatus}
        centerType={centerType}
        detailsData={detailsData}
        location={location}
        feedbackUrl={feedbackUrl}
        status={status}
        isFromDashboard={isFromDashboard}
        isDelete={isDelete}
        hasReviewed={hasReviewed}
        hasReviewedDoctor={hasReviewedDoctor}
        bookTimestamp={turnDetails.bookTimestamp}
        currentTime={currentTime}
      />

      <RefundReceiptStrip receipt={refundReceipt} />
      {/* visit-price preview, or a booking that went the prepaid way (rolled-out office): whether anything is paid in the office */}
      {centerType !== CenterType.consult && !isDelete && status === BookStatus.notVisited && <VisitPaidNote slug={doctorInfo.slug} bookId={id} />}

      <TurnFooter
        id={id}
        centerType={centerType}
        centerId={centerInfo.centerId}
        trackingCode={turnDetails.trackingCode}
        nationalCode={patientInfo.nationalCode}
        doctorName={`${doctorInfo.firstName} ${doctorInfo.lastName}`}
        expertise={doctorInfo.expertise ?? 'سایر'}
        phoneNumber={patientInfo.cell}
        patientName={turnDetails.patientName}
        pdfLink={prescription?.pdf}
        description={turnDetails.description}
        slug={doctorInfo.slug}
        status={status}
        isDelete={isDelete}
        paymentStatus={paymentStatus}
        hasPaging={centerInfo.hasPaging}
        bookTime={turnDetails.bookTime}
        onlineVisitChannels={doctorInfo.onlineVisitChannels}
        selectedOnlineVisitChannel={doctorInfo.selectedOnlineVisitChannel}
        serviceId={centerInfo.serviceId}
        userCenterId={centerInfo.userCenterId}
        activePaymentStatus={centerInfo.activePaymentStatus}
        respiteDeleteTurn={turnDetails.respiteDeleteTurn}
        notRefundable={turnDetails.notRefundable}
        bookParams={turnDetails.bookParams}
        bookStartTimestamp={turnDetails.bookTimestamp}
        serverNow={currentTime}
        possibilityBeingVisited={turnDetails.possibilityBeingVisited}
        serverId={serverId}
      />
    </Card>
  );
};

export default Turn;
