/**
 * IntakeSummaryCard – smart-intake summary for ticket assignee/admin.
 * Used as an on-demand panel (opened from TicketDataTags).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getTicketIntakeSession } from "../api/smartIntake";
import { labelSlotKeyFa } from "../utils/smartIntakePlaybook";
import classNames from "@/common/utils/classNames";
import { toUserMessage } from "../utils/userMessage";

const STATUS_META = {
  active: { label: "در حال جمع‌آوری", className: "bg-primary/[0.14] text-blue-700" },
  completed: { label: "تکمیل‌شده", className: "bg-emerald-500/[0.14] text-emerald-700" },
  paused: { label: "متوقف", className: "bg-amber-500/[0.16] text-amber-700" },
  failed: { label: "ناموفق", className: "bg-red-500/[0.14] text-red-700" },
};

const SHELL = "intake-summary__shell overflow-hidden rounded-2xl border border-white/55 bg-gradient-to-br from-white/90 via-blue-50/85 to-emerald-50/80 shadow-[0_6px_18px_rgba(15,23,42,0.07)] backdrop-blur-lg";
const ICON = "grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg border border-primary/20 bg-gradient-to-br from-primary/15 to-teal-500/10 text-blue-700";
const TITLE = "whitespace-nowrap text-[0.8rem] font-extrabold leading-tight tracking-tight text-slate-900 md:text-[0.84rem]";
const HEADER = "flex min-w-0 flex-1 items-center gap-2 border-0 bg-transparent py-[7px] pl-2.5 pr-1 text-start";
const DISMISS = "grid w-9 shrink-0 cursor-pointer place-items-center border-0 bg-transparent p-0 text-slate-500 transition-colors hover:bg-slate-400/10 hover:text-slate-900 active:scale-95";
const EMPTY = "m-0 mx-3 mt-2 text-[0.76rem] leading-[1.4] text-slate-500";

function slotLabel(key) {
  return labelSlotKeyFa(key);
}

function formatSlotValue(value) {
  if (value == null) return "—";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

/** Hide legacy debug dumps (reason_internal | action=ask; q=N) from doctor UI */
function isDoctorFacingSummary(text) {
  const t = String(text || "").trim();
  if (!t) return false;
  if (/\baction\s*=/i.test(t)) return false;
  if (/\|\s*action=/i.test(t)) return false;
  if (/^The user has provided/i.test(t)) return false;
  return true;
}

/**
 * @param {{
 *   ticketId: string|number,
 *   visible: boolean,
 *   refreshKey?: number|string,
 *   onClose?: () => void,
 * }} props
 */
