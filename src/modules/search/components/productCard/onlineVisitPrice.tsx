import { TomanPrice } from '@/common/components/atom/toman/toman';
import { withOnlineVisitVat, withOnlineVisitVatText } from '@/common/utils/onlineVisitPriceWithVat';
import { isPsychologistSearchExpertises } from '@/modules/profile/utils/psychologistWording';
import React from 'react';

/**
 * The «ویزیت آنلاین: …» price line of a search result card.
 *
 * The search API sends no `price` for most doctors; the line is built from the doctor's online-visit
 * service fee (`consult_services[0].free_price`, rial) on search and home pages. The regular result cards
 * and the promoted «پیشنهاد ویزیت آنلاین پذیرش24» card share this function: the promoted card used to read
 * `price` alone, so it showed no price while the cards below it did (2026-10-16, «درد قفسه سینه» Tehran).
 */
export function onlineVisitPriceLabel(
  item: { price?: unknown; consult_services?: Array<{ free_price?: unknown }>; expertises?: unknown } | undefined,
  includeVat: boolean,
  /**
   * The browser has mounted (`useClientMounted`). Until then the fallback below behaves exactly as on the server (no
   * price line), so the first browser render matches the server HTML: reading `window` during hydration drew a price
   * the server never drew — React errors #418/#423 on every /s/* page with such a card, and the whole page was
   * re-rendered on the client (2026-11-23). Default `true`: callers outside a server-rendered list keep today's behaviour.
   */
  clientReady = true,
): React.ReactNode {
  // a psychologist holds «جلسه», not «ویزیت» (same wording as the card's button)
  const label = isPsychologistSearchExpertises(item?.expertises) ? 'جلسه آنلاین' : 'ویزیت آنلاین';
  const explicitPrice = item?.price;
  if (explicitPrice) {
    return label + ': ' + withOnlineVisitVatText(String(explicitPrice), includeVat);
  }
  // Read only on the fallback path: on the server `window` is undefined, the TypeError reaches the
  // caller's catch (no price line), while an explicit `price` above still renders on the server.
  if (!clientReady) throw new TypeError('online-visit price fallback waits for the client (same as the server)');
  const href = globalThis.window.location.href;
  const showOnlineVisitPrice =
    /.*paziresh24\.com\/s.*/.test(href) ||
    /^https:\/\/www\.paziresh24\.com\/(?:\?.*)?$/.test(href) ||
    /.*apphome.*/.test(href) ||
    /.*plasmic\.app.*/.test(href) ||
    // the visit-price preview host is not paziresh24.com; show the line there too so «امروز» matches production
    process.env.NEXT_PUBLIC_VISIT_PRICE_PREVIEW === '1';
  const freePriceRaw = item?.consult_services?.[0]?.free_price;
  if (showOnlineVisitPrice && freePriceRaw) {
    const freePriceRial = parseInt(String(freePriceRaw), 10);
    return (
      <>
        {label}: <TomanPrice>{Math.floor(withOnlineVisitVat(freePriceRial, includeVat) / 10).toLocaleString('fa-IR')}</TomanPrice>
      </>
    );
  }
  return '';
}
