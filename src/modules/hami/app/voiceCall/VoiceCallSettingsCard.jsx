/**
 * تنظیم پزشک: بیمار بتواند تماس بگیرد یا نه.
 * اگر سرویس تنظیمات تماس نبود، کارت دیده نمی‌شود.
 */

import { useEffect, useState } from "react";
import { getVoiceCallSettings, updateVoiceCallSettings } from "../api/voiceCall";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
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
    <section className="cl-settings__card">
      <div className="cl-settings__card-head">
        <div>
          <h2>تماس صوتی</h2>
          <p>تماس‌ها برای پیگیری کیفیت ضبط می‌شوند.</p>
        </div>
      </div>
      <div className="cl-settings__switch-row">
        <div className="cl-settings__switch-text">
          <label htmlFor="voice_call_patient_can_call">بیمار بتواند تماس بگیرد</label>
          <p>اگر خاموش باشد، فقط شما می‌توانید تماس بگیرید.</p>
        </div>
        <button
          id="voice_call_patient_can_call"
          type="button"
          role="switch"
          aria-checked={value}
          disabled={saving}
          className={`cl-settings__switch${value ? " is-on" : ""}`}
          onClick={toggle}
        >
          <span className="cl-settings__switch-knob" />
        </button>
      </div>
    </section>
  );
}
