/**
 * External referral (doctor sends the patient outside Hami): status (the settings-page
 * template banner) and patient report. Doctor-side chat notices are real messages now,
 * not fetched here, and there is no dispute flow.
 */
import { apiFetch } from "./client";

async function parse(res, fallback) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.message || fallback);
    err.status = res.status;
    throw err;
  }
  return data?.data ?? {};
}

export async function getExternalReferralStatus({ assigneeId } = {}) {
  const qs = assigneeId != null ? `?assignee_id=${encodeURIComponent(assigneeId)}` : "";
  return parse(await apiFetch(`/external-referral/status${qs}`), "خطا در دریافت وضعیت");
}

export async function reportExternalReferral({ ticketId, messageId, reason }) {
  return parse(
    await apiFetch("/external-referral/report", {
      method: "POST",
      body: JSON.stringify({ ticket_id: ticketId, message_id: messageId, reason }),
    }),
    "خطا در ثبت گزارش"
  );
}
