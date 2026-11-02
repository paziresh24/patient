/**
 * سرصفحه‌ی صفحه‌های اطلاع‌رسانی، با همان چیدمانِ ChatHeader: دکمه‌ی گردِ بازگشت، قرصِ آواتار و
 * عنوان و زیرعنوان، و قرصِ دکمه‌ها (سه‌نقطه). دکمه‌ی بازگشت مثل گفت‌وگوها در دسکتاپ پنهان است،
 * چون لیست همیشه کنار صفحه است. صفحه‌های فرعی ظاهر تنظیمات را دارند (AnnouncementsSubpage).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import classNames from "@/common/utils/classNames";
import ThreeDotsIcon from "@/common/components/icons/threeDots";
import AppBar from "@/common/components/layouts/appBar";
import { SETTINGS_PAGE_BG, SettingsBarActionHost } from "@/common/components/settings/settingsList";
import { useDesktopSplitLayout } from "../hooks/useMediaQuery";
import Paziresh24Logo from "./icons/Paziresh24Logo";
import ConnectionStatusLine, { useConnectionLine } from "./ConnectionStatusLine";
import { loadTicketsSidebarCacheFromStorage } from "../utils/ticketsSidebarLocalCache";

const MENU_WIDTH = 240;
const VIEWPORT_PADDING = 8;

const PILL_SHADOW = "shadow-[0_1px_3px_rgba(0,0,0,0.12)]";
export const HEADER_BTN =
  "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-700 transition-colors active:bg-black/[0.06] [&_svg]:shrink-0";
const MENU_ITEM =
  "flex h-12 w-full min-w-0 cursor-pointer items-center gap-4 whitespace-nowrap border-0 bg-transparent px-4 text-start text-[15px] font-normal text-slate-900 transition-colors [direction:rtl] hover:bg-slate-100 active:bg-slate-100 [&_svg]:h-[22px] [&_svg]:w-[22px] [&_svg]:shrink-0 [&_svg]:text-slate-500";
const MENU_ITEM_DANGER =
  "flex h-12 w-full min-w-0 cursor-pointer items-center gap-4 whitespace-nowrap border-0 bg-transparent px-4 text-start text-[15px] font-normal text-red-600 transition-colors [direction:rtl] hover:bg-red-50 active:bg-red-50 [&_svg]:h-[22px] [&_svg]:w-[22px] [&_svg]:shrink-0 [&_svg]:text-red-600";

/** لایه‌ی شناورِ بالای صفحه، با همان محوشدگیِ ChatPage زیرش. */
export const TOP_OVERLAY_CLASS =
  "pointer-events-none absolute inset-x-0 top-0 z-20 before:pointer-events-none before:absolute before:inset-x-0 before:-bottom-6 before:top-0 before:z-0 before:bg-[linear-gradient(to_bottom,rgba(239,239,244,0.85),rgba(239,239,244,0))] before:content-[''] [&>*]:pointer-events-auto [&>*]:relative [&>*]:z-[1]";

/** پوسته‌ی همه‌ی صفحه‌های اطلاع‌رسانی: همان زمینه‌ی گفت‌وگو. */
export const ANNOUNCEMENTS_PAGE_CLASS = "relative h-full w-full overflow-hidden bg-[#efeff4] text-slate-900";

/** متنِ وسط‌چینِ «اجازه ندارید / پیدا نشد» */
export const SUBPAGE_DENIED_CLASS = "mt-6 self-center text-center text-[13px] text-slate-500";

/**
 * پوسته‌ی صفحه‌های فرعی (نوشتن، مدیریت): مثل صفحه‌های تنظیمات، با همان نوار SettingsSubScreen و ذخیره از
 * نوار بالا (SettingsDone). داخل ستون خودش می‌ماند تا در دسکتاپ روی لیست گفت‌وگوها نیاید.
 */
export function AnnouncementsSubpage({ title, onBack, children }) {
  const [scrolled, setScrolled] = useState(false);
  return (
    <div
      className={classNames("flex h-full w-full flex-col overflow-y-auto overscroll-contain text-slate-900", SETTINGS_PAGE_BG)}
      dir="rtl"
      onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 2)}
    >
      <SettingsBarActionHost
        renderBar={(done) => (
          <AppBar
            title={title}
            backButton
            onBackClick={onBack}
            notification={false}
            largeTitle
            className={classNames(
              "!box-content shrink-0 pt-[env(safe-area-inset-top,0px)] !shadow-none transition-colors duration-150",
              scrolled ? "!bg-white shadow-[0_1px_0_rgba(0,0,0,0.06)]" : "!bg-[#F2F2F2]"
            )}
            actionButton={done}
          />
        )}
      >
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 px-3 pb-[calc(24px+env(safe-area-inset-bottom,0px))] pt-1">{children}</div>
      </SettingsBarActionHost>
    </div>
  );
}

