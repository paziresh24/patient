/**
 * انتقال گفتگو به شخص دیگر — شماره موبایل گیرنده را می‌گیرد و بعد از تأیید، گفتگو را منتقل می‌کند.
 */

import { useState } from "react";
import TextField from "@/common/components/atom/textField";
import { requestTransferCode, transferTicket } from "../api/ticketTransfer";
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
          await transferTicket(ticketId, { mobile: clean, toBookedPatient });
          setMobile("");
          onDone?.();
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
      setError(err?.message || "انتقال گفتگو انجام نشد.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppSheetModal
      open={open}
      onClose={handleClose}
      header={
        <ViolationModalHeader
          tone="block"
          title={toBookedPatient ? "انتقال گفتگو به بیمار" : "انتقال گفتگو به شخص دیگر"}
          subtitle={challenge ? "کد پیامکی را وارد کنید" : "شماره موبایل گیرنده"}
          onClose={handleClose}
        />
      }
      footer={
        <ViolationModalActions
          onCancel={handleClose}
          cancelLabel="انصراف"
          submitLabel={challenge ? "انتقال گفتگو" : "ارسال کد تأیید"}
          submitting={saving}
          submitType="submit"
          formId="transfer-chat-form"
        />
      }
    >
      <form id="transfer-chat-form" className="flex flex-col gap-3" onSubmit={handleSubmit}>
        <section className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <TextField
            label={toBookedPatient ? "شماره موبایل بیمار" : "شماره موبایل گیرنده"}
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            readOnly={toBookedPatient}
            value={toBookedPatient ? bookedPatientMobile : mobile}
            onChange={(e) => {
              setMobile(e.currentTarget.value);
              if (error) setError("");
            }}
            inputMode="numeric"
            dir={toBookedPatient ? "rtl" : "ltr"}
            disabled={saving || !!challenge}
            autoFocus
          />
          {challenge && (
            <TextField
              label="کد تأیید"
              helperText={toBookedPatient ? "کدی که به موبایل بیمار پیامک شد. آن را از خودش بگیرید." : "کدی که به موبایل گیرنده پیامک شد. آن را از خودش بگیرید."}
              placeholder="۶ رقم"
              value={code}
              onChange={(e) => {
                setCode(e.currentTarget.value);
                if (error) setError("");
              }}
              inputMode="numeric"
              dir="ltr"
              disabled={saving}
              autoFocus
              classNameWrapper="mt-3"
            />
          )}
        </section>
        <section className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <p className="m-0 text-[0.76rem] leading-[1.45] text-slate-500">
            همه پیام‌ها و فایل‌های این گفتگو به گیرنده می‌رسد و نام گوینده‌ی هر پیام می‌ماند.
          </p>
          <p className="m-0 text-[0.76rem] leading-[1.45] text-slate-500">
            بعد از انتقال، شما دیگر به این گفتگو دسترسی ندارید. انتقال فقط یک بار ممکن است و برگشت ندارد.
          </p>
        </section>
        {error && (
          <p className="m-0 rounded-xl border border-red-700/15 bg-red-50 px-3 py-2.5 text-[0.85rem] text-red-700" role="alert">
            {error}
          </p>
        )}
      </form>
    </AppSheetModal>
  );
}
