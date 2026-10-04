import { splunkInstance } from '@/common/services/splunk';

export const sendSelectPaymentMethodEvent = (data: { payment_method: string; center_id?: string; total_price?: string; is_login: boolean }) => {
  try {
    splunkInstance('booking').sendEvent({
      group: 'factor',
      type: 'factor select payment method',
      event: { data },
    });
  } catch {
    // Analytics must not interrupt payment.
  }
};