function computeMenuPosition(button) {
  const rect = button.getBoundingClientRect();
  const width = Math.min(MENU_WIDTH, window.innerWidth - VIEWPORT_PADDING * 2);
  const left = Math.min(Math.max(VIEWPORT_PADDING, rect.left), window.innerWidth - width - VIEWPORT_PADDING);
  return { top: rect.bottom + 6, left, width };
}

export function AnnouncementsMoreMenu({ items, buttonClassName, iconClassName = "!h-5 !w-[5px]", label = "منوی بیشتر" }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (buttonRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      close();
    };
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    document.addEventListener("keydown", onKey);
    // با اسکرول، منو همراهِ دکمه جابه‌جا شود و اگر دکمه از دید رفت، بسته شود.
    const onScroll = () => {
      const btn = buttonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        close();
        return;
      }
      setPosition(computeMenuPosition(btn));
    };
    window.addEventListener("resize", close);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, close]);

  // منو اگر پایینِ صفحه جا نشد، بالای دکمه باز شود تا بیرون نزند.
  useEffect(() => {
    if (!open || !menuRef.current || !position) return;
    const h = menuRef.current.offsetHeight;
    if (position.top + h > window.innerHeight - VIEWPORT_PADDING) {
      const rect = buttonRef.current.getBoundingClientRect();
      const top = Math.max(VIEWPORT_PADDING, rect.top - 6 - h);
      if (top !== position.top) setPosition((p) => ({ ...p, top }));
    }
  }, [open, position]);

  if (!items?.length) return null;

  return (
    <div className="relative flex items-center">
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName || HEADER_BTN}
        onClick={(e) => {
          e.stopPropagation();
          if (!open) setPosition(computeMenuPosition(buttonRef.current));
          setOpen((v) => !v);
        }}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <ThreeDotsIcon className={iconClassName} />
      </button>
      {open &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            dir="rtl"
            className="fixed z-[10001] overflow-hidden rounded-xl border-0 bg-white py-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.18)] animate-doctor-pop"
            style={{ position: "fixed", top: position.top, left: position.left, width: position.width }}
          >
            {items.map((item) => (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                className={item.danger ? MENU_ITEM_DANGER : MENU_ITEM}
                onClick={() => {
                  close();
                  item.onClick();
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}

export default function AnnouncementsHeader({
  title = "اطلاع‌رسانی پذیرش۲۴",
  subtitle,
  menuItems,
  onBack,
  showUnreadElsewhere = false,
}) {
  const isDesktopSplit = useDesktopSplitLayout();
  const showBack = !isDesktopSplit;
  // مثل ChatHeader: «در حال اتصال…» جای زیرعنوان، و شمارِ گفت‌وگوهای خوانده‌نشده روی دکمه‌ی بازگشت
  const connectionLine = useConnectionLine();
  const unreadElsewhere = useMemo(() => {
    if (!showUnreadElsewhere) return 0;
    const cached = loadTicketsSidebarCacheFromStorage({ allowStale: true });
    if (!cached?.tickets) return 0;
    return cached.tickets.filter((t) => Number(t.unread_count) > 0 || t.marked_unread === true).length;
  }, [showUnreadElsewhere]);
  return (
    <header className="pointer-events-none flex items-center gap-1.5 px-1.5 pb-1 pt-[calc(5px+env(safe-area-inset-top,0px))] [&>*]:pointer-events-auto">
      {showBack && (
        <button
          type="button"
          className={classNames(
            "relative flex size-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-white text-slate-900 active:bg-slate-100",
            PILL_SHADOW
          )}
          onClick={onBack}
          aria-label="بازگشت"
          title="بازگشت"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M14.43 5.93 20.5 12l-6.07 6.07M3.5 12h16.83" />
          </svg>
          {unreadElsewhere ? (
            <span className="absolute -top-1 -start-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-none text-white">
              {unreadElsewhere > 99 ? "99+" : unreadElsewhere.toLocaleString("fa-IR")}
            </span>
          ) : null}
        </button>
      )}
      <div className={classNames("flex h-[46px] min-w-0 flex-1 items-center gap-[8.5px] rounded-full bg-white pe-5 ps-[3px]", PILL_SHADOW)}>
        <div className="box-border flex size-10 shrink-0 items-center justify-center rounded-full border border-primary/15 bg-white" aria-hidden>
          <Paziresh24Logo size={24} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center self-stretch">
          <h1 className="m-0 truncate text-[16px] font-semibold leading-[21px] text-slate-900">{title}</h1>
          {connectionLine ? (
            <ConnectionStatusLine line={connectionLine} className="text-[13px] leading-[17px] text-slate-500" />
          ) : subtitle ? (
            <span className="truncate text-[13px] leading-[17px] text-slate-500">{subtitle}</span>
          ) : null}
        </div>
      </div>
      {menuItems?.length ? (
        <div className={classNames("flex h-[46px] min-w-[46px] shrink-0 items-center justify-center rounded-full bg-white px-0.5", PILL_SHADOW)}>
          <AnnouncementsMoreMenu items={menuItems} />
        </div>
      ) : null}
    </header>
  );
}