export default function IntakeSummaryCard({ ticketId, visible, refreshKey, onClose }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const carouselRef = useRef(null);

  const load = useCallback(async () => {
    if (!visible || ticketId == null) {
      setSession(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await getTicketIntakeSession(ticketId);
      setSession(data?.session ?? null);
    } catch (e) {
      if (e?.status === 403 || e?.status === 404) {
        setSession(null);
      } else {
        setError(toUserMessage(e?.message, "خطا در دریافت خلاصه دستیار"));
        setSession(null);
      }
    } finally {
      setLoading(false);
    }
  }, [ticketId, visible]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  useEffect(() => {
    setCarouselIndex(0);
    setSession(null);
    setError(null);
  }, [ticketId]);

  const slots = useMemo(() => {
    const raw = session?.extracted_slots;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    return Object.entries(raw).filter(([, v]) => v != null && String(v).trim() !== "");
  }, [session]);

  const doctorSummary = useMemo(() => {
    const raw = session?.transcript_summary;
    return isDoctorFacingSummary(raw) ? String(raw).trim() : "";
  }, [session]);

  const statusMeta = STATUS_META[session?.status] || {
    label: session?.status || "نامشخص",
    className: "bg-slate-400/[0.18] text-slate-600",
  };

  useEffect(() => {
    setCarouselIndex(0);
  }, [slots.length]);

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || slots.length === 0) return;
    const cards = el.querySelectorAll(".intake-summary__slot");
    if (!cards.length) return;
    const mid = el.getBoundingClientRect().left + el.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    cards.forEach((card, i) => {
      const r = card.getBoundingClientRect();
      const center = r.left + r.width / 2;
      const dist = Math.abs(center - mid);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    setCarouselIndex(best);
  };

  const scrollToSlot = (index) => {
    const el = carouselRef.current;
    if (!el) return;
    const cards = el.querySelectorAll(".intake-summary__slot");
    const target = cards[index];
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    setCarouselIndex(index);
  };

  if (!visible) return null;

  if (loading && !session) {
    return (
      <div className="w-full" dir="rtl">
        <div className={classNames(SHELL, "flex items-center gap-2 px-3 py-2 text-[0.78rem] font-semibold text-slate-500")}>
          <span className="h-[7px] w-[7px] animate-pulse rounded-full bg-primary" aria-hidden />
          <span>در حال بارگذاری خلاصه…</span>
        </div>
      </div>
    );
  }

  if (!session && !error) {
    return (
      <div className="w-full" dir="rtl">
        <div className={SHELL}>
          <div className="flex min-h-[42px] items-stretch">
            <div className={HEADER}>
              <span className={ICON} aria-hidden>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
                </svg>
              </span>
              <span className={TITLE}>خلاصه دستیار</span>
            </div>
            {onClose && (
              <button
                type="button"
                className={DISMISS}
                onClick={onClose}
                aria-label="بستن"
                title="بستن"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            )}
          </div>
          <div className="border-t border-slate-400/[0.14] pb-2">
            <p className={EMPTY}>هنوز جلسه‌ای برای دستیار ثبت نشده.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      className="w-full"
      dir="rtl"
      aria-label="خلاصه پرسش‌های دستیار هوشمند"
    >
      <div className={SHELL}>
        <div className="flex min-h-[42px] items-stretch">
          <div className={HEADER}>
            <span className={ICON} aria-hidden>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
              </svg>
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-[5px]">
                <span className={TITLE}>خلاصه دستیار</span>
                {session && (
                  <>
                    <span className={classNames("inline-flex items-center rounded-full px-[7px] py-px text-[0.64rem] font-extrabold leading-[1.35]", statusMeta.className)}>
                      {statusMeta.label}
                    </span>
                    {session.questions_asked != null && (
                      <span className="text-[0.64rem] font-bold text-slate-500">
                        {Number(session.questions_asked).toLocaleString("fa-IR")} سوال
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              className={DISMISS}
              onClick={onClose}
              aria-label="بستن"
              title="بستن"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          )}
        </div>

        <div className="border-t border-slate-400/[0.14] pb-2">
          {error && (
            <p className="m-0 mx-3 mt-2 text-[0.76rem] text-red-700" role="alert">
              {error}
            </p>
          )}
          {session?.status === "failed" && session.last_error_message && (
            <p className="m-0 mx-2.5 mt-2 rounded-lg border border-red-500/20 bg-red-50/90 px-2 py-1.5 text-[0.72rem] leading-[1.4] text-red-700">
              {String(session.last_error_message).slice(0, 120)}
            </p>
          )}
          {slots.length > 0 ? (
            <div className="mt-2">
              <ul
                className="m-0 flex list-none flex-row snap-x snap-mandatory gap-2 overflow-y-hidden overflow-x-auto overscroll-x-contain px-2.5 [-webkit-overflow-scrolling:touch] [scroll-padding-inline:10px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                ref={carouselRef}
                onScroll={handleCarouselScroll}
              >
                {slots.map(([key, value]) => (
                  <li key={key} className="intake-summary__slot box-border w-[min(220px,72vw)] flex-none snap-center rounded-xl border border-slate-400/20 bg-white/80 px-3 py-2.5 md:w-60">
                    <span className="mb-1 block text-[0.68rem] font-extrabold text-blue-700">{slotLabel(key)}</span>
                    <span className="block whitespace-pre-wrap break-words text-[0.78rem] font-medium leading-[1.4] text-slate-800">{formatSlotValue(value)}</span>
                  </li>
                ))}
              </ul>
              {slots.length > 1 && (
                <div className="flex justify-center gap-[5px] pb-0.5 pt-2" role="tablist" aria-label="اسلایدهای خلاصه">
                  {slots.map(([key], i) => (
                    <button
                      key={`dot-${key}`}
                      type="button"
                      className={classNames("h-1.5 w-1.5 cursor-pointer rounded-full border-0 p-0", i === carouselIndex ? "bg-primary" : "bg-slate-400/45")}
                      aria-label={`مورد ${i + 1}`}
                      aria-current={i === carouselIndex ? "true" : undefined}
                      onClick={() => scrollToSlot(i)}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : doctorSummary ? (
            <div className="mx-2.5 mt-2 rounded-[10px] border border-slate-400/[0.18] bg-white/70 px-2.5 py-2">
              {doctorSummary
                .split("\n")
                .slice(0, 3)
                .map((line, i) => (
                  <p key={`sum-${i}`} className="m-0 text-[0.78rem] font-medium leading-[1.45] text-slate-800 [&+&]:mt-0.5">{line.replace(/^[•\-\*]\s*/, "")}</p>
                ))}
            </div>
          ) : (
            !error && (
              <p className={EMPTY}>هنوز اطلاعاتی استخراج نشده.</p>
            )
          )}
        </div>
      </div>
    </section>
  );
}
