import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading/loading';
import Text from '@/common/components/atom/text';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getVisitFeeV2Checkout, loadVisitFeeV2State, removeVisitFeeV2State, saveVisitFeeV2State, VisitFeeV2State } from './visitFeeV2';

/**
 * فقط نشانیِ برگشت از درگاهِ کتیبه (return_url). خودش صفحه‌ای برای دیدن نیست: وضعیتِ جلسه را از کتیبه می‌پرسد و
 * بیمار را به همان صفحه‌های پیش‌نمایش می‌برد — پرداخت‌شده ⇒ رسید، پرداخت‌نشده ⇒ همان فاکتور برای پرداختِ دوباره.
 */

type View = { kind: 'checking' } | { kind: 'expired' } | { kind: 'refunded' };

const POLL_MS = 4000;
// کوتاه: بیمارِ منصرف‌شده در درگاه زود به فاکتور برگردد؛ پرداختِ دیررس را رسید/فاکتور باز هم از کتیبه می‌پرسد
const VERIFY_FOR_MS = 20 * 1000;

export const VisitFeeV2Page = ({ centerId, bookId }: { centerId: string; bookId: string }) => {
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: 'checking' });
  const [doctorSlug, setDoctorSlug] = useState<string | undefined>();
  const timer = useRef<any>();
  const alive = useRef(true);
  const until = useRef(0);

  const receiptHref = `/receipt/${encodeURIComponent(centerId)}/${encodeURIComponent(bookId)}/`;
  const factorHref = `/factor/${encodeURIComponent(centerId)}/${encodeURIComponent(bookId)}`;

  const check = useCallback(
    async (s: VisitFeeV2State) => {
      if (!alive.current || !s.checkout?.id) return;
      let status: string | undefined;
      try {
        status = (await getVisitFeeV2Checkout(s.checkout.id)).status;
      } catch {
        status = undefined; // خطای گذرا: تا پایانِ مهلت دوباره می‌پرسیم
      }
      if (!alive.current) return;
      if (status === 'paid_confirmed') {
        removeVisitFeeV2State(s.book_id);
        return void router.replace(receiptHref);
      }
      if (status === 'expired' || status === 'refunded') {
        removeVisitFeeV2State(s.book_id);
        return setView({ kind: status });
      }
      if (Date.now() < until.current) {
        timer.current = setTimeout(() => check(s), POLL_MS);
        return;
      }
      // پرداخت کامل نشد (انصراف در درگاه): همان فاکتور، با همان جلسه، برای پرداختِ دوباره
      saveVisitFeeV2State({ ...s, paying_at: undefined });
      router.replace(factorHref);
    },
    [router, receiptHref, factorHref],
  );

  useEffect(() => {
    alive.current = true;
    if (!bookId) return;
    const s = loadVisitFeeV2State(bookId);
    if (!s?.checkout?.id) {
      // اطلاعاتِ پرداخت روی این دستگاه نیست: وضعیتِ نوبت در رسید
      router.replace(receiptHref);
      return;
    }
    setDoctorSlug(s.doctor?.slug);
    until.current = Date.now() + VERIFY_FOR_MS;
    check(s);
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
    };
  }, [bookId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col items-center w-full max-w-screen-sm p-6 mx-auto space-y-4 text-center" data-testid="visit-fee-v2">
      {view.kind === 'checking' && (
        <>
          <Loading />
          <Text fontSize="sm">در حال بررسیِ پرداخت…</Text>
        </>
      )}
      {view.kind === 'expired' && (
        <>
          <Text fontSize="sm">مهلتِ پرداخت تمام شد و نوبت ثبت نشد. اگر مبلغی از حسابتان کم شده، به‌طور خودکار برمی‌گردد.</Text>
          {doctorSlug && (
            <Button
              block
              onClick={() => router.push(`/booking/${encodeURIComponent(doctorSlug)}/?centerId=${encodeURIComponent(centerId)}`)}
            >
              گرفتنِ نوبتِ دوباره
            </Button>
          )}
        </>
      )}
      {view.kind === 'refunded' && <Text fontSize="sm">مبلغِ این نوبت به حسابتان برگشت داده شد.</Text>}
    </div>
  );
};

export default VisitFeeV2Page;
