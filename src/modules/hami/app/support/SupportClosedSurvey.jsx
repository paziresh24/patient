/**
 * The satisfaction card of a closed support request (what support.paziresh24.com shows under the last message):
 * the owner rates the agent who closed it from 1 to 5, with an optional comment; a saved answer is shown
 * back, with a way to edit it. The score goes with the agent's last message: POST /messages/:id/feedback.
 */
import { useEffect, useMemo, useState } from "react";
import classNames from "@/common/utils/classNames";
import { apiFetch } from "../api/client";

// from the right: excellent → very bad (the reference design of the support site)
export const SURVEY_OPTIONS = [
  { score: 5, label: "عالی", title: "خوشحالیم که کمکتان کردیم.", hint: "اگر نکته‌ای هست که این تجربه را بهتر هم می‌کرد، بنویسید:", placeholder: "مثلاً: پاسخ سریع بود و مسئله‌ام حل شد …" },
  { score: 4, label: "خوب", title: "ممنون از نظر خوبتان.", hint: "چه چیزی می‌توانست این تجربه را عالی کند؟", placeholder: "نظر شما …" },
  { score: 3, label: "متوسط", title: "نظرتان برای ما ارزشمند است.", hint: "لطفاً بگویید چه چیزی در پیگیری مسئله شما می‌توانست بهتر باشد:", placeholder: "مثلاً: پاسخ دیر رسید، توضیحات کامل نبود …" },
  { score: 2, label: "بد", title: "متأسفیم که انتظارتان برآورده نشد.", hint: "لطفاً بگویید چه چیزی را باید بهتر انجام می‌دادیم:", placeholder: "مثلاً: مسئله‌ام کامل حل نشد، پاسخ مبهم بود …" },
  { score: 1, label: "خیلی بد", title: "متأسفیم که این تجربه مطابق انتظار شما پیش نرفت.", hint: "برای پیگیری دقیق‌تر، لطفاً بنویسید چه موضوعی باعث این نارضایتی شده است؟", placeholder: "مثلاً: بی‌پاسخ ماندم، برخورد مناسب نبود …" },
];

// the colour of each score: from warm red to green, so a face is readable before its label
const TONE = {
  1: "text-red-500",
  2: "text-orange-500",
  3: "text-amber-500",
  4: "text-lime-600",
  5: "text-emerald-500",
};

