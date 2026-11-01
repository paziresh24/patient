/**
 * Shared Smart Intake playbook templates & topic catalog for settings UI.
 */

export const SMART_INTAKE_TEMPLATES = [
  {
    id: "clinical_intake",
    title: "قبل از ویزیت",
    desc: "جمع‌آوری علائم اولیه بیمار",
    topic_ids: [
      "chief_complaint",
      "duration",
      "severity",
      "medications",
      "allergies",
      "past_history",
    ],
  },
  {
    id: "service_intake",
    title: "مشاوره خدمات",
    desc: "جزئیات درخواست و اولویت",
    topic_ids: [
      "appointment_reason",
      "service_details",
      "urgency",
      "contact_preference",
    ],
  },
  {
    id: "support_intake",
    title: "پشتیبانی",
    desc: "مشکل، زمینه و راه‌های ارتباط",
    topic_ids: ["chief_complaint", "urgency", "previous_treatments", "contact_preference"],
  },
  {
    id: "blank",
    title: "سفارشی ساده",
    desc: "شروع از صفر با موضوعات دلخواه",
    topic_ids: [],
  },
];

export const SMART_INTAKE_TOPICS = [
  { id: "chief_complaint", label: "علت مراجعه / مشکل اصلی" },
  { id: "chief_complaint_duration", label: "مدت مشکل اصلی" },
  { id: "duration", label: "مدت علائم" },
  { id: "severity", label: "شدت" },
  { id: "onset", label: "شروع علائم" },
  { id: "location", label: "محل مشکل" },
  { id: "medications", label: "داروهای مصرفی" },
  { id: "allergies", label: "حساسیت‌ها" },
  { id: "past_history", label: "سابقه پزشکی" },
  { id: "age", label: "سن" },
  { id: "gender", label: "جنسیت" },
  { id: "pregnancy", label: "بارداری" },
  { id: "vitals", label: "علائم حیاتی" },
  { id: "attachments_needed", label: "نیاز به تصویر/فایل" },
  { id: "contact_preference", label: "نحوه ارتباط ترجیحی" },
  { id: "appointment_reason", label: "دلیل نوبت" },
  { id: "service_details", label: "جزئیات خدمت" },
  { id: "urgency", label: "فوریت" },
  { id: "previous_treatments", label: "درمان‌های قبلی" },
  { id: "marital_status", label: "وضعیت تأهل" },
  { id: "other_symptoms", label: "سایر علائم" },
  { id: "associated_symptoms", label: "علائم همراه" },
  { id: "smoking_status", label: "وضعیت مصرف سیگار" },
  { id: "alcohol_consumption", label: "مصرف الکل" },
  { id: "family_history", label: "سابقه خانوادگی" },
  { id: "occupation", label: "شغل" },
];

const SLOT_KEY_WORDS_FA = {
  chief: "اصلی",
  complaint: "شکایت",
  duration: "مدت",
  severity: "شدت",
  onset: "شروع",
  location: "محل",
  medication: "دارو",
  medications: "داروها",
  allergy: "حساسیت",
  allergies: "حساسیت‌ها",
  past: "قبلی",
  history: "سابقه",
  age: "سن",
  gender: "جنسیت",
  sex: "جنسیت",
  pregnancy: "بارداری",
  vitals: "علائم حیاتی",
  marital: "تأهل",
  status: "وضعیت",
  other: "سایر",
  associated: "همراه",
  symptom: "علامت",
  symptoms: "علائم",
  smoking: "سیگار",
  alcohol: "الکل",
  consumption: "مصرف",
  family: "خانوادگی",
  occupation: "شغل",
  pain: "درد",
  notes: "یادداشت‌ها",
  additional: "تکمیلی",
};

/** @param {string} key */
export function labelSlotKeyFa(key) {
  const raw = String(key || "").trim();
  if (!raw) return "سایر اطلاعات";
  const found = SMART_INTAKE_TOPICS.find((t) => t.id === raw || t.id === raw.toLowerCase());
  if (found?.label) return found.label;

  const parts = raw.toLowerCase().split(/_+/).filter(Boolean);
  if (parts.length === 0) return "سایر اطلاعات";
  const translated = parts.map((p) => SLOT_KEY_WORDS_FA[p] || null);
  if (translated.every(Boolean)) return translated.join(" ");
  if (translated.some(Boolean)) return translated.filter(Boolean).join(" ");
  return "سایر اطلاعات";
}

export const DEFAULT_COMPLETION_MESSAGE =
  "پرونده شما را برای پزشک آماده کردم. به محض در دسترس بودن، گفت‌وگو آغاز خواهد شد.";

const OBSOLETE_COMPLETION_MESSAGES = new Set([
  "ممنون از پاسخ‌هایتان. از این به بعد یک انسان پاسخگو خواهد بود.",
  "از این به بعد یک انسان پاسخگو خواهد بود.",
  "لطفاً منتظر بمانید تا پزشک گفت‌وگو را ادامه دهد.",
  "پرونده شما را برای پزشک آماده کردم و به محض در دسترس بودن ایشان، گفت‌وگو را ادامه می‌دهند.",
]);

export function resolveCompletionMessage(raw) {
  const trimmed = raw != null ? String(raw).trim() : "";
  if (!trimmed || OBSOLETE_COMPLETION_MESSAGES.has(trimmed)) {
    return DEFAULT_COMPLETION_MESSAGE;
  }
  if (/انسان\s*پاسخگو/.test(trimmed) || /از این به بعد یک انسان/.test(trimmed)) {
    return DEFAULT_COMPLETION_MESSAGE;
  }
  return trimmed;
}

export function buildDefaultPlaybook(templateId = "blank") {
  const tpl =
    SMART_INTAKE_TEMPLATES.find((t) => t.id === templateId) ||
    SMART_INTAKE_TEMPLATES.find((t) => t.id === "blank") ||
    SMART_INTAKE_TEMPLATES[0];
  return {
    version: 1,
    template_id: tpl.id,
    title: tpl.id === "blank" ? "دستیار هوشمند پزشک" : tpl.title,
    tone: "warm_professional",
    max_questions: 8,
    topic_ids: [...tpl.topic_ids],
    custom_notes: "",
    completion_message: DEFAULT_COMPLETION_MESSAGE,
    language: "fa",
  };
}

export function normalizePlaybook(raw) {
  const base = buildDefaultPlaybook(raw?.template_id || "blank");
  if (!raw || typeof raw !== "object") return base;
  return {
    ...base,
    ...raw,
    version: Number(raw.version) || 1,
    template_id: raw.template_id || base.template_id,
    title: raw.title || base.title || "دستیار هوشمند پزشک",
    tone: raw.tone || base.tone,
    max_questions: Math.min(15, Math.max(1, Number(raw.max_questions) || 8)),
    topic_ids: Array.isArray(raw.topic_ids) ? raw.topic_ids.map(String) : base.topic_ids,
    custom_notes: raw.custom_notes != null ? String(raw.custom_notes) : "",
    completion_message: resolveCompletionMessage(
      raw.completion_message != null ? String(raw.completion_message) : null
    ),
    language: raw.language || "fa",
  };
}
