import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getNotificationSettings,
  updateNotificationSettings,
} from "../api/notificationSettings";
import {
  getPushNotificationStatus,
  enablePushNotificationsFull,
  disablePushNotificationsFull,
  isPushNotificationsSupported,
} from "../utils/pushNotificationSettings";
import { showErrorToast, showSuccessToast, showWarningToast } from "../utils/notifications";
import NotificationPermissionGuideModal from "./NotificationPermissionGuideModal";
import "./NotificationSettingsPage.css";
import { toUserMessage } from "../utils/userMessage";

export default function NotificationSettingsPage() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [pushLoading, setPushLoading] = useState(true);
  const [pushSaving, setPushSaving] = useState(false);
  const [pushSupported, setPushSupported] = useState(true);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushPermission, setPushPermission] = useState("default");

  const [smsLoading, setSmsLoading] = useState(true);
  const [smsSaving, setSmsSaving] = useState(false);
  const [smsEnabled, setSmsEnabled] = useState(true);

  const [guideOpen, setGuideOpen] = useState(false);
  const [guideVariant, setGuideVariant] = useState("before-prompt");
  const [guideConfirming, setGuideConfirming] = useState(false);

  const loadPushStatus = useCallback(async () => {
    setPushLoading(true);
    try {
      const supported = isPushNotificationsSupported();
      setPushSupported(supported);
      if (!supported) {
        setPushEnabled(false);
        setPushPermission("unsupported");
        return;
      }
      const status = await getPushNotificationStatus();
      setPushEnabled(!!status.enabled);
      setPushPermission(status.permission);
    } catch {
      setPushEnabled(false);
    } finally {
      setPushLoading(false);
    }
  }, []);

  const loadSmsSettings = useCallback(async () => {
    setSmsLoading(true);
    try {
      const data = await getNotificationSettings();
      setSmsEnabled(!!data.smsNotificationsEnabled);
    } catch (e) {
      setError(toUserMessage(e?.message, "خطا در بارگذاری تنظیمات"));
    } finally {
      setSmsLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    await Promise.all([loadPushStatus(), loadSmsSettings()]);
    setLoading(false);
  }, [loadPushStatus, loadSmsSettings]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handlePushToggle = async () => {
    if (pushLoading || pushSaving) return;

    if (!pushSupported) {
      showWarningToast("دستگاه شما از اعلان درون‌برنامه‌ای پشتیبانی نمی‌کند.");
      return;
    }

    if (pushEnabled) {
      setPushSaving(true);
      try {
        await disablePushNotificationsFull();
        await loadPushStatus();
        showSuccessToast("اعلان درون‌برنامه‌ای غیرفعال شد.");
      } catch (e) {
        showErrorToast(toUserMessage(e?.message, "خطا در غیرفعال‌سازی اعلان درون‌برنامه‌ای"));
      } finally {
        setPushSaving(false);
      }
      return;
    }

    if (pushPermission === "denied") {
      setGuideVariant("blocked");
      setGuideOpen(true);
      return;
    }

    setGuideVariant("before-prompt");
    setGuideOpen(true);
  };

  const handleConfirmEnablePush = async () => {
    if (guideConfirming) return;
    setGuideConfirming(true);
    try {
      const result = await enablePushNotificationsFull();
      if (result === "denied") {
        setGuideVariant("blocked");
        showWarningToast("اجازه اعلان رد شد. راهنمای فعال‌سازی را بخوانید.");
      } else if (result === "unavailable") {
        setGuideOpen(false);
        showWarningToast("اعلان درون‌برنامه‌ای فعلاً روی سرور فعال نیست. کمی بعد دوباره امتحان کنید.");
      } else if (result === "granted") {
        setGuideOpen(false);
        await loadPushStatus();
        showSuccessToast("اعلان درون‌برنامه‌ای فعال شد.");
      } else if (result === "unsupported") {
        setGuideOpen(false);
        showWarningToast("دستگاه شما از اعلان درون‌برنامه‌ای پشتیبانی نمی‌کند.");
      } else {
        setGuideOpen(false);
        showWarningToast("فعال‌سازی اعلان انجام نشد. دوباره تلاش کنید.");
      }
    } finally {
      setGuideConfirming(false);
    }
  };

  const handleSmsToggle = async () => {
    if (smsLoading || smsSaving) return;
    const target = !smsEnabled;
    setSmsSaving(true);
    setError("");
    try {
      const result = await updateNotificationSettings({ smsNotificationsEnabled: target });
      setSmsEnabled(!!result.smsNotificationsEnabled);
      showSuccessToast(
        result.smsNotificationsEnabled
          ? "اطلاع‌رسانی پیامکی فعال شد."
          : "اطلاع‌رسانی پیامکی غیرفعال شد."
      );
    } catch (e) {
      const msg = toUserMessage(e?.message, "خطا در ذخیره تنظیمات");
      setError(msg);
      showErrorToast(msg);
    } finally {
      setSmsSaving(false);
    }
  };

  const pushDesc = (() => {
    if (pushLoading) return "در حال بارگذاری...";
    if (!pushSupported) {
      return "دستگاه یا مرورگر شما امکان نمایش اعلان درون‌برنامه‌ای را ندارد.";
    }
    if (pushEnabled) {
      return "وقتی پیام جدیدی در حامی دریافت کنید، یک اعلان روی گوشی یا مرورگر شما نمایش داده می‌شود. با خاموش کردن، دیگر این اعلان‌ها را نمی‌بینید.";
    }
    if (pushPermission === "denied") {
      return "اجازه نمایش اعلان در مرورگر یا گوشی شما مسدود شده است. برای فعال‌سازی، مراحل راهنما را دنبال کنید.";
    }
    return "با روشن کردن این گزینه، هر بار پیام جدیدی در حامی دریافت کنید، یک اعلان روی گوشی یا مرورگر می‌بینید.";
  })();

  const smsDesc = (() => {
    if (smsLoading) return "در حال بارگذاری...";
    if (smsEnabled) {
      return "در صورت دریافت پیام جدید در حامی، از طریق پیامک مطلع می‌شوید.";
    }
    return "اطلاع‌رسانی پیامکی خاموش است. دیگر پیامک اطلاع‌رسانی دریافت نمی‌کنید.";
  })();

  return (
    <div className="notif-settings-page" dir="rtl">
      <header className="notif-settings-page__topbar">
        <button
          type="button"
          className="notif-settings-page__back"
          aria-label="بازگشت"
          onClick={() => navigate(-1)}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span>بازگشت</span>
        </button>
      </header>

      <main className="notif-settings-page__content">
        <section className="notif-settings-page__hero" aria-labelledby="notif-settings-title">
          <div className="notif-settings-page__hero-glow" aria-hidden />
          <div className="notif-settings-page__hero-icon-wrap" aria-hidden>
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
          </div>
          <h1 id="notif-settings-title" className="notif-settings-page__hero-title">
            تنظیمات اطلاع‌رسانی
          </h1>
          <p className="notif-settings-page__hero-lead">
            نحوه دریافت اعلان برای پیام‌های جدید در حامی را مدیریت کنید.
          </p>
        </section>

        {error && (
          <div className="notif-settings-page__error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="notif-settings-page__loading">
            <span className="notif-settings-page__loading-dot" />
            <span>در حال بارگذاری...</span>
          </div>
        ) : (
          <>
            <section className="notif-settings-page__toggle-card" aria-labelledby="push-toggle-title">
              <div className="notif-settings-page__toggle-main">
                <div className="notif-settings-page__toggle-text">
                  <h2 id="push-toggle-title" className="notif-settings-page__toggle-title">
                    <span>اعلان درون‌برنامه‌ای</span>
                  </h2>
                  <p className="notif-settings-page__toggle-desc">{pushDesc}</p>
                </div>
                <span
                  className={`notif-settings-page__status-pill ${
                    pushLoading ? "is-loading" : pushEnabled ? "is-on" : "is-off"
                  }`}
                >
                  {pushLoading ? "..." : !pushSupported ? "ناموجود" : pushEnabled ? "فعال" : "غیرفعال"}
                </span>
              </div>

              <div className="notif-settings-page__toggle-row">
                <button
                  type="button"
                  className={`notif-settings-page__switch ${pushEnabled ? "is-on" : ""}`}
                  onClick={handlePushToggle}
                  disabled={pushLoading || pushSaving || !pushSupported}
                  aria-pressed={pushEnabled}
                  aria-label={
                    pushEnabled
                      ? "غیرفعال کردن اعلان درون‌برنامه‌ای"
                      : "فعال کردن اعلان درون‌برنامه‌ای"
                  }
                >
                  <span className="notif-settings-page__switch-thumb" />
                </button>
                <span className="notif-settings-page__switch-label">
                  {pushSaving ? "در حال ذخیره..." : pushEnabled ? "روشن" : "خاموش"}
                </span>
                {pushSaving && <span className="notif-settings-page__switch-spinner" aria-hidden />}
              </div>
            </section>

            <section className="notif-settings-page__toggle-card" aria-labelledby="sms-toggle-title">
              <div className="notif-settings-page__toggle-main">
                <div className="notif-settings-page__toggle-text">
                  <h2 id="sms-toggle-title" className="notif-settings-page__toggle-title">
                    اطلاع‌رسانی پیامکی
                  </h2>
                  <p className="notif-settings-page__toggle-desc">{smsDesc}</p>
                </div>
                <span
                  className={`notif-settings-page__status-pill ${
                    smsLoading ? "is-loading" : smsEnabled ? "is-on" : "is-off"
                  }`}
                >
                  {smsLoading ? "..." : smsEnabled ? "فعال" : "غیرفعال"}
                </span>
              </div>

              <div className="notif-settings-page__toggle-row">
                <button
                  type="button"
                  className={`notif-settings-page__switch ${smsEnabled ? "is-on" : ""}`}
                  onClick={handleSmsToggle}
                  disabled={smsLoading || smsSaving}
                  aria-pressed={smsEnabled}
                  aria-label={smsEnabled ? "غیرفعال کردن اطلاع‌رسانی پیامکی" : "فعال کردن اطلاع‌رسانی پیامکی"}
                >
                  <span className="notif-settings-page__switch-thumb" />
                </button>
                <span className="notif-settings-page__switch-label">
                  {smsSaving ? "در حال ذخیره..." : smsEnabled ? "روشن" : "خاموش"}
                </span>
                {smsSaving && <span className="notif-settings-page__switch-spinner" aria-hidden />}
              </div>
            </section>

            <section className="notif-settings-page__note" aria-label="نکات">
              <div className="notif-settings-page__note-icon" aria-hidden>
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4M12 8h.01" />
                </svg>
              </div>
              <p className="notif-settings-page__note-text">
                اعلان درون‌برنامه‌ای و پیامک مستقل از هم هستند. می‌توانید هر کدام را جداگانه روشن یا خاموش کنید.
                اطلاع‌رسانی پیامکی به‌صورت پیش‌فرض روشن است.
              </p>
            </section>
          </>
        )}
      </main>

      <NotificationPermissionGuideModal
        open={guideOpen}
        variant={guideVariant}
        confirming={guideConfirming}
        onClose={() => {
          if (guideConfirming) return;
          setGuideOpen(false);
        }}
        onConfirm={handleConfirmEnablePush}
      />
    </div>
  );
}
