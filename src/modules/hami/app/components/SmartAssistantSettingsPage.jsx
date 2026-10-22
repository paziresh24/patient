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
import {
  SettingsPage,
  SettingsCard,
  Note,
  TextArea,
  ActionButton,
  SettingsLoading,
} from "./settings/SettingsShell";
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

  const pageProps = {
    title: "دستیار هوشمند",
    onBack: () => navigate(-1),
    className: "auto-reply-page",
  };

  if (loading) {
    return (
      <SettingsPage {...pageProps}>
        <SettingsLoading />
      </SettingsPage>
    );
  }

  const showReport = smartIntakeEnabled && report && !extracting;

  const blockClass = "flex flex-col gap-3 border-t border-black/[0.08] px-4 py-4 first:border-t-0";
  const blockHead = (num, title, desc) => (
    <div className="flex items-start gap-3">
      <span
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[12px] font-semibold text-primary"
        aria-hidden
      >
        {num}
      </span>
      <div>
        <h4 className="text-[15px] font-semibold leading-6 text-[#222]">{title}</h4>
        <p className="text-[12.5px] leading-5 text-[#767c86]">{desc}</p>
      </div>
    </div>
  );
  const addBtnClass =
    "flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/40 text-[14px] font-medium text-primary active:bg-primary/5";
  const saveStatusColor = {
    saving: "text-primary",
    saved: "text-emerald-600",
    error: "text-red-600",
    idle: "text-[#767c86]",
  }[siSaveState];

  return (
    <SettingsPage {...pageProps}>
      {error && (
        <Note tone="error" role="alert">
          {error}
        </Note>
      )}

      <ExternalReferralNotice scope="settings" refreshKey={extRefKey} />
      <SettingsCard
        title="دستیار هوشمند"
        desc="یک دستیار خودکار که در ابتدای گفتگو، سوال‌های اولیه‌ای مثل علت مراجعه و علائم را از بیمار می‌پرسد تا وقتی شما وارد چت شدید، اطلاعات لازم آماده باشد. تشخیص و ادامه درمان همچنان با شماست."
        bodyClassName="gap-4"
      >
        {smartIntakeEnabled && !extracting && (
          <span className="self-start rounded-full bg-emerald-50 px-3 py-1 text-[12px] font-semibold text-emerald-700">
            فعال
          </span>
        )}

        {!smartIntakeEnabled && !extracting && (
          <div className="flex flex-col gap-3">
            <p className="text-[13px] leading-[22px] text-[#767c86]">
              برای فعال‌سازی، دکمه زیر را بزنید. سیستم از روی گفتگوهای اخیر شما پیشنهاد می‌سازد و خودکار ذخیره می‌کند؛ هر زمان بخواهید می‌توانید ویرایش کنید.
            </p>
            <ActionButton onClick={handleActivate}>فعال‌سازی دستیار هوشمند</ActionButton>
          </div>
        )}

        {extracting && (
          <div
            className="overflow-hidden rounded-2xl bg-slate-50 px-4 pb-4 pt-5"
            role="status"
            aria-live="polite"
            aria-busy="true"
          >
            <div className="relative mx-auto mb-4 h-[84px] w-[84px]" aria-hidden>
              <span className="absolute inset-0 animate-[spin_4s_linear_infinite] rounded-full border-2 border-primary/30" />
              <span className="absolute inset-[10px] animate-[spin_2.6s_linear_infinite_reverse] rounded-full border-2 border-secondary/40" />
              <span className="absolute inset-6 animate-pulse rounded-full bg-primary shadow-[0_0_22px_rgba(56,97,251,0.28)]" />
            </div>
            <ol className="m-0 grid list-none gap-2.5 p-0">
              {EXTRACTION_STAGES.map((stage, i) => {
                const done = i < extractStage;
                const active = i === extractStage;
                const isLast = i === EXTRACTION_STAGES.length - 1;
                return (
                  <li
                    key={stage.id}
                    className={`flex items-start gap-2.5 rounded-xl px-3 py-2.5 transition-all duration-300 ${
                      done
                        ? "bg-emerald-50 opacity-100"
                        : active
                          ? "bg-primary/10 opacity-100"
                          : "translate-y-1 bg-white opacity-50"
                    }`}
                  >
                    <span
                      className={`mt-1.5 block h-2.5 w-2.5 shrink-0 rounded-full ${
                        done
                          ? "bg-emerald-500"
                          : active
                            ? "animate-pulse bg-primary shadow-[0_0_0_4px_rgba(56,97,251,0.16)]"
                            : "bg-slate-400"
                      }`}
                      aria-hidden
                    />
                    <div>
                      <strong className="mb-0.5 block text-[14px] font-semibold text-[#222]">{stage.label}</strong>
                      <span className="block min-h-[1.5em] text-[12.5px] leading-5 text-[#767c86]">
                        {active && isLast ? extractHint : stage.detail}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-primary/10" aria-hidden>
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${Math.max(6, Math.min(100, extractProgress))}%` }}
              />
            </div>
            <p className="mt-2.5 text-center text-[12.5px] text-[#767c86]">
              لطفاً صفحه را نبندید؛ در حال آماده‌سازی هستیم.
            </p>
          </div>
        )}

        {showReport && (
          <>
            <div
              className="-mx-4 flex flex-col"
              role="region"
              aria-label="گزارش دستیار هوشمند"
            >
              <header className="flex items-start gap-3 px-4 pb-4">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                  aria-hidden
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold text-primary">پیشنهاد اختصاصی شما آماده است</p>
                  <h3 className="text-[16px] font-semibold leading-7 text-[#222]">دستورالعمل دستیار هوشمند</h3>
                  <p className="text-[12.5px] leading-5 text-[#767c86]">
                    این متن از گفتگوهای اخیر شما ساخته و ذخیره شده. هر بخش را ویرایش کنید؛ تغییرات خودکار ذخیره می‌شوند.
                  </p>
                  <p
                    className={`mt-2 text-[12.5px] font-medium ${saveStatusColor}`}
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
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-primary active:bg-black/[0.06] disabled:opacity-40"
                  onClick={handleActivate}
                  disabled={!smartIntakeEnabled || extracting}
                  title="استخراج مجدد"
                  aria-label="استخراج مجدد"
                >
                  <svg
                    className={extracting ? "animate-spin" : undefined}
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

              <section className={blockClass}>
                {blockHead("۱", "توضیح کوتاه", "خلاصه اینکه دستیار چه کاری باید انجام دهد")}
                <TextArea
                  id="si-report-summary"
                  ref={summaryEditorRef}
                  className="min-h-[44px] resize-none overflow-hidden"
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

              <section className={blockClass}>
                {blockHead("۲", "موضوعاتی که باید پرسیده شود", "هر موضوع را ویرایش یا حذف کنید")}
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {(report.topics || []).map((topic, i) => (
                    <li
                      key={`topic-${i}`}
                      className="flex min-w-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 ps-3 pe-1"
                    >
                      <input
                        className="min-w-[96px] max-w-full flex-1 bg-transparent py-1.5 text-[14px] text-[#222] outline-none placeholder:text-[#a3a3a3]"
                        value={topic}
                        onChange={(e) => updateTopicAt(i, e.target.value)}
                        placeholder="موضوع جدید"
                        enterKeyHint="done"
                      />
                      <button
                        type="button"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#767c86] active:bg-black/[0.06]"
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
                <button type="button" className={addBtnClass} onClick={addTopic}>
                  <span aria-hidden>+</span>
                  افزودن موضوع
                </button>
              </section>

              <section className={blockClass}>
                {blockHead("۳", "نکات مهم برای دستیار", "دستورهای کوتاه و واضح بنویسید")}
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {(report.notes || []).map((note, i) => (
                    <li key={`note-${i}`} className="flex items-start gap-2">
                      <span className="mt-[18px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                      <TextArea
                        className="min-h-[52px] flex-1"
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
                        className="mt-2 shrink-0 text-[13px] text-red-500 active:opacity-70"
                        onClick={() => removeNoteAt(i)}
                        aria-label="حذف نکته"
                      >
                        حذف
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" className={addBtnClass} onClick={addNote}>
                  <span aria-hidden>+</span>
                  افزودن نکته
                </button>
              </section>

              <p className="px-4 pt-1 text-[12px] leading-5 text-[#8a8a8a]">
                ویرایش‌های این بخش به‌صورت خودکار ذخیره می‌شوند و نیازی به دکمه ذخیره جداگانه نیست.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Link
                to="/chats/settings/auto-reply/playground"
                state={{ playbook: report ? reportToPlaybook(report, playbook) : playbook }}
                className="flex items-center gap-3 rounded-xl bg-primary/5 px-3.5 py-3 text-primary active:bg-primary/10"
              >
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10"
                  aria-hidden
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M8 5.5v13l11-6.5-11-6.5z" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <strong className="text-[15px] font-semibold">آزمایش در شبیه‌ساز</strong>
                  <em className="text-[12.5px] not-italic text-[#767c86]">گفتگو را مثل چت واقعی تست کنید</em>
                </span>
              </Link>
              <button
                type="button"
                className="h-11 rounded-xl text-[14px] font-medium text-red-500 active:bg-red-50 disabled:opacity-50"
                onClick={handleDeactivate}
                disabled={!smartIntakeEnabled || extracting}
              >
                غیرفعال‌سازی
              </button>
            </div>
          </>
        )}
      </SettingsCard>
    </SettingsPage>
  );
}
