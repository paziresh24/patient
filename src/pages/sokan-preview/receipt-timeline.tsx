/**
 * Sokan before/after preview — not a user page.
 *
 * The Sokan updates bot runs the previous and the new build side by side and
 * screenshots this page, so a change in how receipt data maps to the
 * online-visit timeline (or in the timeline itself) gets a «قبل/بعد» card
 * under its digest. Every row feeds a sample patient-API payload through the
 * real mapping and the real component — no login, no real bookings.
 *
 * 404 everywhere except inside the shot pod, which sets SOKAN_PREVIEW=1.
 */
import { OnlineVisitStatusTimeline } from '@/modules/receipt/components/onlineVisitStatusTimeline';
import { getOnlineVisitTimelineState } from '@/modules/receipt/utils/onlineVisitTimeline';

const SAMPLES = [
  { title: 'نوبت ثبت شده، پزشک هنوز نپذیرفته', book: { book_status: 'not_visited' } },
  { title: 'پزشک پذیرفته، ویزیت هنوز باز است', book: { book_status: 'visited', paziresh_status: 1 } },
  { title: 'ویزیت تمام شده', book: { book_status: 'visited', paziresh_status: 2 } },
  { title: 'زمان نوبت گذشته', book: { book_status: 'expired' } },
  { title: 'نوبت حذف شده', book: { book_status: 'not_visited', is_deleted: true } },
];

const ReceiptTimelinePreview = () => (
  <main className="flex min-h-screen flex-col gap-3 bg-slate-100 p-4">
    {SAMPLES.map(({ title, book }) => {
      const state = getOnlineVisitTimelineState(book);
      return (
        <section key={title} data-preview={title} className="flex flex-col gap-3 rounded-lg bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">{title}</span>
            <code dir="ltr" className="text-[10px] text-gray-400">
              {Object.entries(book)
                .map(([k, v]) => `${k}=${v}`)
                .join(' ')}
            </code>
          </div>
          {state ? (
            <OnlineVisitStatusTimeline state={state} />
          ) : (
            <span className="text-xs text-gray-400">بدون تایم‌لاین (سربرگ قبلی رسید)</span>
          )}
        </section>
      );
    })}
  </main>
);

export const getServerSideProps = () =>
  process.env.SOKAN_PREVIEW === '1' ? { props: {} } : { notFound: true };

export default ReceiptTimelinePreview;