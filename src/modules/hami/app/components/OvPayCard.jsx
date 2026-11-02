import { useEffect, useState } from "react";
import Button from "@/common/components/atom/button";
import { getOnlineVisitPayInfo } from "../api/onlineVisitChat";

/** وضعیت «منتظر پرداخت» در ویزیت آنلاین چت‌اول. تا پرداخت، نوشتن بسته است و پزشک گفت‌وگو را نمی‌بیند. */
export const OV_AWAITING_PAYMENT_STATUS = 7;

/** به‌جای کادر نوشتن، وقتی گفت‌وگو منتظر پرداخت است. */
export default function OvPayCard({ ticketId }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    getOnlineVisitPayInfo(ticketId).then((r) => {
      if (!alive) return;
      if (r.ok) setInfo(r.data);
      else setError(r.message);
    });
    return () => {
      alive = false;
    };
  }, [ticketId]);

  return (
    <div
      className="mx-3 mb-3 mt-2 rounded-2xl border border-solid border-slate-200 bg-white p-3 text-start"
      role="region"
      aria-label="پرداخت ویزیت آنلاین"
      dir="rtl"
    >
      <p className="m-0 mb-2.5 text-[13px] leading-[1.9] text-slate-700">
        پرداخت که انجام شود، گفت‌وگو برای پزشک باز می‌شود. بیمار را هم بعد از پرداخت انتخاب می‌کنید.
      </p>
      {error && <p className="m-0 mb-2 text-[12px] text-red-700">{error}</p>}
      <Button
        type="button"
        block
        className="rounded-xl font-bold"
        disabled={!info?.pay_url}
        onClick={() => window.location.assign(info.pay_url)}
      >
        پرداخت و شروع ویزیت
      </Button>
    </div>
  );
}
