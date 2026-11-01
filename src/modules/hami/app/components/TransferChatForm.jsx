/**
 * انتقال گفت‌وگو به شخص دیگر — شماره موبایل گیرنده را می‌گیرد و بعد از تأیید، گفت‌وگو را منتقل می‌کند.
 */

import { useState } from "react";
import { SettingsInput, SettingsSection } from "@/common/components/settings/settingsList";
import { requestTransferCode, transferTicket } from "../api/ticketTransfer";
import { openConfirmModal } from "../utils/modals";
import { toPersianDigits } from "../utils/persianDate";
import AppSheetModal from "./AppSheetModal";
import ViolationModalHeader from "./ViolationModalHeader";
import ViolationModalActions from "./ViolationModalActions";

const MOBILE_RE = /^09\d{9}$/;

/** ارقام فارسی و عربی را لاتین می‌کند و فقط عدد نگه می‌دارد */
function normalizeMobile(value) {
  return String(value || "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");
}

export default function TransferChatForm({ open, onClose, ticketId, onDone, bookedPatientMobile = null }) {
  // با شماره‌ی نیمه‌پنهانِ بیمار نوبت: شماره را سرور از پنل برمی‌دارد، نه مرورگر
  const toBookedPatient = Boolean(bookedPatientMobile);
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleClose = () => {
    if (saving) return;
    setMobile("");
    setCode("");
    setChallenge(null);
    setError("");
    onClose?.();
  };

  // بدون کد پیامکی هیچ مرحله‌ی دیگری نیست: پیش از انتقالِ برگشت‌ناپذیر، گیرنده را نام می‌بریم.
  const confirmDirectTransfer = (clean) => {
    const who = toBookedPatient ? `بیمار با شماره‌ی ${toPersianDigits(bookedPatientMobile)}` : `شماره‌ی ${toPersianDigits(clean)}`;
    openConfirmModal({
      title: "انتقال گفت‌وگو",
      children: `این گفت‌وگو به ${who} منتقل می‌شود. بعد از انتقال دیگر به آن دسترسی ندارید و این کار برگشت ندارد.`,
      labels: { confirm: "انتقال گفت‌وگو", cancel: "انصراف" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        setSaving(true);
        setError("");
        try {
          await transferTicket(ticketId, { mobile: clean, toBookedPatient });
          setMobile("");
          onDone?.();
        } catch (err) {
          setError(err?.message || "انتقال گفت‌وگو انجام نشد.");
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = normalizeMobile(mobile);
    if (!toBookedPatient && !MOBILE_RE.test(clean)) {
      setError("شماره موبایل را درست وارد کنید. مثلاً ۰۹۱۲۳۴۵۶۷۸۹");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (!challenge) {
        const r = await requestTransferCode(ticketId, clean, { toBookedPatient });
        if (r?.otp_required === false) {
          confirmDirectTransfer(clean);
        } else {
          setChallenge(r?.challenge || null);
        }
        return;
      }
      await transferTicket(ticketId, { mobile: clean, code: normalizeMobile(code), challenge, toBookedPatient });
      setMobile("");
      setCode("");
      setChallenge(null);
      onDone?.();
    } catch (err) {
      setError(err?.message || "انتقال گفت‌وگو انجام نشد.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppSheetModal
      open={open}
      onClose={handleClose}
      grouped
      header={
        <ViolationModalHeader
          tone="block"
          title={toBookedPatient ? "انتقال گفت‌وگو به بیمار" : "انتقال گفت‌وگو به شخص دیگر"}
          subtitle={challenge ? "کد پیامکی را وارد کنید" : "با تأیید پیامکی"}
          onClose={handleClose}
        />
      }
      footer={
        <ViolationModalActions
          submitLabel={challenge ? "انتقال گفت‌وگو" : "ارسال کد تأیید"}
          submitting={saving}
          submitType="submit"
          formId="transfer-chat-form"
          danger={false}
        />
      }
    >
      <form id="transfer-chat-form" className="flex flex-col gap-3" onSubmit={handleSubmit}>
        <SettingsSection
          title={toBookedPatient ? "شماره موبایل بیمار" : "شماره موبایل گیرنده"}
          footer={`همه پیام‌ها و فایل‌های این گفت‌وگو به گیرنده می‌رسد و نام گوینده‌ی هر پیام می‌ماند. بعد از انتقال، شما دیگر به این گفت‌وگو دسترسی ندارید. انتقال فقط یک بار ممکن است و برگشت ندارد.`}
        >
          <SettingsInput
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            aria-label={toBookedPatient ? "شماره موبایل بیمار" : "شماره موبایل گیرنده"}
            readOnly={toBookedPatient}
            value={toBookedPatient ? bookedPatientMobile : mobile}
            onValueChange={(value) => {
              setMobile(value);
              if (error) setError("");
            }}
            inputMode="numeric"
            disabled={saving || !!challenge}
            autoFocus
          />
        </SettingsSection>
        {challenge && (
          <SettingsSection
            title="کد تأیید"
            footer={toBookedPatient ? "کدی که به موبایل بیمار پیامک شد. آن را از خودش بگیرید." : "کدی که به موبایل گیرنده پیامک شد. آن را از خودش بگیرید."}
          >
            <SettingsInput
              placeholder="۶ رقم"
              aria-label="کد تأیید"
              value={code}
              onValueChange={(value) => {
                setCode(value);
                if (error) setError("");
              }}
              inputMode="numeric"
              disabled={saving}
              autoFocus
            />
          </SettingsSection>
        )}
        {error && (
          <p className="m-0 px-4 text-[13px] leading-5 text-red-500" role="alert">
            {error}
          </p>
        )}
      </form>
    </AppSheetModal>
  );
}
