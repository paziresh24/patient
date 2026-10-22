import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getQuickChatStatus, updateQuickChatStatus } from "../api/quickChat";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import QuickChatIcon from "./QuickChatIcon";
import {
  QUICK_CHAT_HERO_LEAD,
  QUICK_CHAT_HOW_IT_WORKS,
  QUICK_CHAT_NOTE,
  QUICK_CHAT_STATUS_DISABLED_DESC,
  QUICK_CHAT_STATUS_ENABLED_DESC,
} from "../constants/quickChatCopy";
import "./QuickChatSettingsPage.css";
import { toUserMessage } from "../utils/userMessage";

export default function QuickChatSettingsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [enabled, setEnabled] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getQuickChatStatus();
      setEnabled(!!data.status);
    } catch (e) {
      setError(toUserMessage(e?.message, "خطا در بارگذاری تنظیمات"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleToggle = async () => {
    if (loading || saving) return;
    const targetStatus = !enabled;
    setSaving(true);
    setError("");
    try {
      const result = await updateQuickChatStatus(targetStatus);
      setEnabled(!!result.status);
      showSuccessToast(
        result.status
          ? "گفت‌وگوی سریع فعال شد. اکنون در جستجوی حامی قابل پیدا کردن هستید."
          : "گفت‌وگوی سریع غیرفعال شد."
      );
    } catch (e) {
      const msg = toUserMessage(e?.message, "خطا در ذخیره تغییرات");
      setError(msg);
      showErrorToast(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="quick-chat-page" dir="rtl">
      <header className="quick-chat-page__topbar">
        <button
          type="button"
          className="quick-chat-page__back"
          aria-label="بازگشت"
          onClick={() => navigate(-1)}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span>بازگشت</span>
        </button>
      </header>

      <main className="quick-chat-page__content">
        <section className="quick-chat-page__hero" aria-labelledby="quick-chat-hero-title">
          <div className="quick-chat-page__hero-glow" aria-hidden />
          <div className="quick-chat-page__hero-icon-wrap">
            <QuickChatIcon size={28} />
          </div>
          <h1 id="quick-chat-hero-title" className="quick-chat-page__hero-title">
            گفت‌وگوی سریع
          </h1>
          <p className="quick-chat-page__hero-lead">
            {QUICK_CHAT_HERO_LEAD}
          </p>
        </section>

        {error && (
          <div className="quick-chat-page__error" role="alert">
            {error}
          </div>
        )}

        <section className="quick-chat-page__toggle-card" aria-labelledby="quick-chat-toggle-title">
          <div className="quick-chat-page__toggle-main">
            <div className="quick-chat-page__toggle-text">
              <h2 id="quick-chat-toggle-title" className="quick-chat-page__toggle-title">
                وضعیت سرویس
              </h2>
              <p className="quick-chat-page__toggle-desc">
                {loading
                  ? "در حال بارگذاری..."
                  : enabled
                    ? QUICK_CHAT_STATUS_ENABLED_DESC
                    : QUICK_CHAT_STATUS_DISABLED_DESC}
              </p>
            </div>
            <span
              className={`quick-chat-page__status-pill ${enabled ? "is-on" : "is-off"} ${loading ? "is-loading" : ""}`}
            >
              {loading ? "..." : enabled ? "فعال" : "غیرفعال"}
            </span>
          </div>

          <div className="quick-chat-page__toggle-row">
            <button
              type="button"
              className={`quick-chat-page__switch ${enabled ? "is-on" : ""}`}
              onClick={handleToggle}
              disabled={loading || saving}
              aria-pressed={enabled}
              aria-label={enabled ? "غیرفعال کردن گفت‌وگوی سریع" : "فعال کردن گفت‌وگوی سریع"}
            >
              <span className="quick-chat-page__switch-thumb" />
            </button>
            <span className="quick-chat-page__switch-label">
              {saving ? "در حال ذخیره..." : enabled ? "روشن" : "خاموش"}
            </span>
            {saving && <span className="quick-chat-page__switch-spinner" aria-hidden />}
          </div>
        </section>

        <section className="quick-chat-page__steps" aria-labelledby="quick-chat-steps-title">
          <h2 id="quick-chat-steps-title" className="quick-chat-page__section-title">
            چطور کار می‌کند؟
          </h2>
          <ol className="quick-chat-page__steps-list">
            {QUICK_CHAT_HOW_IT_WORKS.map((item) => (
              <li key={item.step} className="quick-chat-page__step">
                <span className="quick-chat-page__step-badge">{item.step}</span>
                <div className="quick-chat-page__step-body">
                  <h3 className="quick-chat-page__step-title">{item.title}</h3>
                  <p className="quick-chat-page__step-text">{item.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="quick-chat-page__note" aria-label="نکات مهم">
          <div className="quick-chat-page__note-icon" aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 16v-4M12 8h.01" />
            </svg>
          </div>
          <p className="quick-chat-page__note-text">
            {QUICK_CHAT_NOTE}
          </p>
        </section>
      </main>
    </div>
  );
}
