/**
 * IntakeSummaryCard – smart-intake summary for ticket assignee/admin.
 * Used as an on-demand panel (opened from TicketDataTags).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getTicketIntakeSession } from "../api/smartIntake";
import { labelSlotKeyFa } from "../utils/smartIntakePlaybook";
import "./IntakeSummaryCard.css";
import { toUserMessage } from "../utils/userMessage";

const STATUS_META = {
  active: { label: "در حال جمع‌آوری", className: "is-active" },
  completed: { label: "تکمیل‌شده", className: "is-completed" },
  paused: { label: "متوقف", className: "is-paused" },
  failed: { label: "ناموفق", className: "is-failed" },
};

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
    className: "is-unknown",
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
      <div className="intake-summary intake-summary--panel intake-summary--loading" dir="rtl">
        <div className="intake-summary__shell">
          <span className="intake-summary__loading-dot" aria-hidden />
          <span>در حال بارگذاری خلاصه…</span>
        </div>
      </div>
    );
  }

  if (!session && !error) {
    return (
      <div className="intake-summary intake-summary--panel" dir="rtl">
        <div className="intake-summary__shell">
          <div className="intake-summary__top">
            <div className="intake-summary__header intake-summary__header--static">
              <span className="intake-summary__icon" aria-hidden>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="intake-summary__title">خلاصه دستیار</span>
            </div>
            {onClose && (
              <button
                type="button"
                className="intake-summary__dismiss"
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
          <div className="intake-summary__body">
            <p className="intake-summary__empty">هنوز جلسه‌ای برای دستیار ثبت نشده.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      className="intake-summary intake-summary--panel"
      dir="rtl"
      aria-label="خلاصه پرسش‌های دستیار هوشمند"
    >
      <div className="intake-summary__shell">
        <div className="intake-summary__top">
          <div className="intake-summary__header intake-summary__header--static">
            <span className="intake-summary__icon" aria-hidden>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
              </svg>
            </span>
            <div className="intake-summary__header-main">
              <div className="intake-summary__title-row">
                <span className="intake-summary__title">خلاصه دستیار</span>
                {session && (
                  <>
                    <span className={`intake-summary__badge ${statusMeta.className}`}>
                      {statusMeta.label}
                    </span>
                    {session.questions_asked != null && (
                      <span className="intake-summary__qcount">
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
              className="intake-summary__dismiss"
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

        <div className="intake-summary__body">
          {error && (
            <p className="intake-summary__error" role="alert">
              {error}
            </p>
          )}
          {session?.status === "failed" && session.last_error_message && (
            <p className="intake-summary__failed-note">
              {String(session.last_error_message).slice(0, 120)}
            </p>
          )}
          {slots.length > 0 ? (
            <div className="intake-summary__carousel-wrap">
              <ul
                className="intake-summary__slots"
                ref={carouselRef}
                onScroll={handleCarouselScroll}
              >
                {slots.map(([key, value]) => (
                  <li key={key} className="intake-summary__slot">
                    <span className="intake-summary__slot-key">{slotLabel(key)}</span>
                    <span className="intake-summary__slot-val">{formatSlotValue(value)}</span>
                  </li>
                ))}
              </ul>
              {slots.length > 1 && (
                <div className="intake-summary__dots" role="tablist" aria-label="اسلایدهای خلاصه">
                  {slots.map(([key], i) => (
                    <button
                      key={`dot-${key}`}
                      type="button"
                      className={`intake-summary__dot${i === carouselIndex ? " is-active" : ""}`}
                      aria-label={`مورد ${i + 1}`}
                      aria-current={i === carouselIndex ? "true" : undefined}
                      onClick={() => scrollToSlot(i)}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : doctorSummary ? (
            <div className="intake-summary__brief">
              {doctorSummary
                .split("\n")
                .slice(0, 3)
                .map((line, i) => (
                  <p key={`sum-${i}`}>{line.replace(/^[•\-\*]\s*/, "")}</p>
                ))}
            </div>
          ) : (
            !error && (
              <p className="intake-summary__empty">هنوز اطلاعاتی استخراج نشده.</p>
            )
          )}
        </div>
      </div>
    </section>
  );
}
