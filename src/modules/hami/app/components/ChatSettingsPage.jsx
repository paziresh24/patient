import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAutoReplySettings, updateClinicalCopilotEnabled } from "../api/autoReply";
import { getQuickChatStatus, updateQuickChatStatus } from "../api/quickChat";
import { showErrorToast } from "../utils/notifications";
import { CornerDownLeft, Sparkles, Zap } from "lucide-react";
import { SettingsPage, SettingsCard, SwitchRow } from "./settings/SettingsShell";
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
    <SettingsPage
      title="تنظیمات گفتگو"
      onBack={() => navigate(-1)}
      className="quick-chat-page"
      as="main"
    >
      <SettingsCard>
        <SwitchRow
          icon={CornerDownLeft}
          iconColor="bg-green-500"
          title="ارسال با Enter"
          desc="با زدن Enter پیام فرستاده می‌شود. برای خط تازه Shift+Enter."
          checked={sendOnEnter}
          onChange={toggleEnter}
        />
        {copilot !== null && (
          <SwitchRow
            icon={Sparkles}
            iconColor="bg-violet-500"
            title="دستیار بالینی"
            desc="پیشنهاد پاسخ هوشمند کنار پاسخ‌های سریع شما."
            checked={copilot}
            disabled={saving}
            onChange={toggleCopilot}
          />
        )}
        {quickChat !== null && (
          <SwitchRow
            icon={Zap}
            iconColor="bg-amber-500"
            title="گفت‌وگوی سریع"
            desc="با روشن بودن، دیگر کاربران حامی شما را در جستجو پیدا می‌کنند و بدون مرحله‌ی اضافه گفتگو را شروع می‌کنند."
            checked={quickChat}
            disabled={savingQuickChat}
            onChange={toggleQuickChat}
          />
        )}
      </SettingsCard>
    </SettingsPage>
  );
}
