/**
 * Auto-reply settings page: fixed reply at conversation start, reply when not responding.
 * دستیار هوشمند has moved to its own page/menu item (SmartAssistantSettingsPage).
 */

import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { getAutoReplySettings, updateAutoReplySettings } from "../api/autoReply";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import "./AutoReplySettingsPage.css";
import ExternalReferralNotice from "./ExternalReferralNotice";
import { toUserMessage } from "../utils/userMessage";

export default function AutoReplySettingsPage() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [extRefKey, setExtRefKey] = useState(0);
  const [error, setError] = useState(null);

  // فقط برای نمایش هشدار تداخل؛ اینجا تغییر نمی‌کند (تنظیمش در صفحه‌ی دستیار هوشمند است)
  const [smartIntakeEnabled, setSmartIntakeEnabled] = useState(false);

  const [conversationStartEnabled, setConversationStartEnabled] = useState(false);
  const [conversationStartMessage, setConversationStartMessage] = useState("");
  const [noResponseEnabled, setNoResponseEnabled] = useState(false);
  const [noResponseMinutes, setNoResponseMinutes] = useState("");
  const [noResponseMessage, setNoResponseMessage] = useState("");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAutoReplySettings();
      setSmartIntakeEnabled(!!data.smart_intake_enabled);
      setConversationStartEnabled(!!data.conversation_start_enabled);
      setConversationStartMessage(data.conversation_start_message ?? "");
      setNoResponseEnabled(!!data.no_response_enabled);
      setNoResponseMinutes(
        data.no_response_minutes != null ? String(data.no_response_minutes) : ""
      );
      setNoResponseMessage(data.no_response_message ?? "");
    } catch (e) {
      if (e?.status === 403) {
        navigate("/chats", { replace: true });
        return;
      }
      setError(toUserMessage(e?.message, "خطا در بارگذاری تنظیمات"));
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    if (!smartIntakeEnabled && conversationStartEnabled && !conversationStartMessage.trim()) {
      showErrorToast("برای پاسخ در شروع گفتگو متن پیام را وارد کنید.");
      return;
    }

    if (noResponseEnabled) {
      const n = parseInt(noResponseMinutes, 10);
      if (isNaN(n) || n < 1) {
        showErrorToast("بازه زمانی را انتخاب کنید.");
        return;
      }
      if (!noResponseMessage.trim()) {
        showErrorToast("برای پاسخ در صورت عدم پاسخگویی متن پیام را وارد کنید.");
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      await updateAutoReplySettings({
        conversation_start_enabled: smartIntakeEnabled ? false : conversationStartEnabled,
        conversation_start_message:
          smartIntakeEnabled || !conversationStartEnabled
            ? null
            : conversationStartMessage.trim(),
        no_response_enabled: noResponseEnabled,
        no_response_minutes: noResponseEnabled ? parseInt(noResponseMinutes, 10) : null,
        no_response_message: noResponseEnabled ? noResponseMessage.trim() : null,
      });
      setExtRefKey((k) => k + 1);
      showSuccessToast("تنظیمات ذخیره شد.");
    } catch (e) {
      if (e?.status === 403) {
        navigate("/chats", { replace: true });
        return;
      }
      showErrorToast(toUserMessage(e?.message, "خطا در ذخیره"));
    } finally {
      setSaving(false);
    }
  };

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

  const startSectionDisabled = smartIntakeEnabled;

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
              <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h1 className="auto-reply-page__hero-title">پاسخ اتوماتیک</h1>
          <p className="auto-reply-page__hero-lead">
            پاسخ ثابت شروع گفتگو، یا پیام هنگام عدم حضور را در یک نگاه تنظیم کنید.
          </p>
        </div>

        <ExternalReferralNotice refreshKey={extRefKey} />

        <section
          className={`auto-reply-page__section auto-reply-page__section--card${
            startSectionDisabled ? " is-disabled" : ""
          }`}
        >
          <h2 className="auto-reply-page__section-title">پاسخ ثابت در شروع گفتگو</h2>
          <p className="auto-reply-page__section-desc">
            با ساخت گفتگو (و پس از اختصاص به شما)، این متن ثابت به کاربر ارسال می‌شود.
          </p>
          {startSectionDisabled && (
            <div className="auto-reply-page__mutex-notice" role="status">
              دستیار هوشمند فعال است؛ پاسخ ثابت شروع گفتگو غیرفعال می‌ماند تا تداخل ایجاد نشود.
            </div>
          )}
          <label className="auto-reply-page__checkbox">
            <input
              type="checkbox"
              checked={conversationStartEnabled && !smartIntakeEnabled}
              disabled={startSectionDisabled}
              onChange={(e) => setConversationStartEnabled(e.target.checked)}
            />
            <span>فعال</span>
          </label>
          {conversationStartEnabled && !smartIntakeEnabled && (
            <>
              <div className="auto-reply-page__guide" role="status" aria-label="راهنما">
                <span className="auto-reply-page__guide-icon" aria-hidden>
                  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" fill="currentColor"/></svg>
                </span>
                <p className="auto-reply-page__guide-text">
                  در این بخش می‌توانید خود را معرفی کنید و سوالات ضروری برای شروع گفتگو را از کاربر بپرسید.
                </p>
              </div>
              <textarea
                className="auto-reply-page__textarea"
                value={conversationStartMessage}
                onChange={(e) => setConversationStartMessage(e.target.value)}
                placeholder="متن پاسخ در شروع گفتگو"
                rows={4}
              />
            </>
          )}
        </section>

        <section className="auto-reply-page__section auto-reply-page__section--card">
          <h2 className="auto-reply-page__section-title">پاسخ در صورت عدم پاسخگویی</h2>
          <p className="auto-reply-page__section-desc">
            اگر کاربر پیام فرستاده و بعد از زمان مشخصی پاسخی از شما دریافت نکند، این متن ارسال می‌شود. ممکن است این پیام با یک تا دو دقیقه تأخیر به گفتگو اضافه شود.
          </p>
          <label className="auto-reply-page__checkbox">
            <input
              type="checkbox"
              checked={noResponseEnabled}
              onChange={(e) => setNoResponseEnabled(e.target.checked)}
            />
            <span>فعال</span>
          </label>
          {noResponseEnabled && (
            <>
              <div className="auto-reply-page__guide" role="status" aria-label="راهنما">
                <span className="auto-reply-page__guide-icon" aria-hidden>
                  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" fill="currentColor"/></svg>
                </span>
                <p className="auto-reply-page__guide-text">
                  در این بخش می‌توانید توضیحی در مورد دلیل عدم پاسخگویی خود ارائه دهید، کاربر را به صبوری دعوت کنید یا راه‌هایی برای ارتباط در این شرایط پیشنهاد دهید.
                </p>
              </div>
              <div className="auto-reply-page__minutes-wrap">
                <label className="auto-reply-page__minutes-label" htmlFor="auto-reply-minutes">
                  ارسال پیام بعد از
                </label>
                <div className="auto-reply-page__minutes-select-wrap">
                  <span className="auto-reply-page__minutes-icon" aria-hidden>
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z" fill="currentColor"/></svg>
                  </span>
                  <select
                    id="auto-reply-minutes"
                    className="auto-reply-page__minutes-input"
                    value={noResponseMinutes}
                    onChange={(e) => setNoResponseMinutes(e.target.value)}
                  >
                    <option value="">بازه زمانی را انتخاب کنید</option>
                    <option value="10">۱۰ دقیقه</option>
                    <option value="30">۳۰ دقیقه</option>
                    <option value="60">۱ ساعت</option>
                    <option value="120">۲ ساعت</option>
                    <option value="300">۵ ساعت</option>
                    <option value="1440">۲۴ ساعت</option>
                  </select>
                </div>
              </div>
              <textarea
                className="auto-reply-page__textarea"
                value={noResponseMessage}
                onChange={(e) => setNoResponseMessage(e.target.value)}
                placeholder="متن پاسخ در صورت عدم پاسخگویی"
                rows={4}
              />
            </>
          )}
        </section>

        <div className="auto-reply-page__actions">
          <button
            type="button"
            className="auto-reply-page__save-btn"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? "در حال ذخیره..." : "ذخیره پاسخ‌های اتوماتیک"}
          </button>
        </div>
      </div>
    </div>
  );
}