function Face({ score, className }) {
  const eyes = (
    <>
      <circle cx="17" cy="19" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="31" cy="19" r="1.6" fill="currentColor" stroke="none" />
    </>
  );
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="24" cy="24" r="20" />
      {score === 1 && (
        <>
          <path d="M12 14l8 3M36 14l-8 3" />
          <circle cx="17" cy="21" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="31" cy="21" r="1.6" fill="currentColor" stroke="none" />
          <path d="M16 34c2-3 5-4 8-4s6 1 8 4" />
        </>
      )}
      {score === 2 && (
        <>
          {eyes}
          <path d="M16 33c2-3 5-4 8-4s6 1 8 4" />
        </>
      )}
      {score === 3 && (
        <>
          {eyes}
          <path d="M17 31h14" />
        </>
      )}
      {score === 4 && (
        <>
          {eyes}
          <path d="M16 29c2 3 5 4 8 4s6-1 8-4" />
        </>
      )}
      {score === 5 && (
        <>
          {eyes}
          <path d="M15 28h18c0 5-4 8-9 8s-9-3-9-8z" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

/** Is there a survey to show? The owner of a request closed by an agent, nobody else. */
export function shouldShowClosedSurvey(ticket) {
  return !!ticket && ticket.assignee?.remote_id != null && ticket.view_reason === "owner" && ticket.ticket_status === 5;
}

/** The agent's last message: the one the score is attached to. */
export function findLatestAssigneeMessage(ticket) {
  const list = Array.isArray(ticket?.contents) ? ticket.contents : Array.isArray(ticket?.messages) ? ticket.messages : [];
  const agentId = ticket?.assignee?.remote_id;
  if (!agentId || !list.length) return null;
  const mine = list.filter((m) => m && !m.system && String(m?.user?.remote_id) === String(agentId));
  return mine.length ? mine[mine.length - 1] : null;
}

export default function SupportClosedSurvey({ ticket, onSaved }) {
  const agentName = ticket?.assignee?.full_name || ticket?.assignee?.name || "پشتیبان";
  const latest = useMemo(() => findLatestAssigneeMessage(ticket), [ticket]);
  const [local, setLocal] = useState(null); // what this session saved, until the server's copy arrives
  const survey = local && local.ticketId === ticket?.id ? local : ticket?.survey || null;

  const [editing, setEditing] = useState(false);
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  // another request: start clean
  useEffect(() => {
    setEditing(false);
    setScore(0);
    setComment("");
    setError("");
  }, [ticket?.id]);

  const current = SURVEY_OPTIONS.find((o) => o.score === score);

  const startEdit = () => {
    setScore(Number(survey?.score) || 0);
    setComment(survey?.comment || "");
    setError("");
    setEditing(true);
  };

  const submit = async () => {
    if (!score || sending) return;
    if (!latest?.id) {
      setError("پیامی برای ثبت نظر پیدا نشد.");
      return;
    }
    setSending(true);
    setError("");
    try {
      // the backend maps the 1–5 scale onto its older -1/0/+1 itself
      const res = await apiFetch(`/messages/${latest.id}/feedback`, {
        method: "POST",
        body: JSON.stringify({ survey_score: score, comment: comment.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.message || "ثبت نظر با خطا مواجه شد.");
      }
      setLocal({ ticketId: ticket.id, score, comment: comment.trim() || null });
      setEditing(false);
      onSaved?.();
    } catch (err) {
      setError(err?.message || "ثبت نظر با خطا مواجه شد. دوباره تلاش کنید.");
    } finally {
      setSending(false);
    }
  };

  const card = "mx-3 mb-1 rounded-2xl bg-white p-4 shadow-[0_1px_6px_rgba(0,0,0,0.12)]";

  if (survey && !editing) {
    const opt = SURVEY_OPTIONS.find((o) => o.score === Number(survey.score));
    return (
      <section className={card} aria-label="نظر شما درباره پشتیبانی">
        <div className="flex items-center gap-3">
          <Face score={Number(survey.score)} className={classNames("size-9 shrink-0", TONE[Number(survey.score)])} />
          <span className="min-w-0 flex-1 text-[13.5px] leading-6 text-slate-700">
            ممنون از نظر شما درباره <strong className="font-semibold text-slate-900">{agentName}</strong>:{" "}
            <strong className="font-semibold text-slate-900">{opt?.label || survey.score}</strong>
          </span>
          <button type="button" onClick={startEdit} className="shrink-0 cursor-pointer border-0 bg-transparent p-1 text-[13px] font-medium text-primary">
            ویرایش
          </button>
        </div>
        {survey.comment && <p className="m-0 mt-2 text-[13px] leading-6 text-slate-600">{survey.comment}</p>}
      </section>
    );
  }

  return (
    <section className={card} aria-label="نظرسنجی از پشتیبانی">
      <h3 className="m-0 mb-3 text-[14.5px] font-medium leading-7 text-slate-900">
        تجربه شما از پشتیبانی <strong className="font-semibold">{agentName}</strong> چطور بود؟
      </h3>
      <div className="flex justify-between gap-1" role="group" aria-label="امتیاز">
        {SURVEY_OPTIONS.map(({ score: n, label }) => (
          <button
            key={n}
            type="button"
            aria-pressed={score === n}
            disabled={sending}
            onClick={() => setScore(n)}
            className={classNames(
              "flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-1 rounded-xl border px-0.5 py-2 text-[11.5px] transition",
              score === n ? "border-current bg-slate-50 font-medium" : "border-transparent bg-transparent text-slate-500 active:bg-slate-50",
              score === n ? TONE[n] : ""
            )}
          >
            <Face score={n} className={classNames("size-8", score === n ? "" : "opacity-70", TONE[n])} />
            <span className={score === n ? "text-slate-900" : ""}>{label}</span>
          </button>
        ))}
      </div>
      {current && (
        <div className="mt-3">
          <p className="m-0 mb-2 text-[13px] leading-6 text-slate-600">
            <strong className="font-semibold text-slate-900">{current.title}</strong> {current.hint}
          </p>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={current.placeholder}
            maxLength={1000}
            rows={3}
            aria-label="نظر شما (اختیاری)"
            className="w-full resize-none rounded-xl border border-slate-200 bg-white p-3 text-[14px] leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:border-primary"
          />
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              disabled={sending}
              onClick={submit}
              className="h-10 flex-1 cursor-pointer rounded-xl border-0 bg-primary text-[14px] font-medium text-white active:opacity-90 disabled:opacity-60"
            >
              {sending ? "در حال ثبت…" : editing ? "ثبت تغییر" : "ثبت نظر"}
            </button>
            {editing && (
              <button
                type="button"
                disabled={sending}
                onClick={() => setEditing(false)}
                className="h-10 cursor-pointer rounded-xl border-0 bg-slate-100 px-4 text-[14px] text-slate-700"
              >
                انصراف
              </button>
            )}
          </div>
        </div>
      )}
      {error && <p className="m-0 mt-2 text-[13px] text-red-600">{error}</p>}
    </section>
  );
}
