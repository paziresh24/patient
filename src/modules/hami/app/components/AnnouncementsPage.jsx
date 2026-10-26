/**
 * صفحه‌ی خبرها: اطلاعیه‌های پذیرش۲۴ مثل یک کانالِ تلگرام داخل همان پوسته‌ی گفتگو. سرصفحه، زمینه،
 * حباب‌ها، تاریخ‌های بین پیام‌ها و ری‌اکشن همان ظاهرِ ChatPage/MessageList را دارند.
 * قدیمی‌ترین بالا و تازه‌ترین پایین، و صفحه با باز شدن روی آخرین خبر می‌ایستد.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import classNames from "@/common/utils/classNames";
import ShareIcon from "@/common/components/icons/share";
import EditIcon from "@/common/components/icons/edit";
import UsersIcon from "@/common/components/icons/users";
import EyeIcon from "@/common/components/icons/eye";
import { useNavigate } from "../router";
import {
  applyAnnouncementEvent,
  applyReaction,
  deleteAnnouncement,
  fetchAnnouncements,
  fetchCanWriteAnnouncement,
  markAnnouncementRead,
  notifyAnnouncementsRead,
  reactToAnnouncement,
} from "../api/announcements";
import { subscribeToAnnouncements } from "../api/wsShared";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import { formatPersianDateSmart } from "../utils/persianDate";
import Paziresh24Logo from "./icons/Paziresh24Logo";
import MessageFeedback from "./MessageFeedback";
import AnnouncementReactions from "./AnnouncementReactions";
import { useTopOverlayHeight } from "../hooks/useTopOverlayHeight";
import AnnouncementsHeader, { ANNOUNCEMENTS_PAGE_CLASS, AnnouncementsMoreMenu, TOP_OVERLAY_CLASS } from "./AnnouncementsHeader";

const TEHRAN_TZ = "Asia/Tehran";

/** همان چیپِ خدماتیِ تلگرام در گفتگو (تاریخ، راهنما) */
const SERVICE_CHIP = "bg-[rgba(60,70,85,0.42)] text-white";
const HINT_CLASS = classNames("my-6 self-center rounded-full px-3.5 py-1.5 text-[12px] font-medium", SERVICE_CHIP);

// خودِ متن و عکس اطلاعیه به اشتراک گذاشته می‌شود، نه لینک صفحه (صفحه برای غیرعضو باز نمی‌شود).
async function shareAnnouncement(item) {
  const text = `${item.title}\n\n${item.body}\n\nپذیرش۲۴`;
  let files;
  if (item.image_url && navigator.canShare) {
    try {
      const res = await fetch(item.image_url);
      const blob = await res.blob();
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      files = [new File([blob], `paziresh24-${item.id}.${ext}`, { type: blob.type || "image/jpeg" })];
    } catch {
      files = undefined;
    }
  }
  if (navigator.share) {
    try {
      if (files && navigator.canShare?.({ files, text })) {
        await navigator.share({ title: item.title, text, files });
      } else {
        await navigator.share({ title: item.title, text });
      }
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    showSuccessToast("متن اطلاعیه کپی شد.");
    return;
  } catch {
    // مرورگرهای قدیمی یا صفحه‌ی غیر https: راهِ قدیمیِ کپی، مثل اشتراکِ گفتگو در ChatHeader
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    if (!document.execCommand("copy")) throw new Error("copy failed");
    showSuccessToast("متن اطلاعیه کپی شد.");
  } catch {
    showErrorToast("اشتراک‌گذاری روی این دستگاه ممکن نشد.");
  } finally {
    document.body.removeChild(ta);
  }
}

function itemDate(item) {
  return item.published_at || item.created_at || null;
}

/** کلیدِ روز به وقت تهران، برای گذاشتن «امروز/دیروز/تاریخ» بین پیام‌ها مثل گفتگو. */
function tehranDayKey(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-CA", { timeZone: TEHRAN_TZ });
}

function formatDayLabel(iso) {
  const key = tehranDayKey(iso);
  if (!key) return "";
  const today = tehranDayKey(new Date().toISOString());
  const yesterday = tehranDayKey(new Date(Date.now() - 86400000).toISOString());
  if (key === today) return "امروز";
  if (key === yesterday) return "دیروز";
  return formatPersianDateSmart(new Date(iso));
}

function formatTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TEHRAN_TZ });
}

function formatFullDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("fa-IR-u-ca-persian", { dateStyle: "long", timeStyle: "short", timeZone: TEHRAN_TZ });
}

function formatCount(n) {
  return (Number(n) || 0).toLocaleString("fa-IR");
}

const AUDIENCE_LABEL = {
  all: "همه",
  doctors: "درمانگران",
  patients: "کاربران",
};

const NEAR_BOTTOM_PX = 160;

/** همان اندازه‌ی عکسِ تنها در پیام گفتگو (MessageAttachments): حداکثر ۳۲۰ پهنا و ۴۴۰ بلندی. */
function singleImageSize(width, height, maxWidth = 320, maxHeight = 440) {
  if (!width || !height) return null;
  const ratio = width / height;
  let w = maxWidth;
  let h = w / ratio;
  if (h > maxHeight) {
    h = maxHeight;
    w = h * ratio;
  }
  return { width: Math.round(w), height: Math.round(h) };
}

export default function AnnouncementsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [canWrite, setCanWrite] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [myRemoteId, setMyRemoteId] = useState(null);
  const [topOverlayRef, topOverlayHeight] = useTopOverlayHeight();
  const listRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const [imageSizes, setImageSizes] = useState({});

  const markSeen = useCallback((list) => {
    const unseen = list.filter((a) => a.seen_by_viewer === false);
    if (!unseen.length) return;
    const ids = unseen.map((a) => Number(a.id));
    Promise.allSettled(unseen.map((a) => markAnnouncementRead(a.id))).then(() => notifyAnnouncementsRead(ids));
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchAnnouncements()
      .then((list) => {
        if (cancelled) return;
        setItems(list);
        markSeen(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "دریافت اطلاعیه‌ها ناموفق بود.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    fetchCanWriteAnnouncement()
      .then((data) => {
        if (cancelled) return;
        setCanWrite(!!data.can_write);
        setIsAdmin(!!data.is_admin);
        setMyRemoteId(data.remote_id ?? null);
      })
      .catch(() => {});
    // خبرِ تازه، ویرایش یا حذف در همین لحظه روی فیدِ باز دیده شود.
    const unsubscribe = subscribeToAnnouncements((evt) => {
      setItems((prev) => applyAnnouncementEvent(prev, evt));
      if (evt.type === "announcement") markSeen([{ id: evt.id, seen_by_viewer: false }]);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [markSeen]);

  // قدیمی‌ترین بالا، تازه‌ترین پایین، مثل پیام‌های گفتگو.
  const ordered = useMemo(
    () => [...items].sort((a, b) => new Date(itemDate(a) || 0).getTime() - new Date(itemDate(b) || 0).getTime()),
    [items]
  );

  const scrollToBottom = useCallback(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useLayoutEffect(() => {
    if (stickToBottomRef.current) scrollToBottom();
  }, [ordered, topOverlayHeight, imageSizes, scrollToBottom]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  const removeItem = (id) => setItems((prev) => prev.filter((it) => it.id !== id));

  const handleReact = async (item, emojiKey) => {
    const previous = item.reactions;
    const optimistic = applyReaction(previous, emojiKey);
    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, reactions: optimistic } : it)));
    try {
      const updated = await reactToAnnouncement(item.id, emojiKey);
      if (updated) setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, reactions: updated } : it)));
    } catch (err) {
      if (err?.status === 404) {
        removeItem(item.id);
        showErrorToast("این اطلاعیه دیگر در دسترس نیست.");
        return;
      }
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, reactions: previous } : it)));
      showErrorToast(err?.message || "ثبت ری‌اکشن ناموفق بود.");
    }
  };

  const canManage = (item) => isAdmin || (myRemoteId != null && Number(item.author_remote_id) === Number(myRemoteId));

  const handleDelete = async (item) => {
    if (!window.confirm("این اطلاعیه برای همه حذف شود؟")) return;
    try {
      await deleteAnnouncement(item.id);
      removeItem(item.id);
      showSuccessToast("اطلاعیه حذف شد.");
    } catch (err) {
      showErrorToast(err?.message || "حذف اطلاعیه ناموفق بود.");
    }
  };

  const headerMenu = [
    canWrite && {
      key: "create",
      label: "نوشتن اطلاعیه‌ی تازه",
      onClick: () => navigate("/chats/announcements/create"),
      icon: <EditIcon />,
    },
    isAdmin && {
      key: "manage",
      label: "صف تأیید و نویسنده‌ها",
      onClick: () => navigate("/chats/announcements/manage"),
      icon: <UsersIcon />,
    },
  ].filter(Boolean);

  const subtitle = loading ? "در حال بارگذاری..." : items.length ? `${items.length.toLocaleString("fa-IR")} اطلاعیه` : "کانال رسمی";

  return (
    <div className={ANNOUNCEMENTS_PAGE_CLASS} dir="rtl" style={{ "--top-overlay-height": `${topOverlayHeight}px` }}>
      <div className={TOP_OVERLAY_CLASS} ref={topOverlayRef}>
        <AnnouncementsHeader subtitle={subtitle} menuItems={headerMenu} onBack={() => navigate("/chats")} />
      </div>
      <div className="absolute inset-0 z-[1] overflow-hidden">
        <div
          className="scrollbar-auto-hide flex h-full min-h-0 flex-col overflow-y-auto overflow-x-hidden bg-transparent px-0 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-[calc(var(--top-overlay-height,72px)_+_4px)] [-webkit-overflow-scrolling:touch]"
          ref={listRef}
          onScroll={handleScroll}
        >
          <div className="mt-auto flex flex-col" dir="rtl">
            {loading && <p className={HINT_CLASS}>در حال بارگذاری...</p>}
            {error && <p className={classNames(HINT_CLASS, "bg-red-600/80")}>{error}</p>}
            {!loading && !error && items.length === 0 && <p className={HINT_CLASS}>هنوز اطلاعیه‌ای منتشر نشده.</p>}
            {ordered.map((item, index) => {
              const date = itemDate(item);
              const day = tehranDayKey(date);
              const showDay = day && (index === 0 || day !== tehranDayKey(itemDate(ordered[index - 1])));
              const managed = canManage(item);
              const imgSize = item.image_url ? imageSizes[item.image_url] : null;
              return (
                <div key={item.id} className="flex flex-col">
                  {showDay && (
                    <div className="mb-0 mt-2 flex justify-center">
                      <span className={classNames("whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-medium leading-[18px]", SERVICE_CHIP)}>
                        {formatDayLabel(date)}
                      </span>
                    </div>
                  )}
                  <div className="relative mt-2 flex shrink-0 items-end justify-end gap-1.5 px-[11px] md:gap-2" data-announcement-id={item.id}>
                    <div
                      className={classNames(
                        "relative min-w-0 rounded-[17px] rounded-ee-[6px] bg-white px-2.5 py-2 text-slate-900 shadow-[0_0.5px_1px_rgba(0,0,0,0.24)] [--bubble-pad-block:8px] [--bubble-pad-inline:10px]",
                        item.image_url ? "box-border w-[min(320px,100%)] max-w-[min(84%,500px)] overflow-hidden md:max-w-[min(82%,500px)]" : "w-fit max-w-[calc(100%-36px)] md:max-w-[70%]"
                      )}
                      style={imgSize ? { width: `${imgSize.width}px` } : undefined}
                    >
                      {item.image_url && (
                        <a
                          className="-mx-2.5 -mt-2 mb-2.5 block w-[calc(100%+20px)] bg-slate-900/[0.06] leading-[0]"
                          href={item.image_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <img
                            className="block h-auto max-h-[440px] w-full cursor-zoom-in object-cover"
                            src={item.image_url}
                            alt=""
                            style={imgSize ? { height: `${imgSize.height}px` } : undefined}
                            onLoad={(e) => {
                              const size = singleImageSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight);
                              const url = item.image_url;
                              if (size) setImageSizes((prev) => (prev[url] ? prev : { ...prev, [url]: size }));
                            }}
                          />
                        </a>
                      )}
                      <div className="mb-1 flex min-w-0 items-center gap-1.5">
                        <span className="text-[12px] font-semibold text-primary md:text-[13px]">پذیرش۲۴</span>
                        {managed && (
                          <span className="whitespace-nowrap rounded-full bg-primary/10 px-[7px] py-px text-[10px] font-semibold text-primary">
                            {`برای ${AUDIENCE_LABEL[item.audience] || item.audience}`}
                          </span>
                        )}
                        {managed && (
                          <div className="ms-auto">
                            <AnnouncementsMoreMenu
                              label="گزینه‌های اطلاعیه"
                              buttonClassName="-my-1 -me-1.5 flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-400 hover:bg-slate-900/[0.06] hover:text-slate-500"
                              iconClassName="!h-4 !w-1"
                              items={[
                                {
                                  key: "edit",
                                  label: "ویرایش",
                                  icon: <EditIcon />,
                                  onClick: () => navigate(`/chats/announcements/create?edit=${item.id}`, { state: { edit: item } }),
                                },
                                { key: "delete", label: "حذف", danger: true, onClick: () => handleDelete(item) },
                              ]}
                            />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col">
                        {item.title ? <p className="m-0 mb-0.5 text-[14px] font-bold leading-normal text-slate-800">{item.title}</p> : null}
                        <div className="whitespace-pre-wrap text-[15px] leading-[1.5] [overflow-wrap:anywhere]">{item.body}</div>
                      </div>
                      <AnnouncementReactions reactions={item.reactions} onReact={(key) => handleReact(item, key)} />
                      <div className="mt-0.5 flex w-full items-center justify-start gap-2 [direction:ltr]">
                        <div className="flex items-center gap-1">
                          <div
                            className="inline-flex shrink-0 items-center justify-start gap-0.5 text-[12px] leading-4 text-slate-400 [direction:rtl]"
                            title={formatFullDateTime(date)}
                          >
                            <span className="me-1.5 inline-flex items-center gap-0.5" aria-label="تعداد بازدید">
                              <EyeIcon className="h-3 w-3" aria-hidden />
                              {formatCount(item.view_count)}
                            </span>
                            <span>{formatTime(date)}</span>
                          </div>
                          <MessageFeedback
                            messageId={item.id}
                            currentFeedback={item.reactions?.viewer_reaction ?? null}
                            onSelect={(key) => handleReact(item, key)}
                          />
                          <button
                            type="button"
                            className="flex cursor-pointer items-center justify-center rounded border-0 bg-transparent px-1 py-0.5 text-neutral-400 transition-colors hover:bg-black/[0.06] hover:text-neutral-500"
                            onClick={() => shareAnnouncement(item)}
                            aria-label="اشتراک‌گذاری"
                            title="اشتراک‌گذاری"
                          >
                            <ShareIcon className="block h-[15px] w-[15px]" aria-hidden />
                          </button>
                        </div>
                      </div>
                    </div>
                    <div
                      className="box-border flex size-8 shrink-0 items-center justify-center self-end rounded-full border border-primary/15 bg-white"
                      aria-hidden
                    >
                      <Paziresh24Logo size={22} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
