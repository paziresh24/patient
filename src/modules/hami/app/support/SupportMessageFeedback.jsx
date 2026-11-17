/**
 * The support site's three-option rating of an agent's answer (MessageList.js of support-front):
 * only the owner of the request rates, only an agent's own (non-system) message from the last 15 days that opens
 * a group, and only the latest such message carries the row. 😁 1 · 😐 0 · 😞 -1 → POST /messages/:id/feedback {score}.
 * A rating that can no longer change shows as a small badge instead.
 */
import { useEffect, useState } from "react";
import classNames from "@/common/utils/classNames";
import { apiFetch } from "../api/client";
import { showErrorToast, showSuccessToast } from "../utils/notifications";

const DAY = 24 * 60 * 60 * 1000;
export const FEEDBACK_MAX_AGE_DAYS = 15;
const GROUP_GAP_MS = 5 * 60 * 1000;

export const SUPPORT_FEEDBACK_OPTIONS = [
  { score: 1, emoji: "😁", label: "راضی", title: "رضایت — راضی", toast: "بازخورد شما با موفقیت ثبت شد. از رضایت شما متشکریم! 😊" },
  { score: 0, emoji: "😐", label: "خنثی", title: "نظر خنثی", toast: "بازخورد شما با موفقیت ثبت شد. از ثبت نظر شما متشکریم. 😐" },
  { score: -1, emoji: "😞", label: "ناراضی", title: "عدم رضایت", toast: "بازخورد شما با موفقیت ثبت شد. ما آن را بررسی خواهیم کرد. 😞" },
];

const BADGE_TONE = { 1: "bg-emerald-50 text-emerald-700", 0: "bg-amber-50 text-amber-700", [-1]: "bg-red-50 text-red-700" };

const senderOf = (m) => m?.user?.remote_id ?? m?.sender_remote_id ?? null;

/** Same sender, under 5 minutes apart, neither a system message: shown as one group (the rating goes on its first). */
function isGroupedWithPrevious(message, previous) {
  if (!previous || message?.system || previous?.system) return false;
  if (senderOf(message) == null || String(senderOf(message)) !== String(senderOf(previous))) return false;
  const a = new Date(message.created_at).getTime();
  const b = new Date(previous.created_at).getTime();
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < GROUP_GAP_MS;
}

/** The message that carries the rating row, or null. `messages` in display order (oldest first). */
export function findSupportFeedbackTarget(ticket, messages, now = Date.now()) {
  if (!ticket || ticket.view_reason !== "owner" || !Array.isArray(messages)) return null;
  let target = null;
  messages.forEach((m, i) => {
    if (!m?.id || m.owner || m.system || m.isOptimistic) return;
    const created = new Date(m.created_at).getTime();
    if (!Number.isFinite(created) || created < now - FEEDBACK_MAX_AGE_DAYS * DAY) return;
    if (isGroupedWithPrevious(m, messages[i - 1])) return;
    if (m.satisfaction != null && m.can_change_feedback !== true) return;
    target = m;
  });
  return target ? target.id : null;
}

/** A rating that can no longer be changed (or is on a message that no longer carries the row). */
export function SupportFeedbackBadge({ score }) {
  const opt = SUPPORT_FEEDBACK_OPTIONS.find((o) => o.score === Number(score));
  if (!opt) return null;
  return (
    <div className="flex justify-end px-[11px] pt-1">
      <span className={classNames("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium", BADGE_TONE[opt.score])}>
        <span aria-hidden>{opt.emoji}</span>
        {opt.label}
      </span>
    </div>
  );
}

export default function SupportMessageFeedback({ message }) {
  const [saved, setSaved] = useState(message?.satisfaction ?? null);
  const [sending, setSending] = useState(null);
  useEffect(() => setSaved(message?.satisfaction ?? null), [message?.id, message?.satisfaction]);

  const hasRating = saved != null;
  const send = async (opt) => {
    if (sending != null || Number(saved) === opt.score) return;
    setSending(opt.score);
    try {
      const res = await apiFetch(`/messages/${message.id}/feedback`, { method: "POST", body: JSON.stringify({ score: opt.score }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showErrorToast(data?.message || "ارسال نظر با خطا مواجه شد.");
        return;
      }
      setSaved(opt.score);
      showSuccessToast(opt.toast);
    } catch {
      showErrorToast("ارسال نظر با خطا مواجه شد.");
    } finally {
      setSending(null);
    }
  };

  return (
    <div className="flex justify-end px-[11px] pt-1.5">
      <div className="flex max-w-[85%] flex-col items-start gap-1.5 rounded-2xl bg-white px-3 py-2 shadow-[0_0.5px_1px_rgba(0,0,0,0.18)]">
        <span className="text-[12.5px] leading-5 text-slate-600">
          {hasRating ? "برای تغییر امتیاز، یکی از گزینه‌های زیر را بزنید" : "این پاسخ چقدر کمک‌کننده بود؟"}
        </span>
        <div className="flex gap-1.5" role="group" aria-label="امتیاز به پاسخ پشتیبان">
          {SUPPORT_FEEDBACK_OPTIONS.map((opt) => {
            const selected = hasRating && Number(saved) === opt.score;
            return (
              <button
                key={opt.score}
                type="button"
                title={opt.title}
                aria-label={opt.title}
                aria-pressed={selected}
                disabled={sending != null}
                onClick={() => send(opt)}
                className={classNames(
                  "flex h-9 min-w-[44px] cursor-pointer items-center justify-center rounded-full border px-2 text-[20px] leading-none transition active:scale-95",
                  selected ? "border-primary bg-primary/10" : "border-slate-200 bg-slate-50",
                  sending === opt.score && "opacity-60"
                )}
              >
                {opt.emoji}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
