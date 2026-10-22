/**
 * Shell بارگذاری اولیه — چیدمان لیست گفتگوها با اسکلتون،
 * برای انتقال نرم از HTML boot-loader به اپ.
 * دسکتاپ: split-pane (لیست + پنل خالی گفتگو).
 */
import { useMemo } from "react";
import ChatsListBootContent from "./ChatsListBootContent";
import ChatsEmptyPaneSkeleton from "./skeleton/ChatsEmptyPaneSkeleton";
import { resolveSplitListPaneWidth } from "../utils/splitListPaneWidth";
import { useDesktopSplitLayout } from "../hooks/useMediaQuery";
import cn from "@/common/utils/classNames";
// shared wallpaper tokens (.chats-shell__wallpaper, .chat-page--list); move to the shared css registry, then drop this line
import "../styles/messenger-wallpaper.css";

export default function AppBootScreen({ label = "در حال آماده‌سازی", showStories = true }) {
  const isDesktopSplit = useDesktopSplitLayout();
  const listPaneWidth = useMemo(
    () => (isDesktopSplit ? resolveSplitListPaneWidth() : null),
    [isDesktopSplit]
  );

  return (
    <div
      className="min-h-[100dvh] bg-[var(--color-bg-primary,#f2f3f5)]"
      dir="rtl"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <div className="min-h-[100dvh] min-[1081px]:flex min-[1081px]:h-dvh min-[1081px]:min-h-0 min-[1081px]:items-stretch min-[1081px]:justify-center min-[1081px]:overflow-hidden min-[1081px]:[background:radial-gradient(ellipse_640px_420px_at_18%_12%,rgba(196,178,255,0.22),transparent_70%),radial-gradient(ellipse_560px_380px_at_82%_88%,rgba(164,205,255,0.18),transparent_72%),linear-gradient(165deg,#d5dbe4_0%,#c8d0db_100%)]">
        <div className="mx-auto min-h-[100dvh] w-full max-w-[1080px] bg-[var(--color-bg-primary,#f2f3f5)] min-[1081px]:m-0 min-[1081px]:h-full min-[1081px]:min-h-0 min-[1081px]:max-w-none min-[1081px]:overflow-hidden min-[1081px]:bg-transparent">
          <div
            className="chats-shell__wallpaper h-full min-h-[100dvh] w-full [--chats-shell-inner-radius:14px] min-[1081px]:flex min-[1081px]:min-h-0 min-[1081px]:flex-row min-[1081px]:overflow-hidden min-[1081px]:[background-attachment:scroll] min-[1400px]:[--chats-shell-inner-radius:16px]"
            style={
              listPaneWidth != null
                ? { "--chats-list-pane-width": `${listPaneWidth}px` }
                : undefined
            }
          >
            <aside
              className={cn(
                "flex h-full min-h-[100dvh] w-full flex-col bg-[var(--boot-shell-bg,var(--color-bg-primary,#f2f3f5))]",
                // دسکتاپ: ستون لیست مثل ChatsShell
                "min-[1081px]:relative min-[1081px]:isolate min-[1081px]:z-[2] min-[1081px]:min-h-0 min-[1081px]:w-[var(--chats-list-pane-width,380px)] min-[1081px]:min-w-0 min-[1081px]:max-w-none min-[1081px]:flex-[0_0_var(--chats-list-pane-width,380px)] min-[1081px]:overflow-hidden min-[1081px]:overflow-x-clip min-[1081px]:bg-transparent min-[1081px]:[contain:layout_paint]",
                "min-[1081px]:[border-start-end-radius:var(--chats-shell-inner-radius)] min-[1081px]:[border-end-end-radius:var(--chats-shell-inner-radius)]",
                "min-[1081px]:before:pointer-events-none min-[1081px]:before:absolute min-[1081px]:before:inset-0 min-[1081px]:before:z-0 min-[1081px]:before:bg-[#f5f5f5] min-[1081px]:before:content-[''] min-[1081px]:before:[border-end-end-radius:inherit] min-[1081px]:before:[border-start-end-radius:inherit]",
                "min-[1081px]:after:pointer-events-none min-[1081px]:after:absolute min-[1081px]:after:inset-0 min-[1081px]:after:z-[5] min-[1081px]:after:border-e min-[1081px]:after:border-slate-900/[0.09] min-[1081px]:after:shadow-[inset_-1px_0_0_rgba(255,255,255,0.52)] min-[1081px]:after:content-[''] min-[1081px]:after:[border-end-end-radius:inherit] min-[1081px]:after:[border-start-end-radius:inherit]"
              )}
              aria-label="لیست گفتگوها"
            >
              <header
                className={cn(
                  "mx-2.5 mb-0 mt-[max(8px,env(safe-area-inset-top))] box-border flex min-w-0 max-w-[calc(100%-20px)] shrink-0 items-center justify-between gap-2 overflow-hidden rounded-full border px-3 py-2 max-[420px]:px-2 max-[420px]:py-2.5",
                  "[background:var(--chat-glass-bg,linear-gradient(145deg,rgba(255,255,255,0.92),rgba(236,246,255,0.84)))] [border-color:var(--chat-glass-border,rgba(255,255,255,0.48))]",
                  "[box-shadow:0_2px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.72)] backdrop-blur-[14px] backdrop-saturate-[1.12]",
                  "min-[1081px]:relative min-[1081px]:z-[1] min-[1081px]:mx-2 min-[1081px]:mt-[max(12px,calc(env(safe-area-inset-top)+8px))] min-[1081px]:w-auto min-[1081px]:max-w-none min-[1081px]:self-stretch min-[1081px]:backdrop-blur-none min-[1081px]:[box-shadow:var(--chat-glass-shadow)]"
                )}
              >
                <div className="inline-flex min-w-0 flex-[1_1_auto] items-center gap-[5px] overflow-hidden">
                  <img src="/hami-logo.svg" alt="" className="h-6 w-6 shrink-0 rounded-md object-contain" width={24} height={24} />
                  <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[0.95rem] font-extrabold leading-none text-brand">حامی</span>
                  <span className="ms-1 shrink-0 whitespace-nowrap rounded bg-brand px-1.5 py-0.5 text-[10px] font-semibold leading-[1.2] text-white">پذیرش ۲۴</span>
                </div>
                <div className="flex shrink-0 items-center gap-1" aria-hidden>
                  <span className="h-9 w-9 rounded-full border border-white/45 bg-[rgba(148,163,184,0.18)] shadow-[0_2px_10px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.5)] max-[420px]:h-[34px] max-[420px]:w-[34px] min-[1081px]:h-[34px] min-[1081px]:w-[34px]" />
                  <span className="h-9 w-9 rounded-full border border-white/45 bg-[rgba(148,163,184,0.18)] shadow-[0_2px_10px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.5)] max-[420px]:h-[34px] max-[420px]:w-[34px] min-[1081px]:h-[34px] min-[1081px]:w-[34px]" />
                </div>
              </header>
              <div className="flex min-h-0 flex-[1_1_0] flex-col overflow-hidden pt-1.5 min-[1081px]:relative min-[1081px]:z-[1] min-[1081px]:w-full min-[1081px]:min-w-0 min-[1081px]:max-w-full min-[1081px]:overflow-x-clip">
                <ChatsListBootContent showStories={showStories} animate={false} listCount={7} />
              </div>
            </aside>
            <main className="hidden min-[1081px]:block min-[1081px]:h-full min-[1081px]:min-h-0 min-[1081px]:min-w-0 min-[1081px]:flex-[1_1_auto] min-[1081px]:overflow-hidden min-[1081px]:bg-transparent" aria-hidden="true">
              <ChatsEmptyPaneSkeleton />
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}
