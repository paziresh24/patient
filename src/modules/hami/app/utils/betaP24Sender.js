/**
 * پیامِ سامانه‌ی پذیرش۲۴ — از ۲۱ مهر ۱۴۰۵ برای همه روشن است. ?beta=p24sender دیگر کاری نمی‌کند.
 * پیامی که هیچ‌کدام از طرف‌های گفت‌وگو ننوشته‌اند و پاسخ خودکاری هم نیست که خودشان تنظیم کرده‌اند،
 * به اسم «پذیرش۲۴» و وسط گفت‌وگو نشان داده می‌شود.
 *
 * تشخیص فقط از داده‌ی سرور: فرستنده‌ی ربات (20144525) و auto_reply_kind.
 * - kind = "system": سرور خودش گفته پیام سامانه است.
 * - kind یکی از انواع پاسخ خودکارِ خودِ طرف گفت‌وگو (conversation_start، no_response، quick_chat_start، smart_intake…).
 * - بدون kind: معلوم نیست و ظاهر قبلی می‌ماند.
 * برگشت: revert همین تغییر.
 */
try {
  if (typeof window !== "undefined") localStorage.removeItem("hami_beta_p24sender");
} catch {
  // دسترسی به حافظه‌ی مرورگر نیست، مهم نیست.
}

export const P24_BOT_SENDER_REMOTE_ID = 20144525;

export const betaP24SenderEnabled = true;

function senderIdOf(msg) {
  if (!msg) return null;
  if (msg.sender_remote_id != null) return Number(msg.sender_remote_id);
  if (msg.user?.remote_id != null) return Number(msg.user.remote_id);
  return null;
}

/**
 * @param {object} msg
 * @param {{ smartIntake?: boolean|null }} [options] نتیجه‌ی تشخیص دستیار هوشمند برای پیام بی‌kind
 * @returns {boolean|null} true=سامانه، false=نه، null=هنوز معلوم نیست
 */
export function isPaziresh24SystemMessage(msg, options = {}) {
  if (!msg || msg.system) return false;
  if (senderIdOf(msg) !== P24_BOT_SENDER_REMOTE_ID) return false;
  const kind = String(msg.auto_reply_kind ?? msg.autoReplyKind ?? "").trim().toLowerCase();
  if (kind !== "system") return false;
  // the server already said «system»: whatever the intake session turns out to be, it ends up as the
  // system frame, so draw it from the first frame (waiting for the session made it jump a second later)
  return true;
}

/**
 * فرم پیش‌پذیرش را خودِ صاحب گفت‌وگو پر کرده ولی سرور ۲۵ ثانیه بعد فرستنده‌اش را ربات می‌کند
 * و نوعش را patient_intake می‌گذارد. این پیام به اسم صاحب گفت‌وگو نشان داده می‌شود.
 */
export function attributePatientIntakeToOwner(messages, ticket) {
  const owner = ticket?.owner;
  if (!Array.isArray(messages) || owner?.remote_id == null) return messages;
  let changed = false;
  const next = messages.map((msg) => {
    const kind = String(msg?.auto_reply_kind ?? msg?.autoReplyKind ?? "").trim().toLowerCase();
    if (kind !== "patient_intake" || senderIdOf(msg) !== P24_BOT_SENDER_REMOTE_ID) return msg;
    changed = true;
    return {
      ...msg,
      sender_remote_id: Number(owner.remote_id),
      user: { ...(msg.user || {}), ...owner },
      owner: true,
      is_current_user_owner: false,
      auto_reply_kind: null,
    };
  });
  return changed ? next : messages;
}
