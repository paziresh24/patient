/**
 * قوانین انتشار عکس در استوری + تأیید ماهانه (per-user در localStorage)
 */

export const STORY_PHOTO_RULES_TTL_MS = 30 * 24 * 60 * 60 * 1000; // ~۱ ماه
const STORAGE_PREFIX = "hami.storyPhotoRulesAck.v1.";

/** @typedef {{ id: string, title: string, body: string }} StoryPhotoRule */

/** @type {StoryPhotoRule[]} */
export const STORY_PHOTO_RULES = [
  {
    id: "others-face",
    title: "چهرهٔ دیگران",
    body:
      "نمی‌توانید عکس چهرهٔ واقعی شخص دیگری را منتشر کنید؛ مگر اینکه تصویر چهرهٔ واقعی نباشد (مثلاً تصویرسازی، کاراکتر یا چهرهٔ غیرواقعی).",
  },
  {
    id: "lawful",
    title: "رعایت قوانین",
    body:
      "عکس‌هایی که منتشر می‌کنید نباید ناقض هیچ قانون یا مقررهٔ جاری باشند.",
  },
  {
    id: "rights",
    title: "مالکیت و اجازه",
    body:
      "فقط عکس‌هایی را بگذارید که خودتان گرفته‌اید یا اجازهٔ انتشار آن‌ها را دارید؛ از محتوای دارای حق‌نشر دیگران بدون مجوز استفاده نکنید.",
  },
  {
    id: "privacy-medical",
    title: "حریم خصوصی و مدارک",
    body:
      "مدارک پزشکی، هویت یا اطلاعات خصوصی دیگران را بدون رضایت صریح آن‌ها منتشر نکنید.",
  },
  {
    id: "safe-content",
    title: "محتوای امن",
    body:
      "تصاویر خشونت‌آمیز، مستهجن، نفرت‌پراکنانه یا گمراه‌کننده مجاز نیست.",
  },
];

function storageKey(userRemoteId) {
  const uid = userRemoteId != null && userRemoteId !== "" ? String(userRemoteId) : "anon";
  return `${STORAGE_PREFIX}${uid}`;
}

/**
 * @param {string|number|null|undefined} userRemoteId
 * @returns {boolean} true اگر باید دوباره قوانین را تأیید کند
 */
export function needsStoryPhotoRulesAck(userRemoteId) {
  try {
    const raw = localStorage.getItem(storageKey(userRemoteId));
    if (!raw) return true;
    const parsed = JSON.parse(raw);
    const at = Number(parsed?.acknowledgedAt);
    if (!Number.isFinite(at) || at <= 0) return true;
    return Date.now() - at >= STORY_PHOTO_RULES_TTL_MS;
  } catch {
    return true;
  }
}

/**
 * @param {string|number|null|undefined} userRemoteId
 */
export function markStoryPhotoRulesAcked(userRemoteId) {
  try {
    localStorage.setItem(
      storageKey(userRemoteId),
      JSON.stringify({ acknowledgedAt: Date.now(), version: 1 })
    );
  } catch {
    // ignore quota / private mode
  }
}
