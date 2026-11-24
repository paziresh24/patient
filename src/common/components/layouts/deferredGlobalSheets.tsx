import { PENDING_PAYMENT_STORAGE_KEY } from '@/modules/booking/utils/pendingPayment';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

const PendingPaymentSheet = dynamic(() => import('@/modules/booking/components/pendingPaymentSheet/pendingPaymentSheet'), { ssr: false });
const VisitPricePreviewBar = dynamic<{}>(
  () => import('@/modules/visitPricePreview/visitPricePreview').then(m => m.VisitPricePreviewBar),
  { ssr: false },
);

const hasPendingPaymentTrip = () => {
  try {
    return !!window.sessionStorage.getItem(PENDING_PAYMENT_STORAGE_KEY);
  } catch {
    return false;
  }
};

// Everything VisitPricePreviewBar's own check reads (readMode in visitPricePreview.tsx): the query
// param (any value — `0`/`exit` must still clear the stored choice), localStorage, the cookie.
const mayShowVisitPricePreview = () => {
  if (process.env.NEXT_PUBLIC_VISIT_PRICE_PREVIEW === '1') return true;
  if (new URLSearchParams(window.location.search).has('visit_price_preview')) return true;
  try {
    if (window.localStorage.getItem('visit_price_preview')) return true;
  } catch {
    /* ignore */
  }
  return /(?:^|;\s*)visit_price_preview=/.test(document.cookie);
};

/**
 * The pending-payment sheet and the visit-price preview bar render nothing on the server and, for almost
 * every visit, nothing on the client either: the sheet only opens for a tab coming back from the bank
 * gateway, the bar only for someone who opted into the preview. Each one, loaded after hydration as a
 * plain next/dynamic, cost the page two extra React commits on every load. Here the same cheap checks
 * they make on mount run first, and the component is loaded only when it could show — then it runs its
 * own complete check exactly as before. docs/performance.md §۳.۲۳
 */
export default function DeferredGlobalSheets() {
  const [pendingPayment, setPendingPayment] = useState(false);
  const [visitPricePreview, setVisitPricePreview] = useState(false);

  useEffect(() => {
    if (hasPendingPaymentTrip()) setPendingPayment(true);
    if (mayShowVisitPricePreview()) setVisitPricePreview(true);
    // The sheet also re-checks when the page comes back from the back/forward cache.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && hasPendingPaymentTrip()) setPendingPayment(true);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  return (
    <>
      {pendingPayment && <PendingPaymentSheet />}
      {visitPricePreview && <VisitPricePreviewBar />}
    </>
  );
}
