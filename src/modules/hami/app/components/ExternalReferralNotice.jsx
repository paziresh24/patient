import { useCallback, useEffect, useState } from "react";
import { getExternalReferralStatus } from "../api/externalReferral";
import "./ExternalReferralNotice.css";

/**
 * نوار هشدار بالای صفحه‌ی پاسخ اتوماتیک. فقط وقتی سرور پیامی داشته باشد دیده می‌شود.
 * موضوع پیام‌های داخل خودِ چت دیگر اینجا نیست: آن‌ها از این به بعد یک پیام واقعی
 * و خصوصی در همان گفتگو هستند، نه یک نوار جدا.
 */
export default function ExternalReferralNotice({ refreshKey = 0 }) {
  const [status, setStatus] = useState(null);

  const load = useCallback(async () => {
    try {
      setStatus(await getExternalReferralStatus());
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  if (!status || !status.notice) return null;

  return (
    <div className="mb-4 rounded-xl border border-[#e2c15a] bg-[#fff6d6] px-4 py-3.5 text-[#5c3b00]" role="note" aria-live="polite" dir="rtl">
      <div className="mb-1 text-[0.95rem] font-bold">توجه</div>
      <p className="m-0 text-sm leading-[1.9]">{status.notice.text}</p>
    </div>
  );
}
