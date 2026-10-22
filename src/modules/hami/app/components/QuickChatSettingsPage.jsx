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
import classNames from "@/common/utils/classNames";
import { SettingsPage, SettingsCard, SwitchRow, Note } from "./settings/SettingsShell";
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
    <SettingsPage
      title="گفت‌وگوی سریع"
      onBack={() => navigate(-1)}
      className="quick-chat-page"
      as="main"
    >
      <p className="flex items-start gap-2 px-1 text-[13px] leading-[22px] text-[#767c86]">
        <QuickChatIcon size={20} />
        <span>{QUICK_CHAT_HERO_LEAD}</span>
      </p>

      {error && (
        <Note tone="error" role="alert">
          {error}
        </Note>
      )}

      <SettingsCard title="وضعیت سرویس" aria-labelledby="quick-chat-toggle-title">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 text-[12.5px] leading-5 text-[#767c86]">
            {loading
              ? "در حال بارگذاری..."
              : enabled
                ? QUICK_CHAT_STATUS_ENABLED_DESC
                : QUICK_CHAT_STATUS_DISABLED_DESC}
          </p>
          <span
            className={classNames(
              "shrink-0 rounded-full px-3 py-0.5 text-[12px] font-semibold",
              loading ? "bg-slate-100 text-slate-500" : enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
            )}
          >
            {loading ? "..." : enabled ? "فعال" : "غیرفعال"}
          </span>
        </div>
        <SwitchRow
          title={saving ? "در حال ذخیره..." : enabled ? "روشن" : "خاموش"}
          label={enabled ? "غیرفعال کردن گفت‌وگوی سریع" : "فعال کردن گفت‌وگوی سریع"}
          checked={enabled}
          saving={saving}
          disabled={loading || saving}
          onChange={handleToggle}
        />
      </SettingsCard>

      <SettingsCard title="چطور کار می‌کند؟">
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {QUICK_CHAT_HOW_IT_WORKS.map((item) => (
            <li key={item.step} className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[12px] font-semibold text-primary">
                {item.step}
              </span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-medium leading-6 text-[#222]">{item.title}</h3>
                <p className="text-[12.5px] leading-5 text-[#767c86]">{item.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </SettingsCard>

      <Note aria-label="نکات مهم" className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0 text-primary" aria-hidden>
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4M12 8h.01" />
          </svg>
        </span>
        <p>{QUICK_CHAT_NOTE}</p>
      </Note>
    </SettingsPage>
  );
}
