import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAutoReplySettings, updateClinicalCopilotEnabled } from "../api/autoReply";
import { getQuickChatStatus, updateQuickChatStatus } from "../api/quickChat";
import { showErrorToast } from "../utils/notifications";
import "./QuickChatSettingsPage.css";
import "./ChatSettingsPage.css";
import { toUserMessage } from "../utils/userMessage";

const SEND_ON_ENTER_KEY = "hami_send_on_enter";

function readSendOnEnter() {
  try {
    const v = localStorage.getItem(SEND_ON_ENTER_KEY);
    return v === null ? true : v === "true";
  } catch {
    return true;
  }
}

/** تنظیمات گفتگو: چیزهایی که برای همه‌ی گفتگوها یکی است */
export default function ChatSettingsPage() {
  const navigate = useNavigate();
  const [sendOnEnter, setSendOnEnter] = useState(readSendOnEnter);
  const [copilot, setCopilot] = useState(null);
  const [saving, setSaving] = useState(false);
  const [quickChat, setQuickChat] = useState(null);
  const [savingQuickChat, setSavingQuickChat] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getAutoReplySettings()
      .then((d) => {
        if (!cancelled && d && "clinical_copilot_enabled" in d) setCopilot(d.clinical_copilot_enabled !== false);
      })
      .catch(() => {});
    getQuickChatStatus()
      .then((d) => {
        if (!cancelled) setQuickChat(!!d.status);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleEnter = () => {
    const next = !sendOnEnter;
    setSendOnEnter(next);
    try {
      localStorage.setItem(SEND_ON_ENTER_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const toggleCopilot = async () => {
    if (saving || copilot === null) return;
    const next = !copilot;
    setCopilot(next);
    setSaving(true);
    try {
      const saved = await updateClinicalCopilotEnabled(next);
      setCopilot(saved?.clinical_copilot_enabled !== false);
    } catch (e) {
      setCopilot(!next);
      showErrorToast(toUserMessage(e?.message, "ذخیره نشد."));
    } finally {
      setSaving(false);
    }
  };

  const toggleQuickChat = async () => {
    if (savingQuickChat || quickChat === null) return;
    const next = !quickChat;
    setQuickChat(next);
    setSavingQuickChat(true);
    try {
      const saved = await updateQuickChatStatus(next);
      setQuickChat(!!saved.status);
    } catch (e) {
      setQuickChat(!next);
      showErrorToast(toUserMessage(e?.message, "ذخیره نشد."));
    } finally {
      setSavingQuickChat(false);
    }
  };

  return (
    <div className="quick-chat-page" dir="rtl">
      <header className="quick-chat-page__topbar">
        <button type="button" className="quick-chat-page__back" aria-label="بازگشت" onClick={() => navigate(-1)}>
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span>بازگشت</span>
        </button>
      </header>
      <main className="quick-chat-page__content">
        <h1 className="chat-settings__title">تنظیمات گفتگو</h1>
        <div className="chat-settings__card">
          <button type="button" className="chat-settings__row" onClick={toggleEnter} aria-pressed={sendOnEnter}>
            <span className="chat-settings__text">
              <b>ارسال با Enter</b>
              <small>با زدن Enter پیام فرستاده می‌شود. برای خط تازه Shift+Enter.</small>
            </span>
            <span className={`chat-settings__switch${sendOnEnter ? " is-on" : ""}`} aria-hidden />
          </button>
          {copilot !== null && (
            <button type="button" className="chat-settings__row" onClick={toggleCopilot} aria-pressed={copilot} disabled={saving}>
              <span className="chat-settings__text">
                <b>دستیار بالینی</b>
                <small>پیشنهاد پاسخ هوشمند کنار پاسخ‌های سریع شما.</small>
              </span>
              <span className={`chat-settings__switch${copilot ? " is-on" : ""}`} aria-hidden />
            </button>
          )}
          {quickChat !== null && (
            <button
              type="button"
              className="chat-settings__row"
              onClick={toggleQuickChat}
              aria-pressed={quickChat}
              disabled={savingQuickChat}
            >
              <span className="chat-settings__text">
                <b>گفت‌وگوی سریع</b>
                <small>با روشن بودن، دیگر کاربران حامی شما را در جستجو پیدا می‌کنند و بدون مرحله‌ی اضافه گفتگو را شروع می‌کنند.</small>
              </span>
              <span className={`chat-settings__switch${quickChat ? " is-on" : ""}`} aria-hidden />
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
