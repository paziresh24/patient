import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading';
import Text from '@/common/components/atom/text';
import ErrorIcon from '@/common/components/icons/error';
import SuccessIcon from '@/common/components/icons/success';
import { UserInfo } from '@/modules/login/store/userInfo';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useRouter } from 'next/router';
import { toast } from 'react-hot-toast';
import { formatUntil, tehranClock, tehranDayAndClock } from '../../functions/openingQueue';
import type { OpeningQueue } from '../../hooks/useOpeningQueue';
import SelectUserWrapper from '../../views/selectUser/wrapper';

interface OpeningQueuePanelProps {
  queue: OpeningQueue;
  slug: string;
  centerName?: string;
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-center justify-between py-2 border-b border-green-100 last:border-none">
    <Text fontSize="sm" className="text-slate-600">
      {label}
    </Text>
    <Text fontSize="sm" fontWeight="semiBold">
      {value}
    </Text>
  </div>
);

/**
 * /booking, time step of an in-person center while its opening queue is on (flag `booking-opening-queue`).
 * The patient sees when entry opens and closes and when the result comes, never a place or a count.
 */
export const OpeningQueuePanel = ({ queue, slug, centerName }: OpeningQueuePanelProps) => {
  const router = useRouter();
  const { phase, window, ticket, now } = queue;

  if (phase === 'loading' || !window) {
    return (
      <div className="flex justify-center py-10">
        <Loading className="w-8 h-5 fill-slate-400" />
      </div>
    );
  }

  const opensAt = Date.parse(window.opens_at);
  const opens = tehranClock(window.opens_at);
  const closes = tehranClock(window.closes_at);
  const result = tehranClock(ticket?.result_at ?? window.result_at);
  const backToDoctor = () => router.push(`/dr/${slug}/`);

  if (phase === 'before' || phase === 'open') {
    const where = centerName ? ` ${centerName}` : '';
    const handleSubmit = async (user: UserInfo) => {
      try {
        await queue.enter(String(user.id));
      } catch (error: any) {
        toast.error(error?.response?.data?.message ?? 'ثبت در صف انجام نشد؛ لطفاً دوباره بزنید.');
      }
    };
    return (
      <div className="flex flex-col space-y-4" data-testid={`opening-queue-${phase}`}>
        <div className="flex flex-col p-4 space-y-2 rounded-lg bg-slate-100" aria-live="polite">
          <Text fontSize="sm" fontWeight="semiBold">
            {phase === 'before' ? `نوبت‌دهی${where} ساعت ${opens} باز می‌شود` : `ثبت در صف باز است؛ تا ساعت ${closes}`}
          </Text>
          {phase === 'before' && (
            <Text fontSize="2xl" fontWeight="bold" className="block tabular-nums" dir="ltr" align="center">
              {formatUntil(opensAt - now)}
            </Text>
          )}
          <Text fontSize="xs" className="leading-5 text-slate-600">
            {`از ساعت ${opens} تا ${closes} در صف ثبت کنید. نوبت‌ها به ترتیب ثبت داده می‌شود و ساعت ${result} نتیجه همین‌جا نمایش داده می‌شود.`}
          </Text>
          <Text fontSize="xs" className="leading-5 text-slate-600">
            هر مراجعه‌کننده یک بار ثبت می‌شود؛ تازه کردن صفحه یا دوباره زدن دکمه جای شما را جلو نمی‌برد.
          </Text>
        </div>
        <Text fontWeight="bold">{phase === 'before' ? 'مراجعه‌کننده را از همین حالا انتخاب کنید' : 'مراجعه‌کننده را انتخاب کنید'}</Text>
        <SelectUserWrapper
          shouldShowMessengers={false}
          loading={queue.entering}
          submitDisabled={phase === 'before'}
          submitButtonText={phase === 'before' ? `ثبت در صف از ساعت ${opens}` : 'ثبت در صف'}
          onSubmit={handleSubmit}
        />
      </div>
    );
  }

  if (phase === 'waiting' && ticket) {
    const left = Date.parse(ticket.result_at) - now;
    return (
      <div
        className="flex flex-col items-center p-6 space-y-3 text-center rounded-lg bg-slate-100"
        data-testid="opening-queue-waiting"
        aria-live="polite"
      >
        <SuccessIcon className="w-12 h-12 text-primary" />
        <Text fontSize="lg" fontWeight="bold">
          در صف ثبت شدید
        </Text>
        <Text fontSize="sm">{`به نام ${ticket.patient.name}`}</Text>
        {left > 0 ? (
          <Text fontSize="sm" className="leading-6 text-slate-700">
            {`ساعت ${result} نتیجه همین‌جا نمایش داده می‌شود (${formatUntil(left)} دیگر). لازم نیست صفحه را تازه کنید.`}
          </Text>
        ) : (
          <>
            <Loading className="w-8 h-5 fill-slate-400" />
            <Text fontSize="sm" className="text-slate-700">
              در حال آماده شدن نتیجه…
            </Text>
          </>
        )}
        <Text fontSize="xs" className="leading-5 text-slate-500">
          اگر صفحه را بستید، نتیجه در «نوبت‌های من» هم نمایش داده می‌شود.
        </Text>
      </div>
    );
  }

  if (phase === 'booked' && ticket?.book) {
    const { book } = ticket;
    return (
      <div className="flex flex-col p-5 space-y-4 border border-green-100 rounded-lg bg-green-50" data-testid="opening-queue-booked">
        <div className="flex items-center gap-2 text-green-600">
          <SuccessIcon className="w-9 h-9" />
          <Text fontSize="lg" fontWeight="bold">
            نوبت شما ثبت شد
          </Text>
        </div>
        <div className="flex flex-col px-3 bg-white rounded-lg">
          <Row label="مراجعه‌کننده" value={ticket.patient.name} />
          <Row label="زمان نوبت" value={tehranDayAndClock(book.from * 1000)} />
          <Row label="کد پیگیری" value={digitsEnToFa(book.ref_id)} />
        </div>
        <Button block onClick={() => router.push(`/receipt/${book.center_id}/${book.book_id}`)}>
          مشاهدهٔ رسید نوبت
        </Button>
      </div>
    );
  }

  // not_booked, or entry closed before this account entered: final for this opening
  return (
    <div className="flex flex-col p-5 space-y-3 border border-red-100 rounded-lg bg-red-50" data-testid={`opening-queue-${phase}`}>
      <div className="flex items-center gap-2 text-red-500">
        <ErrorIcon className="w-7 h-7" />
        <Text fontSize="lg" fontWeight="bold">
          {phase === 'closed' ? 'ثبت در صف تمام شد' : 'نوبتی به شما نرسید'}
        </Text>
      </div>
      <Text fontSize="sm" className="leading-6">
        {phase === 'closed'
          ? `ثبت در صف این نوبت‌دهی ساعت ${closes} بسته شد و برای شما ثبت نشد.`
          : 'نوبت‌های این نوبت‌دهی تمام شد و درخواست شما بسته شد. ماندن در این صفحه یا تازه کردن آن نوبتی نمی‌دهد.'}
      </Text>
      {ticket?.next_opening && (
        <Text fontSize="sm" fontWeight="semiBold">
          {`نوبت‌دهی بعدی: ${tehranDayAndClock(ticket.next_opening)}`}
        </Text>
      )}
      <Button variant="secondary" block onClick={backToDoctor}>
        بازگشت به صفحهٔ پزشک
      </Button>
    </div>
  );
};

export default OpeningQueuePanel;
