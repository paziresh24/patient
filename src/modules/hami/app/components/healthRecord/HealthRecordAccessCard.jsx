/**
 * کارت اجازه‌ی دیدن پرونده، داخل پیام سیستمی گفتگو (برای بیمار).
 * شناسه‌ی اجازه یا در خود پیام است، یا از فهرست اجازه‌های پرونده با همین گفتگو پیدا می‌شود.
 */

import { useState } from "react";
import { decideHealthRecordGrant, grantIdFromMessage, visitChoices } from "../../api/healthRecord";
import { refreshHealthRecord, useHealthRecord } from "./useHealthRecord";
import { showErrorToast } from "../../utils/notifications";
import HealthRecordScopeSheet from "./HealthRecordScopeSheet";
import "./healthRecord.css";
import { toUserMessage } from "../../utils/userMessage";

function doctorNameFromText(text) {
  const m = String(text || "").match(/دکتر\s+([^\s].*?)\s+می‌خواهد/);
  return m ? m[1] : null;
}

export default function HealthRecordAccessCard({ message, ticketId, initialSheet = false }) {
  const { record } = useHealthRecord({ loadRecord: true });
  const [busy, setBusy] = useState(false);
  const [localStatus, setLocalStatus] = useState(null);
  const [sheet, setSheet] = useState(initialSheet);

  const tid = Number(ticketId ?? message?.ticket_id);
  const explicitId = grantIdFromMessage(message);
  const grant =
    record?.grants.find((g) => g.id === explicitId) ||
    (explicitId == null ? record?.grants.find((g) => Number(g.ticketId) === tid) : null) ||
    null;
  const grantId = explicitId ?? grant?.id ?? null;
  const status = localStatus || grant?.status || "requested";
  const name = grant?.granteeName || doctorNameFromText(message?.body ?? message?.content);

  const decide = async (decision, scope) => {
    if (grantId == null || busy) return;
    setBusy(true);
    try {
      await decideHealthRecordGrant(grantId, decision, scope);
      setSheet(false);
      setLocalStatus(decision === "grant" ? "granted" : "denied");
      refreshHealthRecord();
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hr-access-card" dir="rtl">
      <div className="hr-access-card__title">
        {name ? `دکتر ${name}` : "پزشک شما"} می‌خواهد پرونده‌ی شما را ببیند
      </div>
      <div className="hr-access-card__sub">آزمایش‌ها، نسخه‌ها، تصویربرداری و گفتگوهای قبلی</div>
      {status === "requested" ? (
        <div className="hr-access-card__actions">
          <button type="button" className="hr-btn hr-btn--primary" disabled={busy || grantId == null} onClick={() => decide("grant")}>
            اجازه می‌دهم
          </button>
          <button type="button" className="hr-btn" disabled={busy || grantId == null} onClick={() => decide("deny")}>
            نه
          </button>
        </div>
      ) : null}
      {status === "requested" ? (
        <button type="button" className="hr-access-card__more" disabled={grantId == null} onClick={() => setSheet(true)}>
          تنظیم دقیق‌تر
        </button>
      ) : (
        <span className={`hr-pill${status === "granted" ? " hr-pill--ok" : ""}`}>
          {status === "granted" ? "اجازه دادید" : status === "revoked" ? "اجازه را پس گرفتید" : "اجازه ندادید"}
        </span>
      )}
      <HealthRecordScopeSheet
        open={sheet}
        doctorName={name}
        visits={visitChoices(record?.summaries)}
        busy={busy}
        onConfirm={(scope) => decide("grant", scope)}
        onClose={() => setSheet(false)}
      />
    </div>
  );
}
