/**
 * Auto-reply settings page: fixed reply at conversation start, reply when not responding.
 * دستیار هوشمند has moved to its own page/menu item (SmartAssistantSettingsPage).
 */

import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, MessageSquareText } from "lucide-react";
import { getAutoReplySettings, updateAutoReplySettings } from "../api/autoReply";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import {
  SettingsPage,
  SettingsCard,
  SwitchRow,
  Note,
  TextArea,
  Select,
  ActionButton,
  SettingsLoading,
} from "./settings/SettingsShell";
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

  const pageProps = {
    title: "پاسخ اتوماتیک",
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

  const startSectionDisabled = smartIntakeEnabled;

  return (
    <SettingsPage {...pageProps}>
      {error && (
        <Note tone="error" role="alert">
          {error}
        </Note>
      )}

      <p className="px-1 text-[13px] leading-[22px] text-[#767c86]">
        پاسخ ثابت شروع گفتگو، یا پیام هنگام عدم حضور را در یک نگاه تنظیم کنید.
      </p>

      <ExternalReferralNotice refreshKey={extRefKey} />

      <SettingsCard
        title="پاسخ ثابت در شروع گفتگو"
        desc="با ساخت گفتگو (و پس از اختصاص به شما)، این متن ثابت به کاربر ارسال می‌شود."
        className={startSectionDisabled ? "opacity-60" : undefined}
      >
        {startSectionDisabled && (
          <Note tone="warn" role="status">
            دستیار هوشمند فعال است؛ پاسخ ثابت شروع گفتگو غیرفعال می‌ماند تا تداخل ایجاد نشود.
          </Note>
        )}
        <SwitchRow
          icon={MessageSquareText}
          iconColor="bg-sky-500"
          title="فعال"
          checked={conversationStartEnabled && !smartIntakeEnabled}
          disabled={startSectionDisabled}
          onChange={setConversationStartEnabled}
        />
        {conversationStartEnabled && !smartIntakeEnabled && (
          <>
            <Note role="status" aria-label="راهنما">
              در این بخش می‌توانید خود را معرفی کنید و سوالات ضروری برای شروع گفتگو را از کاربر بپرسید.
            </Note>
            <TextArea
              value={conversationStartMessage}
              onChange={(e) => setConversationStartMessage(e.target.value)}
              placeholder="متن پاسخ در شروع گفتگو"
              rows={4}
            />
          </>
        )}
      </SettingsCard>

      <SettingsCard
        title="پاسخ در صورت عدم پاسخگویی"
        desc="اگر کاربر پیام فرستاده و بعد از زمان مشخصی پاسخی از شما دریافت نکند، این متن ارسال می‌شود. ممکن است این پیام با یک تا دو دقیقه تأخیر به گفتگو اضافه شود."
      >
        <SwitchRow icon={Clock} iconColor="bg-amber-500" title="فعال" checked={noResponseEnabled} onChange={setNoResponseEnabled} />
        {noResponseEnabled && (
          <>
            <Note role="status" aria-label="راهنما">
              در این بخش می‌توانید توضیحی در مورد دلیل عدم پاسخگویی خود ارائه دهید، کاربر را به صبوری دعوت کنید یا راه‌هایی برای ارتباط در این شرایط پیشنهاد دهید.
            </Note>
            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-[#222]" htmlFor="auto-reply-minutes">
                ارسال پیام بعد از
              </label>
              <Select
                id="auto-reply-minutes"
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
              </Select>
            </div>
            <TextArea
              value={noResponseMessage}
              onChange={(e) => setNoResponseMessage(e.target.value)}
              placeholder="متن پاسخ در صورت عدم پاسخگویی"
              rows={4}
            />
          </>
        )}
      </SettingsCard>

      <ActionButton onClick={handleSave} disabled={saving}>
        {saving ? "در حال ذخیره..." : "ذخیره پاسخ‌های اتوماتیک"}
      </ActionButton>
    </SettingsPage>
  );
}
