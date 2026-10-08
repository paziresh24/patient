/**
 * Sokan before/after preview of the online-visit invoice — not a user page.
 * The real factor page needs a held booking; this renders the doctor's notice and
 * the invoice body (payment methods, discount, invoice, rules) with sample prices
 * for the team's test doctor. 404 unless SOKAN_PREVIEW=1 (see sokanPreview/registry).
 */
import { CENTERS } from '@/common/types/centers';
import DoctorInvoiceNotice from '@/modules/booking/components/factor/doctorInvoiceNotice';
import { Factor } from '@/modules/booking/views/factor/factor';
import { PREVIEW_DOCTOR, sokanPreviewEnabled } from '@/modules/sokanPreview/registry';

const noop = () => undefined;

const FactorPreview = () => (
  <main className="flex min-h-screen flex-col gap-3 bg-slate-100 p-4">
    <section data-preview="doctor-notice">
    <DoctorInvoiceNotice
      slug={PREVIEW_DOCTOR.slug}
      serviceId={PREVIEW_DOCTOR.serviceId}
      userCenterId={PREVIEW_DOCTOR.userCenterId}
      abTest={{ isTrustUi: true, abGroup: 'trust_ui' }}
    />
    </section>
    <section data-preview="invoice">
    <Factor
      bookId=""
      centerId={CENTERS.CONSULT}
      price="500000"
      tax="15000"
      totalPrice="515000"
      loading={false}
      isShowDiscountInput
      rules={['نمونهٔ قانون: در صورت عدم پاسخ پزشک، مبلغ به کیف پول برمی‌گردد.']}
      onSubmitDiscount={noop}
      onPayment={noop}
    />
    </section>
  </main>
);

export const getServerSideProps = () => (sokanPreviewEnabled() ? { props: {} } : { notFound: true });

export default FactorPreview;
