import { useCallback, useEffect, useState } from "react";
import { Bell, MessageSquare } from "lucide-react";
import InfoIcon from "@/common/components/icons/info";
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
import classNames from "@/common/utils/classNames";
import { SettingsPage, SettingsCard, SwitchRow, Note, SettingsLoading } from "./settings/SettingsShell";
import { toUserMessage } from "../utils/userMessage";

function StatusPill({ loading, on, children }) {
  return (
    <span
      className={classNames(
        "shrink-0 rounded-full px-3 py-0.5 text-[12px] font-semibold",
        !loading && on ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
      )}
    >
      {children}
    </span>
  );
}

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
    <>
      <SettingsPage
        title="تنظیمات اطلاع‌رسانی"
        onBack={() => navigate(-1)}
        className="notif-settings-page"
        as="main"
      >
        <p className="px-1 text-[13px] leading-[22px] text-[#767c86]">
          نحوه دریافت اعلان برای پیام‌های جدید در حامی را مدیریت کنید.
        </p>

        {error && (
          <Note tone="error" role="alert">
            {error}
          </Note>
        )}

        {loading ? (
          <SettingsLoading />
        ) : (
          <>
            <SettingsCard title="اعلان درون‌برنامه‌ای" aria-labelledby="push-toggle-title">
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 text-[12.5px] leading-5 text-[#767c86]">{pushDesc}</p>
                <StatusPill loading={pushLoading} on={pushEnabled}>
                  {pushLoading ? "..." : !pushSupported ? "ناموجود" : pushEnabled ? "فعال" : "غیرفعال"}
                </StatusPill>
              </div>
              <SwitchRow
                icon={Bell}
                iconColor="bg-blue-500"
                title={pushSaving ? "در حال ذخیره..." : pushEnabled ? "روشن" : "خاموش"}
                label={
                  pushEnabled
                    ? "غیرفعال کردن اعلان درون‌برنامه‌ای"
                    : "فعال کردن اعلان درون‌برنامه‌ای"
                }
                checked={pushEnabled}
                saving={pushSaving}
                disabled={pushLoading || pushSaving || !pushSupported}
                onChange={handlePushToggle}
              />
            </SettingsCard>

            <SettingsCard title="اطلاع‌رسانی پیامکی" aria-labelledby="sms-toggle-title">
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 text-[12.5px] leading-5 text-[#767c86]">{smsDesc}</p>
                <StatusPill loading={smsLoading} on={smsEnabled}>
                  {smsLoading ? "..." : smsEnabled ? "فعال" : "غیرفعال"}
                </StatusPill>
              </div>
              <SwitchRow
                icon={MessageSquare}
                iconColor="bg-green-500"
                title={smsSaving ? "در حال ذخیره..." : smsEnabled ? "روشن" : "خاموش"}
                label={smsEnabled ? "غیرفعال کردن اطلاع‌رسانی پیامکی" : "فعال کردن اطلاع‌رسانی پیامکی"}
                checked={smsEnabled}
                saving={smsSaving}
                disabled={smsLoading || smsSaving}
                onChange={handleSmsToggle}
              />
            </SettingsCard>

            <Note aria-label="نکات" className="flex items-start gap-2">
              <span className="mt-0.5 shrink-0 text-primary" aria-hidden>
                <InfoIcon className="h-5 w-5" />
              </span>
              <p>
                اعلان درون‌برنامه‌ای و پیامک مستقل از هم هستند. می‌توانید هر کدام را جداگانه روشن یا خاموش کنید.
                اطلاع‌رسانی پیامکی به‌صورت پیش‌فرض روشن است.
              </p>
            </Note>
          </>
        )}
      </SettingsPage>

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
    </>
  );
}
