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
    <div className="ext-ref-notice" role="note" aria-live="polite" dir="rtl">
      <div className="ext-ref-notice__title">توجه</div>
      <p className="ext-ref-notice__text">{status.notice.text}</p>
    </div>
  );
}
