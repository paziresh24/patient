/**
 * Sokan before/after preview of the payment-failed sheet's follow-ups — not a user
 * page. The sheet itself opens only after a real unpaid gateway trip; this renders
 * what each cancel reason shows (alternatives, retry, notes) for the team's test
 * doctor. 404 unless SOKAN_PREVIEW=1 (see sokanPreview/registry).
 */
import { CANCEL_REASONS, CancelReason, PendingPaymentFollowUp } from '@/modules/booking/components/pendingPaymentSheet/pendingPaymentFollowUp';
import { PREVIEW_DOCTOR, sokanPreviewEnabled } from '@/modules/sokanPreview/registry';

const noop = () => undefined;

const PaymentSheetPreview = () => (
  <main className="flex min-h-screen flex-col gap-3 bg-slate-100 p-4">
    {(Object.keys(CANCEL_REASONS) as CancelReason[]).map(reason => (
      <section key={reason} data-preview={reason} className="flex flex-col gap-3 rounded-2xl bg-white p-4">
        <span className="text-sm font-medium">{CANCEL_REASONS[reason]}</span>
        <PendingPaymentFollowUp
          reason={reason}
          slug={PREVIEW_DOCTOR.slug}
          serviceId={PREVIEW_DOCTOR.serviceId}
          doctorName={PREVIEW_DOCTOR.name}
          bookTime="امروز حدود ساعت 18:30"
          priceToman={50000}
          onPaymentMethodChange={noop}
          note=""
          onNoteChange={noop}
          onLeaveTo={noop}
          busy={false}
          onContinue={noop}
          onCancel={noop}
          onOffer={noop}
        />
      </section>
    ))}
  </main>
);

export const getServerSideProps = () => (sokanPreviewEnabled() ? { props: {} } : { notFound: true });

export default PaymentSheetPreview;
