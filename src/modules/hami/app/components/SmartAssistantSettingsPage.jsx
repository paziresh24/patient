/**
 * دستیار هوشمند settings page.
 * Smart intake: cinematic extract from recent chats → editable report → save as doctor prompt.
 * Saves only smart_intake_* fields (PUT /auto-reply-settings supports partial updates).
 */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getAutoReplySettings, updateAutoReplySettings } from "../api/autoReply";
import { getPlaybookSuggestions } from "../api/smartIntake";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import {
  SMART_INTAKE_TOPICS,
  buildDefaultPlaybook,
  normalizePlaybook,
  DEFAULT_COMPLETION_MESSAGE,
} from "../utils/smartIntakePlaybook";
import "./AutoReplySettingsPage.css";
import ExternalReferralNotice from "./ExternalReferralNotice";
import { toUserMessage } from "../utils/userMessage";

const EXTRACTION_STAGES = [
  { id: "scan", label: "بررسی گفتگوهای اخیر شما", detail: "نمونه‌های ابتدای مکالمه جمع‌آوری می‌شود" },
  { id: "pattern", label: "استخراج الگوی پرسش‌های اولیه", detail: "رفتار شما در شروع گفتگو تحلیل می‌شود" },
  { id: "prompt", label: "ساخت دستورالعمل اختصاصی", detail: "پرامپت شخصی‌سازی‌شده برای دستیار هوشمند" },
  { id: "report", label: "آماده‌سازی گزارش قابل ویرایش", detail: "نتیجه برای بررسی و تنظیم نهایی شما" },
];

const STAGE_MIN_MS = 750;
const LAST_STAGE_HINTS = [
  "هنوز مشغول تحلیل هستیم؛ معمولاً چند ثانیه طول می‌کشد…",
  "در حال جمع‌بندی پیشنهاد اختصاصی شما…",
  "تقریباً آماده‌ایم؛ لطفاً همین‌جا بمانید…",
];
const SI_AUTOSAVE_MS = 900;

