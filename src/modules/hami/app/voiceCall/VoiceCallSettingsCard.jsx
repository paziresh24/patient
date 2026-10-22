/**
 * تنظیم پزشک: بیمار بتواند تماس بگیرد یا نه.
 * اگر سرویس تنظیمات تماس نبود، کارت دیده نمی‌شود.
 */

import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { getVoiceCallSettings, updateVoiceCallSettings } from "../api/voiceCall";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import { SettingsCard, SwitchRow } from "../components/settings/SettingsShell";
import { toUserMessage } from "../utils/userMessage";

export default function VoiceCallSettingsCard() {
  const [value, setValue] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getVoiceCallSettings().then((s) => {
      if (!cancelled && s) setValue(s.patientCanCall);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (value == null) return null;

  const toggle = async () => {
    const next = !value;
    setValue(next);
    setSaving(true);
    try {
      const saved = await updateVoiceCallSettings({ patientCanCall: next });
      setValue(saved.patientCanCall);
      showSuccessToast("ذخیره شد.");
    } catch (err) {
      setValue(!next);
      showErrorToast(toUserMessage(err?.message, "ذخیره نشد."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsCard title="تماس صوتی" desc="تماس‌ها برای پیگیری کیفیت ضبط می‌شوند.">
      <SwitchRow
        icon={Phone}
        iconColor="bg-green-500"
        title="بیمار بتواند تماس بگیرد"
        desc="اگر خاموش باشد، فقط شما می‌توانید تماس بگیرید."
        label="بیمار بتواند تماس بگیرد"
        checked={!!value}
        disabled={saving}
        onChange={toggle}
      />
    </SettingsCard>
  );
}
