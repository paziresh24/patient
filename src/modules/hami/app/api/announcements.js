import { getApiUrl, isApiSuccessResponse, normalizeApiUserMessage } from "./client";

function throwAnnouncementApiError(res, data, fallbackMessage) {
  const message = normalizeApiUserMessage(data?.message) || fallbackMessage;
  const err = new Error(message);
  err.status = res?.status;
  err.code = data?.code;
  throw err;
}

async function parseAnnouncementResponse(res, fallbackMessage) {
  const data = await res.json().catch(() => ({}));
  if (!isApiSuccessResponse(res, data)) {
    throwAnnouncementApiError(res, data, fallbackMessage);
  }
  return data;
}

/** Published announcements visible to the current viewer, newest first. */
export async function fetchAnnouncements() {
  const res = await fetch(getApiUrl("/announcements"), { credentials: "include" });
  const data = await parseAnnouncementResponse(res, "دریافت اطلاعیه‌ها ناموفق بود.");
  return data.data ?? [];
}

export async function fetchAnnouncementUnreadCount() {
  const res = await fetch(getApiUrl("/announcements/unread-count"), { credentials: "include" });
  const data = await parseAnnouncementResponse(res, "دریافت تعداد نخوانده ناموفق بود.");
  return data.data?.unread ?? 0;
}

export async function markAnnouncementRead(id) {
  await fetch(getApiUrl(`/announcements/${id}/read`), { method: "POST", credentials: "include" });
}

/** زدن/برداشتن ری‌اکشن روی یک اطلاعیه. دوباره زدن همان ایموجی حذفش می‌کند. */
export async function reactToAnnouncement(id, emoji) {
  const res = await fetch(getApiUrl(`/announcements/${id}/react`), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emoji }),
  });
  const data = await parseAnnouncementResponse(res, "ثبت ری‌اکشن ناموفق بود.");
  return data.data ?? null;
}

/** ادمین یا نویسنده‌ی تیم. imageFile اختیاری است. notifyPush یعنی نوتیفیکیشن هم فرستاده شود. */
export async function createAnnouncement({ title, body, audience, imageFile, notifyPush }) {
  const form = new FormData();
  form.append("title", title);
  form.append("body", body);
  form.append("audience", audience);
  form.append("notify_push", notifyPush ? "true" : "false");
  if (imageFile) form.append("image", imageFile);
  const res = await fetch(getApiUrl("/announcements"), {
    method: "POST",
    credentials: "include",
    body: form,
  });
  const data = await parseAnnouncementResponse(res, "ارسال اطلاعیه ناموفق بود.");
  return data.data ?? null;
}

/** Admin only: announcements waiting for approval. */
export async function fetchPendingAnnouncements() {
  const res = await fetch(getApiUrl("/announcements/pending"), { credentials: "include" });
  const data = await parseAnnouncementResponse(res, "دریافت صف تأیید ناموفق بود.");
  return data.data ?? [];
}

export async function approveAnnouncement(id) {
  const res = await fetch(getApiUrl(`/announcements/${id}/approve`), {
    method: "PATCH",
    credentials: "include",
  });
  const data = await parseAnnouncementResponse(res, "تأیید اطلاعیه ناموفق بود.");
  return data.data ?? null;
}

export async function rejectAnnouncement(id) {
  const res = await fetch(getApiUrl(`/announcements/${id}/reject`), {
    method: "PATCH",
    credentials: "include",
  });
  const data = await parseAnnouncementResponse(res, "رد اطلاعیه ناموفق بود.");
  return data.data ?? null;
}

/** می‌توانم اطلاعیه بنویسم؟ (ادمین یا عضو فهرست نویسنده‌ها) */
export async function fetchCanWriteAnnouncement() {
  const res = await fetch(getApiUrl("/announcements/can-write"), { credentials: "include" });
  const data = await parseAnnouncementResponse(res, "دریافت وضعیت اجازه‌ی نوشتن ناموفق بود.");
  return data.data ?? { can_write: false, is_admin: false, needs_approval: false };
}

/** Admin only: فهرست کسانی که اجازه‌ی نوشتن اطلاعیه دارند. */
export async function fetchAnnouncementAuthors() {
  const res = await fetch(getApiUrl("/announcements/authors"), { credentials: "include" });
  const data = await parseAnnouncementResponse(res, "دریافت فهرست نویسنده‌ها ناموفق بود.");
  return data.data ?? [];
}

