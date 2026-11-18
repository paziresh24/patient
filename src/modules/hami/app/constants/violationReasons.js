export const VIOLATION_REASONS = [
  {
    id: "abuse",
    label: "گفتار توهین‌آمیز یا آزاردهنده",
    reportCode: "abuse",
    blockCode: "abusive_language",
  },
  {
    id: "spam",
    label: "اسپم، تبلیغات یا لینک مشکوک",
    reportCode: "spam",
    blockCode: "spam_or_advertising",
  },
  {
    id: "privacy",
    label: "نقض حریم خصوصی یا انتشار اطلاعات حساس",
    reportCode: "privacy",
    blockCode: "harassment_or_threat",
  },
  {
    id: "payment_request",
    label: "درخواست پرداخت وجه یا دریافت پول خارج از روال",
    reportCode: "payment_request",
    blockCode: "payment_request",
  },
  {
    id: "illegal_request",
    label: "درخواست غیرقانونی (داروی مشکوک، سقط و ...)",
    reportCode: "illegal_request",
    blockCode: "illegal_request",
  },
  {
    id: "misinformation",
    label: "اطلاعات نادرست، گمراه‌کننده یا خطرناک",
    reportCode: "misinformation",
    blockCode: "off_topic_repeated",
  },
];

const BY_ID = new Map(VIOLATION_REASONS.map((reason) => [reason.id, reason]));
const BY_REPORT_CODE = new Map(VIOLATION_REASONS.map((reason) => [reason.reportCode, reason]));
const BY_BLOCK_CODE = new Map(VIOLATION_REASONS.map((reason) => [reason.blockCode, reason]));

const LEGACY_BLOCK_LABELS = {
  other: "سایر",
};

export function getViolationReasonById(id) {
  return BY_ID.get(id) ?? null;
}

export function getViolationReasonByReportCode(code) {
  return BY_REPORT_CODE.get(code) ?? null;
}

export function getViolationReasonByBlockCode(code) {
  return BY_BLOCK_CODE.get(code) ?? null;
}

export function getViolationLabelByBlockCode(code) {
  return BY_BLOCK_CODE.get(code)?.label ?? LEGACY_BLOCK_LABELS[code] ?? code;
}
