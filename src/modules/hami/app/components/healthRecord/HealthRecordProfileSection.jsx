/**
 * «پرونده‌ی سلامت» در پروفایل خود بیمار: حالا فقط راهی به صفحه‌ی مستقل پرونده (/health-record).
 * بدون قابلیت روشن، هیچ چیزی نمی‌سازد.
 */

import { Link } from "react-router-dom";
import { useHealthRecord } from "./useHealthRecord";
import { HR } from "./hrUi";

export default function HealthRecordProfileSection() {
  const { enabled } = useHealthRecord();
  if (!enabled) return null;
  return (
    <section className={HR.profile} id="health-record" dir="rtl">
      <Link to="/chat-health-record" className={HR.profileLink}>
        <span className={HR.profileText}>
          <span className={HR.profileTitle}>پرونده‌ی سلامت</span>
          <span className={HR.muted}>ویزیت‌ها، تصویرها، داروها و شاخص‌های شما و خانواده</span>
        </span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <path d="m15 18-6-6 6-6" />
        </svg>
      </Link>
    </section>
  );
}