/** Admin only: با شماره موبایل یک عضو تیم را نویسنده کن. */
export async function addAnnouncementAuthor(mobile) {
  const res = await fetch(getApiUrl("/announcements/authors"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mobile }),
  });
  const data = await parseAnnouncementResponse(res, "افزودن نویسنده ناموفق بود.");
  return data.data ?? null;
}

/** Admin only: اجازه‌ی نوشتن را از این فرد بگیر. */
export async function removeAnnouncementAuthor(remoteId) {
  const res = await fetch(getApiUrl(`/announcements/authors/${remoteId}`), {
    method: "DELETE",
    credentials: "include",
  });
  await parseAnnouncementResponse(res, "حذف نویسنده ناموفق بود.");
}

/** ادمین یا نویسنده: ویرایش عنوان/متن/مخاطب/عکس. ویرایش دوباره اعلان نمی‌فرستد. */
export async function updateAnnouncement(id, { title, body, audience, imageFile }) {
  const form = new FormData();
  form.append("title", title);
  form.append("body", body);
  form.append("audience", audience);
  if (imageFile) form.append("image", imageFile);
  const res = await fetch(getApiUrl(`/announcements/${id}`), {
    method: "PATCH",
    credentials: "include",
    body: form,
  });
  const data = await parseAnnouncementResponse(res, "ویرایش اطلاعیه ناموفق بود.");
  return data.data ?? null;
}

/** ادمین یا نویسنده: اطلاعیه از فید همه حذف می‌شود. */
export async function deleteAnnouncement(id) {
  const res = await fetch(getApiUrl(`/announcements/${id}`), {
    method: "DELETE",
    credentials: "include",
  });
  if (res.status === 204) return;
  await parseAnnouncementResponse(res, "حذف اطلاعیه ناموفق بود.");
}

/**
 * رویدادِ داخلیِ «اطلاعیه‌ها خوانده شد» تا ردیفِ لیست گفت‌وگوها بدون درخواستِ دوباره صفر شود.
 * صفحه‌ی خبرها بعد از ثبتِ خوانده‌شدن آن را می‌فرستد.
 */
export const ANNOUNCEMENTS_READ_EVENT = "hami:announcements-read";

export function notifyAnnouncementsRead(ids) {
  window.dispatchEvent(new CustomEvent(ANNOUNCEMENTS_READ_EVENT, { detail: { ids } }));
}

/**
 * رویدادِ WS را روی یک فهرستِ اطلاعیه اعمال می‌کند (تازه، ویرایش، حذف).
 * reactions و seen_by_viewerِ قبلی حفظ می‌شود چون رویدادِ ویرایش آن‌ها را برای این بیننده ندارد.
 */
export function applyAnnouncementEvent(list, evt) {
  if (!evt || evt.id == null) return list;
  const id = Number(evt.id);
  if (evt.type === "announcement_deleted") {
    return list.filter((a) => Number(a.id) !== id);
  }
  if (evt.type === "announcement_updated") {
    const next = evt.announcement;
    if (!next) return list;
    if (next.status && next.status !== "published") return list.filter((a) => Number(a.id) !== id);
    return list.map((a) =>
      Number(a.id) === id
        ? {
            ...a,
            ...next,
            seen_by_viewer: a.seen_by_viewer,
            reactions: a.reactions,
          }
        : a
    );
  }
  if (list.some((a) => Number(a.id) === id)) return list;
  return [
    {
      id,
      title: evt.title || "",
      body: evt.body || "",
      image_url: evt.image_url || null,
      audience: "all",
      published_at: evt.created_at,
      view_count: 0,
      seen_by_viewer: false,
      reactions: { counts: {}, total: 0, viewer_reaction: null },
    },
    ...list,
  ];
}

export const EMPTY_REACTIONS = { counts: {}, total: 0, viewer_reaction: null };

/** نتیجه‌ی زدن/برداشتن یک ایموجی، پیش از رسیدن جواب سرور. */
export function applyReaction(summary, emojiKey) {
  const previous = summary || EMPTY_REACTIONS;
  const counts = { ...(previous.counts || {}) };
  let total = previous.total || 0;
  if (previous.viewer_reaction) {
    counts[previous.viewer_reaction] = Math.max(0, (counts[previous.viewer_reaction] || 1) - 1);
    total -= 1;
  }
  const removing = previous.viewer_reaction === emojiKey;
  if (!removing) {
    counts[emojiKey] = (counts[emojiKey] || 0) + 1;
    total += 1;
  }
  return { counts, total: Math.max(0, total), viewer_reaction: removing ? null : emojiKey };
}