function autosizeTextarea(el) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.max(44, el.scrollHeight)}px`;
}

function topicLabelMap() {
  const map = {};
  SMART_INTAKE_TOPICS.forEach((t) => {
    map[t.id] = t.label;
  });
  return map;
}

function labelToTopicId(label) {
  const trimmed = String(label || "").trim();
  if (!trimmed) return null;
  const found = SMART_INTAKE_TOPICS.find(
    (t) => t.label === trimmed || t.id === trimmed
  );
  if (found) return found.id;
  // Free-form topic key for backend (stable-ish slug)
  return trimmed
    .slice(0, 48)
    .replace(/\s+/g, "_")
    .replace(/[^\w؀-ۿ-]/g, "")
    .toLowerCase() || null;
}

function playbookToReport(playbook, labels) {
  const notesRaw = (playbook?.custom_notes || "").trim();
  const noteLines = notesRaw
    ? notesRaw
        .split(/\n+/)
        .map((l) => l.replace(/^[•\-\*\s]+/, "").trim())
        .filter(Boolean)
    : [];
  return {
    summary_reasoning:
      playbook?.title && playbook.title !== "دستیار هوشمند پزشک" && playbook.title !== "دستیار هوشمند"
        ? `دستورالعمل ذخیره‌شده: ${playbook.title}`
        : noteLines.length
          ? "دستورالعمل اختصاصی شما از گفتگوهای اخیر استخراج و ذخیره شده است."
          : "هنوز گزارشی ساخته نشده است.",
    topics: (playbook?.topic_ids || []).map((id) => labels[id] || id),
    notes: noteLines,
  };
}

function suggestionsToReport(data, labels) {
  return {
    summary_reasoning: data?.summary_reasoning || "پیشنهاد بر اساس گفتگوهای اخیر شما",
    topics: (data?.suggested_topic_ids || []).map((id) => labels[id] || id),
    notes: Array.isArray(data?.suggested_custom_notes)
      ? data.suggested_custom_notes.map(String)
      : [],
  };
}

function reportToPlaybook(report, prev) {
  const topics = (report.topics || [])
    .map(labelToTopicId)
    .filter(Boolean);
  const uniqueTopics = Array.from(new Set(topics));
  const notes = (report.notes || []).map((n) => String(n).trim()).filter(Boolean);
  const summary = (report.summary_reasoning || "").trim();
  const customParts = [];
  if (summary) customParts.push(summary);
  notes.forEach((n) => customParts.push(`• ${n}`));
  const custom_notes = customParts.join("\n").slice(0, 2000);

  return {
    ...buildDefaultPlaybook("blank"),
    ...prev,
    template_id: "blank",
    title: "دستیار هوشمند پزشک",
    tone: "warm_professional",
    max_questions: Number(prev?.max_questions) || 8,
    topic_ids: uniqueTopics,
    custom_notes,
    completion_message: prev?.completion_message || DEFAULT_COMPLETION_MESSAGE,
    language: "fa",
    version: 1,
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function SmartAssistantSettingsPage() {
  const navigate = useNavigate();
  const labels = useMemo(() => topicLabelMap(), []);
  const extractAbortRef = useRef(0);

  const [loading, setLoading] = useState(true);
  const [extRefKey, setExtRefKey] = useState(0);
  const [error, setError] = useState(null);

  const [smartIntakeEnabled, setSmartIntakeEnabled] = useState(false);
  const [playbook, setPlaybook] = useState(() => buildDefaultPlaybook("blank"));
  const [report, setReport] = useState(null);

  const [extracting, setExtracting] = useState(false);
  const [extractStage, setExtractStage] = useState(0);
  const [extractHint, setExtractHint] = useState(LAST_STAGE_HINTS[0]);
  const [extractProgress, setExtractProgress] = useState(8);
  const [siSaveState, setSiSaveState] = useState("idle"); // idle | saving | saved | error

  const skipSiAutoSaveRef = useRef(true);
  const reportRef = useRef(null);
  const playbookRef = useRef(playbook);
  const smartIntakeEnabledRef = useRef(false);
  const summaryEditorRef = useRef(null);

  useEffect(() => {
    reportRef.current = report;
  }, [report]);
  useEffect(() => {
    playbookRef.current = playbook;
  }, [playbook]);
  useEffect(() => {
    smartIntakeEnabledRef.current = smartIntakeEnabled;
  }, [smartIntakeEnabled]);

  useEffect(() => {
    if (report?.summary_reasoning != null && summaryEditorRef.current) {
      autosizeTextarea(summaryEditorRef.current);
    }
  }, [report?.summary_reasoning, report]);

  const buildPlaybookPayload = useCallback((reportData, pbBase) => {
    const pb = reportData ? reportToPlaybook(reportData, pbBase || playbookRef.current) : pbBase;
    const playbookPayload = {
      version: 1,
      template_id: "blank",
      title: "دستیار هوشمند پزشک",
      tone: "warm_professional",
      max_questions: Number(pb?.max_questions) || 8,
      topic_ids: pb?.topic_ids || [],
      language: "fa",
    };
    if ((pb?.custom_notes || "").trim()) {
      playbookPayload.custom_notes = pb.custom_notes.trim().slice(0, 2000);
    }
    if ((pb?.completion_message || "").trim()) {
      playbookPayload.completion_message = pb.completion_message.trim();
    }
    return { pb, playbookPayload };
  }, []);

  const persistSmartIntake = useCallback(
    async ({ smartEnabled, reportData } = {}) => {
      const enabled =
        smartEnabled != null ? !!smartEnabled : smartIntakeEnabledRef.current;
      const { pb, playbookPayload } = buildPlaybookPayload(
        reportData ?? reportRef.current,
        playbookRef.current
      );
      await updateAutoReplySettings({
        smart_intake_enabled: enabled,
        smart_intake_playbook: playbookPayload,
      });
      setPlaybook(pb);
      setExtRefKey((k) => k + 1);
      return true;
    },
    [buildPlaybookPayload]
  );

  const saveSmartIntakeNow = useCallback(
    async ({ enabled, reportData, silent = true } = {}) => {
      setSiSaveState("saving");
      try {
        await persistSmartIntake({ smartEnabled: enabled, reportData });
        setSiSaveState("saved");
        if (!silent) showSuccessToast("دستورالعمل ذخیره شد.");
      } catch (e) {
        if (e?.status === 403) {
          navigate("/chats", { replace: true });
          return false;
        }
        setSiSaveState("error");
        showErrorToast(toUserMessage(e?.message, "خطا در ذخیره دستورالعمل"));
        return false;
      }
      return true;
    },
    [navigate, persistSmartIntake]
  );

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAutoReplySettings();
      const enabled = !!data.smart_intake_enabled;
      const pb = normalizePlaybook(data.smart_intake_playbook || { template_id: "blank" });
      skipSiAutoSaveRef.current = true;
      setSmartIntakeEnabled(enabled);
      setPlaybook(pb);
      if (enabled || (pb.custom_notes || "").trim() || (pb.topic_ids || []).length) {
        setReport(playbookToReport(pb, labels));
        setSiSaveState(enabled ? "saved" : "idle");
      } else {
        setReport(null);
        setSiSaveState("idle");
      }
    } catch (e) {
      if (e?.status === 403) {
        navigate("/chats", { replace: true });
        return;
      }
      setError(toUserMessage(e?.message, "خطا در بارگذاری تنظیمات"));
    } finally {
      setLoading(false);
    }
  }, [navigate, labels]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const runCinematicExtraction = useCallback(async () => {
    const token = ++extractAbortRef.current;
    setExtracting(true);
    setExtractStage(0);
    setExtractHint(LAST_STAGE_HINTS[0]);
    setExtractProgress(8);

    let hintTimer = null;
    let progressTimer = null;

    const clearMotion = () => {
      if (hintTimer) clearInterval(hintTimer);
      if (progressTimer) clearInterval(progressTimer);
      hintTimer = null;
      progressTimer = null;
    };

    try {
      const dataPromise = getPlaybookSuggestions({ force: true });

      // مراحل ۱ تا ۳ سریع جلو می‌روند؛ مرحله آخر تا پایان API با بازخورد زنده می‌ماند
      const lastIndex = EXTRACTION_STAGES.length - 1;
      for (let i = 0; i < lastIndex; i++) {
        if (extractAbortRef.current !== token) return;
        setExtractStage(i);
        setExtractProgress(Math.round(((i + 1) / EXTRACTION_STAGES.length) * 55));
        await sleep(STAGE_MIN_MS);
      }

      if (extractAbortRef.current !== token) return;
      setExtractStage(lastIndex);
      setExtractProgress(62);

      let hintIdx = 0;
      hintTimer = setInterval(() => {
        hintIdx = (hintIdx + 1) % LAST_STAGE_HINTS.length;
        setExtractHint(LAST_STAGE_HINTS[hintIdx]);
      }, 2200);

      progressTimer = setInterval(() => {
        setExtractProgress((p) => {
          if (p >= 92) return 88 + Math.random() * 4;
          return Math.min(92, p + 2 + Math.random() * 3);
        });
      }, 700);

      const data = await dataPromise;
      if (extractAbortRef.current !== token) return;

      clearMotion();
      setExtractProgress(100);
      setExtractHint("آماده شد.");
      await sleep(280);

      const nextReport = suggestionsToReport(data, labels);
      const nextPb = reportToPlaybook(nextReport, playbookRef.current);
      skipSiAutoSaveRef.current = true;
      setReport(nextReport);
      setPlaybook(nextPb);
      setSmartIntakeEnabled(true);
      smartIntakeEnabledRef.current = true;
      reportRef.current = nextReport;
      playbookRef.current = nextPb;
      await saveSmartIntakeNow({
        enabled: true,
        reportData: nextReport,
        silent: true,
      });
      // autosave فقط بعد از ویرایش کاربر روشن می‌شود
    } catch (e) {
      if (extractAbortRef.current !== token) return;
      showErrorToast(toUserMessage(e?.message, "خطا در استخراج رفتار گفتگو"));
      setSmartIntakeEnabled(false);
    } finally {
      clearMotion();
      if (extractAbortRef.current === token) {
        setExtracting(false);
        setExtractStage(0);
        setExtractProgress(8);
        setExtractHint(LAST_STAGE_HINTS[0]);
      }
    }
  }, [labels, saveSmartIntakeNow]);

  const handleActivate = () => {
    if (extracting) return;
    runCinematicExtraction();
  };

  const handleDeactivate = async () => {
    extractAbortRef.current += 1;
    setExtracting(false);
    skipSiAutoSaveRef.current = true;
    setSmartIntakeEnabled(false);
    smartIntakeEnabledRef.current = false;
    await saveSmartIntakeNow({ enabled: false, silent: true });
    setSiSaveState("idle");
  };

  const markReportDirty = () => {
    skipSiAutoSaveRef.current = false;
    setSiSaveState((s) => (s === "saving" ? s : "idle"));
  };

  const updateReport = (patch) => {
    markReportDirty();
    setReport((prev) => {
      const next = { ...prev, ...patch };
      setPlaybook((pb) => reportToPlaybook(next, pb));
      return next;
    });
  };

  const updateTopicAt = (index, value) => {
    markReportDirty();
    setReport((prev) => {
      const topics = [...(prev?.topics || [])];
      topics[index] = value;
      const next = { ...prev, topics };
      setPlaybook((pb) => reportToPlaybook(next, pb));
      return next;
    });
  };

  const removeTopicAt = (index) => {
    markReportDirty();
    setReport((prev) => {
      const topics = (prev?.topics || []).filter((_, i) => i !== index);
      const next = { ...prev, topics };
      setPlaybook((pb) => reportToPlaybook(next, pb));
      return next;
    });
  };

  const addTopic = () => {
    markReportDirty();
    setReport((prev) => {
      const topics = [...(prev?.topics || []), ""];
      const next = { ...prev, topics };
      return next;
    });
  };

  const updateNoteAt = (index, value) => {
    markReportDirty();
    setReport((prev) => {
      const notes = [...(prev?.notes || [])];
      notes[index] = value;
      const next = { ...prev, notes };
      setPlaybook((pb) => reportToPlaybook(next, pb));
      return next;
    });
  };

  const removeNoteAt = (index) => {
    markReportDirty();
    setReport((prev) => {
      const notes = (prev?.notes || []).filter((_, i) => i !== index);
      const next = { ...prev, notes };
      setPlaybook((pb) => reportToPlaybook(next, pb));
      return next;
    });
  };

  const addNote = () => {
    markReportDirty();
    setReport((prev) => ({
      ...prev,
      notes: [...(prev?.notes || []), ""],
    }));
  };

  // ذخیره خودکار دستورالعمل دستیار پس از ویرایش
  useEffect(() => {
    if (skipSiAutoSaveRef.current) return;
    if (!smartIntakeEnabled || !report || extracting) return;
    setSiSaveState("idle");
    const timer = setTimeout(() => {
      saveSmartIntakeNow({ silent: true });
    }, SI_AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [report, smartIntakeEnabled, extracting, saveSmartIntakeNow]);

  if (loading) {
    return (
      <div className="auto-reply-page" dir="rtl">
        <header className="auto-reply-page__topbar">
          <button
            type="button"
            className="auto-reply-page__topbar-back"
            aria-label="بازگشت"
            onClick={() => navigate(-1)}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
            <span className="auto-reply-page__topbar-back-text">بازگشت</span>
          </button>
        </header>
        <div className="auto-reply-page__loading">
          <span className="auto-reply-page__loading-dot" />
          <span>در حال بارگذاری...</span>
        </div>
      </div>
    );
  }

  const showReport = smartIntakeEnabled && report && !extracting;

  return (
    <div className="auto-reply-page" dir="rtl">
      <header className="auto-reply-page__topbar">
        <button
          type="button"
          className="auto-reply-page__topbar-back"
          aria-label="بازگشت"
          onClick={() => navigate(-1)}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span className="auto-reply-page__topbar-back-text">بازگشت</span>
        </button>
      </header>

      {error && (
        <div className="auto-reply-page__error" role="alert">
          {error}
        </div>
      )}

      <div className="auto-reply-page__content">
        <div className="auto-reply-page__hero auto-reply-page__hero--modern">
          <div className="auto-reply-page__hero-glow" aria-hidden />
          <div className="auto-reply-page__hero-icon" aria-hidden>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
            </svg>
          </div>
          <h1 className="auto-reply-page__hero-title">دستیار هوشمند</h1>
          <p className="auto-reply-page__hero-lead">
            یک دستیار خودکار که در ابتدای گفتگو، سوال‌های اولیه‌ای مثل علت مراجعه و علائم را از بیمار می‌پرسد تا وقتی شما وارد چت شدید، اطلاعات لازم آماده باشد.
          </p>
        </div>

        <ExternalReferralNotice scope="settings" refreshKey={extRefKey} />
        <section className="auto-reply-page__section auto-reply-page__section--smart auto-reply-page__section--card">
          <div className="si-head">
            <div>
              <h2 className="auto-reply-page__section-title">دستیار هوشمند</h2>
              <p className="auto-reply-page__section-desc">
                یک دستیار خودکار که در ابتدای گفتگو، سوال‌های اولیه‌ای مثل علت مراجعه و علائم را از بیمار می‌پرسد تا وقتی شما وارد چت شدید، اطلاعات لازم آماده باشد. تشخیص و ادامه درمان همچنان با شماست.
              </p>
            </div>
            {smartIntakeEnabled && !extracting && (
              <span className="si-status-pill is-on">فعال</span>
            )}
          </div>

          {!smartIntakeEnabled && !extracting && (
            <div className="si-activate-panel">
              <p className="si-activate-panel__text">
                برای فعال‌سازی، دکمه زیر را بزنید. سیستم از روی گفتگوهای اخیر شما پیشنهاد می‌سازد و خودکار ذخیره می‌کند؛ هر زمان بخواهید می‌توانید ویرایش کنید.
              </p>
              <button
                type="button"
                className="si-activate-btn"
                onClick={handleActivate}
              >
                فعال‌سازی دستیار هوشمند
              </button>
            </div>
          )}

          {extracting && (
            <div className="si-cinema" role="status" aria-live="polite" aria-busy="true">
              <div className="si-cinema__orb" aria-hidden>
                <span className="si-cinema__ring" />
                <span className="si-cinema__ring si-cinema__ring--2" />
                <span className="si-cinema__core" />
              </div>
              <ol className="si-cinema__stages">
                {EXTRACTION_STAGES.map((stage, i) => {
                  const done = i < extractStage;
                  const active = i === extractStage;
                  const isLast = i === EXTRACTION_STAGES.length - 1;
                  return (
                    <li
                      key={stage.id}
                      className={`si-cinema__stage${done ? " is-done" : ""}${
                        active ? " is-active" : ""
                      }`}
                    >
                      <span className="si-cinema__stage-dot" aria-hidden />
                      <div>
                        <strong>{stage.label}</strong>
                        <span>
                          {active && isLast ? extractHint : stage.detail}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
              <div className="si-cinema__progress" aria-hidden>
                <div
                  className="si-cinema__progress-bar"
                  style={{ width: `${Math.max(6, Math.min(100, extractProgress))}%` }}
                />
              </div>
              <p className="si-cinema__footer">
                لطفاً صفحه را نبندید؛ در حال آماده‌سازی هستیم.
              </p>
            </div>
          )}

          {showReport && (
            <>
              <div
                className="si-report"
                role="region"
                aria-label="گزارش دستیار هوشمند"
              >
                <header className="si-report__hero">
                  <div className="si-report__hero-icon" aria-hidden>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <div className="si-report__hero-copy">
                    <p className="si-report__eyebrow">پیشنهاد اختصاصی شما آماده است</p>
                    <h3 className="si-report__hero-title">دستورالعمل دستیار هوشمند</h3>
                    <p className="si-report__hero-lead">
                      این متن از گفتگوهای اخیر شما ساخته و ذخیره شده. هر بخش را ویرایش کنید؛ تغییرات خودکار ذخیره می‌شوند.
                    </p>
                    <p
                      className={`si-report__save-status is-${siSaveState}`}
                      aria-live="polite"
                    >
                      {siSaveState === "saving" && "در حال ذخیره…"}
                      {siSaveState === "saved" && "ذخیره شد"}
                      {siSaveState === "error" && "خطا در ذخیره"}
                      {siSaveState === "idle" && smartIntakeEnabled && "ویرایش‌ها خودکار ذخیره می‌شوند"}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="si-report__refresh"
                    onClick={handleActivate}
                    disabled={!smartIntakeEnabled || extracting}
                    title="استخراج مجدد"
                    aria-label="استخراج مجدد"
                  >
                    <svg
                      className={extracting ? "is-spinning" : undefined}
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      aria-hidden
                    >
                      <path d="M21 12a9 9 0 1 1-2.6-6.3" strokeLinecap="round" />
                      <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </header>

                <section className="si-report__block">
                  <div className="si-report__block-head">
                    <span className="si-report__block-num" aria-hidden>۱</span>
                    <div>
                      <h4 className="si-report__block-title">توضیح کوتاه</h4>
                      <p className="si-report__block-desc">خلاصه اینکه دستیار چه کاری باید انجام دهد</p>
                    </div>
                  </div>
                  <textarea
                    id="si-report-summary"
                    ref={summaryEditorRef}
                    className="si-report__editor si-report__editor--auto"
                    value={report.summary_reasoning || ""}
                    onChange={(e) => {
                      updateReport({ summary_reasoning: e.target.value });
                      autosizeTextarea(e.currentTarget);
                    }}
                    onInput={(e) => autosizeTextarea(e.currentTarget)}
                    rows={1}
                    placeholder="مثلاً: در ابتدای گفتگو علت مراجعه و علائم اصلی را بپرس…"
                  />
                </section>

                <section className="si-report__block">
                  <div className="si-report__block-head">
                    <span className="si-report__block-num" aria-hidden>۲</span>
                    <div>
                      <h4 className="si-report__block-title">موضوعاتی که باید پرسیده شود</h4>
                      <p className="si-report__block-desc">هر موضوع را ویرایش یا حذف کنید</p>
                    </div>
                  </div>
                  <ul className="si-report__chips">
                    {(report.topics || []).map((topic, i) => (
                      <li key={`topic-${i}`} className="si-report__chip">
                        <input
                          className="si-report__chip-input"
                          value={topic}
                          onChange={(e) => updateTopicAt(i, e.target.value)}
                          placeholder="موضوع جدید"
                          enterKeyHint="done"
                        />
                        <button
                          type="button"
                          className="si-report__chip-remove"
                          onClick={() => removeTopicAt(i)}
                          aria-label="حذف موضوع"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                            <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
                          </svg>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="si-report__add-btn" onClick={addTopic}>
                    <span aria-hidden>+</span>
                    افزودن موضوع
                  </button>
                </section>

                <section className="si-report__block">
                  <div className="si-report__block-head">
                    <span className="si-report__block-num" aria-hidden>۳</span>
                    <div>
                      <h4 className="si-report__block-title">نکات مهم برای دستیار</h4>
                      <p className="si-report__block-desc">دستورهای کوتاه و واضح بنویسید</p>
                    </div>
                  </div>
                  <ul className="si-report__notes">
                    {(report.notes || []).map((note, i) => (
                      <li key={`note-${i}`} className="si-report__note">
                        <span className="si-report__note-bullet" aria-hidden />
                        <textarea
                          className="si-report__note-input"
                          value={note}
                          onChange={(e) => updateNoteAt(i, e.target.value)}
                          onInput={(e) => {
                            const el = e.currentTarget;
                            el.style.height = "auto";
                            el.style.height = `${Math.max(52, el.scrollHeight)}px`;
                          }}
                          rows={2}
                          placeholder="مثلاً: اگر درد قفسه سینه گفت، فوراً به اورژانس ارجاع بده"
                        />
                        <button
                          type="button"
                          className="si-report__note-remove"
                          onClick={() => removeNoteAt(i)}
                          aria-label="حذف نکته"
                        >
                          حذف
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="si-report__add-btn" onClick={addNote}>
                    <span aria-hidden>+</span>
                    افزودن نکته
                  </button>
                </section>

                <p className="si-report__hint">
                  ویرایش‌های این بخش به‌صورت خودکار ذخیره می‌شوند و نیازی به دکمه ذخیره جداگانه نیست.
                </p>
              </div>

              <div className="si-actions">
                <Link
                  to="/chats/settings/auto-reply/playground"
                  state={{ playbook: report ? reportToPlaybook(report, playbook) : playbook }}
                  className="si-actions__playground"
                >
                  <span className="si-actions__playground-icon" aria-hidden>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M8 5.5v13l11-6.5-11-6.5z" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span className="si-actions__playground-text">
                    <strong>آزمایش در شبیه‌ساز</strong>
                    <em>گفتگو را مثل چت واقعی تست کنید</em>
                  </span>
                </Link>
                <button
                  type="button"
                  className="si-actions__deactivate"
                  onClick={handleDeactivate}
                  disabled={!smartIntakeEnabled || extracting}
                >
                  غیرفعال‌سازی
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
